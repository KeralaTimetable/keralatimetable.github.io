"""
server.py
---------
FastAPI REST API exposing KTU paper search + branded download + PDF notes
watermarker (with automatic competitor watermark removal) + live status pinging
+ native .ics calendar export + protected FCM push broadcast + secure Telegram,
Gemini, Groq, OpenRouter & Vision Audit relay.
"""

from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import io
import json
import os
import random
import re
import time
from urllib.parse import quote

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
import firebase_admin
from firebase_admin import credentials as fb_credentials, db as fb_db, messaging as fb_messaging
import httpx
from pydantic import BaseModel

import ktu_repo as repo
import watermark as wm

app = FastAPI(title="KTU Papers API", version="1.9")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---- branding config ----
BRAND_TEXT = os.getenv("BRAND_TEXT", "Downloaded from Keralatimetable.in")
LOGO_PATH = os.getenv("BRAND_LOGO_PATH", "keralattlogo.png")
LOGO_BYTES = open(LOGO_PATH, "rb").read() if LOGO_PATH and os.path.exists(LOGO_PATH) else None
ADMIN_KEY = os.getenv("ADMIN_KEY", "change-me")

# ---- Firebase Admin Setup (Push Broadcasts) ----
FIREBASE_CREDENTIALS = os.getenv("FIREBASE_CREDENTIALS", "")
FIREBASE_READY = False
if FIREBASE_CREDENTIALS:
    try:
        if not firebase_admin._apps:
            cred_dict = json.loads(FIREBASE_CREDENTIALS)
            firebase_admin.initialize_app(
                fb_credentials.Certificate(cred_dict),
                {
                    "databaseURL": "https://kerala-timetable-db-default-rtdb.asia-southeast1.firebasedatabase.app"
                },
            )
        FIREBASE_READY = True
    except Exception as e:
        print(f"Firebase init skipped: {e}")

# ---- Telegram & AI Secrets (Stored in Hugging Face Space Secrets, NEVER in GitHub) ----
TG_BOT_TOKEN = os.getenv("TG_BOT_TOKEN")
TG_CHAT_ID = os.getenv("TG_CHAT_ID", "-1004463800271")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
HF_TOKEN = os.getenv("HF_TOKEN", "")

# ---- Hugging Face URLs ----
DATASET_RAW_URL = "https://huggingface.co/datasets/KeralaTimetable/ktu-pyq-archive/resolve/main"

# ---- KTU Activity Points Auditor Prompt ----
GROQ_VISION_MODEL = os.getenv("GROQ_VISION_MODEL", "qwen/qwen3.8-27b")
VISION_SYSTEM_PROMPT = """You are a strict APJAKTU (KTU) Activity Points Auditor.
Inspect each labeled certificate image (CERT #1, CERT #2, etc.) and any PDF text provided.

CRITICAL SCHEME & DATE RULES:
1. "2024 Scheme" and "2019 Scheme" are B.Tech curriculum regulations, NOT the calendar year.
2. Students under the 2024 Scheme earn certificates across 2024, 2025, 2026, 2027, 2028, and beyond.
3. NEVER reject a certificate because of its date or year (do not treat dates in 2025, 2026, or later as invalid or in the future).

AUDIT RULES:
1. Reject non-certificates (standalone logos, event posters, blank pages, or screenshots without recipient name and issuer).
2. For the 2024 Scheme, map valid certificates to the exact official KTU Handbook Rule Code ("1.1" to "3.17"). For example, NASA Space Apps Challenge ("Galactic Problem Solver") is Code "3.16" (30 pts participation, 35 pts 2nd/3rd, 40 pts 1st).
3. If the certificate is a university-approved skilling course (Code "3.17"), include "hours" as an integer if duration is visible.
4. Return ONLY a valid JSON object with a "results" array. No markdown, no extra text.

EXACT JSON SCHEMA:
{
  "results": [
    {
      "certIndex": 1,
      "eligible": true,
      "code": "3.16",
      "points": 30,
      "hours": 0,
      "detectedTitle": "Short Event/Certificate Title",
      "detectedLogo": "Issuer Name (e.g., NASA, IEEE, IIT Madras, KTU) or None",
      "reason": "1-sentence verification reason citing recipient, issuer, and rule."
    }
  ]
}"""


class DownloadReq(BaseModel):
    handles: list[str]
    watermark: bool = True


class WatermarkNotesReq(BaseModel):
    pdfs_b64: list[str]
    filename: str = "ktu_notes.pdf"
    logo_opacity: float | None = None
    logo_scale: float = 0.65
    clean_existing: bool = True
    extra_remove_keywords: list[str] | None = None


class SendPushReq(BaseModel):
    key: str
    title: str
    body: str
    url: str = "https://keralatimetable.in/updates.html"


def _fmt_ics_date(date_str: str, add_days: int = 0) -> str:
    try:
        dt = datetime.fromisoformat(date_str.replace("Z", "+00:00")).date()
    except Exception:
        dt = datetime.strptime(date_str[:10], "%Y-%m-%d").date()
    return (dt + timedelta(days=add_days)).strftime("%Y%m%d")


def _esc_ics(text: str) -> str:
    return (
        str(text or "")
        .replace("\\", "\\\\")
        .replace("\n", "\\n")
        .replace(",", "\\,")
        .replace(";", "\\;")
    )


@app.get("/ics")
def get_exam_ics(
    title: str = Query("KTU Examination"),
    start: str = Query(...),
    end: str = Query(...),
    url: str = Query("https://keralatimetable.in/timetable.html"),
    scheme: str = Query("APJAKTU"),
    uid_key: str = Query("exam"),
):
    """Serves a native .ics calendar event with text/calendar headers so Android/iOS opens the calendar app directly."""
    try:
        dt_start = _fmt_ics_date(start, 0)
        # All-day VEVENT DTEND is exclusive, so +1 day includes the final exam day
        dt_end = _fmt_ics_date(end or start, 1)
    except Exception:
        raise HTTPException(400, "Invalid start or end date format")

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    clean_uid = "".join(c for c in uid_key if c.isalnum() or c in ("-", "_")) or "exam"
    summary = _esc_ics(title)
    desc = _esc_ics(f"KTU Exam Timetable ({scheme})\nView schedule: {url}")

    ics_body = "\r\n".join([
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Kerala Timetable//KTU Exam Radar//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        f"UID:ktu-{clean_uid}@keralatimetable.in",
        f"DTSTAMP:{stamp}",
        f"DTSTART;VALUE=DATE:{dt_start}",
        f"DTEND;VALUE=DATE:{dt_end}",
        f"SUMMARY:{summary}",
        f"DESCRIPTION:{desc}",
        f"URL:{_esc_ics(url)}",
        "BEGIN:VALARM",
        "TRIGGER:-P1D",
        "ACTION:DISPLAY",
        f"DESCRIPTION:Reminder: {summary} starts tomorrow",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
    ])

    safe_name = quote("".join(c if c.isalnum() else "_" for c in title)[:40] + ".ics")
    return Response(
        content=ics_body,
        media_type="text/calendar; charset=utf-8",
        headers={
            "Content-Disposition": f'inline; filename="{safe_name}"',
            "Cache-Control": "public, max-age=3600",
        },
    )


@app.get("/brand-logo")
def get_brand_logo():
    """Serves keralattlogo.png so watermark-tool.html can render a live opacity preview."""
    if not LOGO_BYTES:
        raise HTTPException(404, "keralattlogo.png not found on server")
    return Response(content=LOGO_BYTES, media_type="image/png")


@app.get("/search")
def search(q: str = Query(..., min_length=2), year: int | None = None, limit: int = 50):
    """Search papers by course code or keyword with exact-match priority & deduplication."""
    raw_results = repo.search(q, year=year, limit=limit + 100)
    q_clean = q.upper().replace(" ", "")
    exact_matches = []
    for r in raw_results:
        cc = r.get("course_code") or ""
        if cc.upper().replace(" ", "") == q_clean:
            exact_matches.append(r)

    filtered_results = exact_matches if exact_matches else raw_results
    unique_results = []
    seen_handles = set()
    for r in filtered_results:
        handle = r.get("handle")
        if handle not in seen_handles:
            seen_handles.add(handle)
            unique_results.append(r)

    final_results = unique_results[:limit]
    return {"query": q, "year": year, "count": len(final_results), "results": final_results}


@app.get("/paper/{prefix}/{num}")
def paper(prefix: str, num: str):
    """Get one paper's details + resolve its direct PDF url."""
    handle = f"{prefix}/{num}"
    rows = repo.search(handle, limit=1)
    pdf_url = repo.resolve_pdf_url(handle)
    if not pdf_url:
        raise HTTPException(404, "paper not found or no PDF")
    return {"handle": handle, "pdf_url": pdf_url, "rows": rows}


@app.get("/live-ping")
async def live_ping(url: str):
    """Bypasses browser CORS restrictions to run a backend ping test to KTU."""
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    }
    start_time = time.time()
    try:
        async with httpx.AsyncClient(timeout=6.0, verify=False) as client:
            response = await client.get(url, headers=headers)
        ping_ms = int((time.time() - start_time) * 1000)
        if response.status_code < 400:
            return {"status": "Online", "ping": ping_ms, "detail": "Operational"}
        return {"status": "Offline", "ping": "Error", "detail": f"HTTP {response.status_code}"}
    except httpx.ConnectTimeout:
        return {"status": "Offline", "ping": "Timeout", "detail": "Connection Timeout"}
    except httpx.ConnectError as e:
        if "SSL" in str(e) or "certificate" in str(e):
            return {"status": "SSL Issue", "ping": "Blocked", "detail": "SSL Error"}
        return {"status": "Offline", "ping": "Error", "detail": "Network Error"}
    except Exception:
        return {"status": "Offline", "ping": "Error", "detail": "Down"}


@app.post("/download")
async def download(req: DownloadReq):
    """Download from Hugging Face + (optionally) merge + watermark the requested papers."""
    if not req.handles:
        raise HTTPException(400, "no handles provided")

    pdfs: list[bytes] = []
    async with httpx.AsyncClient(follow_redirects=True) as client:
        for h in req.handles:
            safe_filename = f"{h.replace('/', '_')}.pdf"
            file_url = f"{DATASET_RAW_URL}/{safe_filename}"
            response = await client.get(file_url)
            if response.status_code != 200:
                print(f"FAILED: {file_url} returned status {response.status_code}")
                raise HTTPException(404, f"no PDF for handle {h} in cloud archive")
            pdfs.append(response.content)

    if req.watermark:
        out = wm.brand_papers(pdfs, logo_bytes=LOGO_BYTES, text=BRAND_TEXT)
    else:
        out = wm.merge_pdfs(pdfs) if len(pdfs) > 1 else pdfs[0]

    fname = "ktu_papers.pdf"
    return StreamingResponse(
        io.BytesIO(out),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.post("/watermark-notes")
async def watermark_notes(req: WatermarkNotesReq):
    """
    Accepts uploaded PDF study notes or PPT slides (as base64), strips existing
    third-party watermarks (like Ktunotes.live / Ktuspecial.in), and stamps them
    using keralattlogo.png (LOGO_BYTES) with adjustable logo_opacity & logo_scale.
    """
    if not req.pdfs_b64:
        raise HTTPException(400, "No PDF files provided")

    pdfs: list[bytes] = []
    for b64_str in req.pdfs_b64:
        if "," in b64_str:
            b64_str = b64_str.split(",", 1)[1]
        pdfs.append(base64.b64decode(b64_str))

    out = wm.brand_papers(
        pdfs,
        logo_bytes=LOGO_BYTES,
        text=BRAND_TEXT,
        logo_scale=req.logo_scale,
        logo_opacity=req.logo_opacity,
        clean_existing=req.clean_existing,
        extra_remove_keywords=req.extra_remove_keywords,
    )
    safe_name = (req.filename or "ktu_notes.pdf").replace('"', "")
    return StreamingResponse(
        io.BytesIO(out),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@app.post("/telegram-auth")
async def telegram_auth(request: Request):
    """Returns XOR-masked Telegram credentials from Hugging Face Secrets ONLY to keralatimetable.in."""
    origin = (request.headers.get("origin") or request.headers.get("referer") or "").lower()
    if "keralatimetable.in" not in origin and "localhost" not in origin and "127.0.0.1" not in origin:
        raise HTTPException(403, "Forbidden origin")
    if not TG_BOT_TOKEN:
        raise HTTPException(500, "TG_BOT_TOKEN secret not configured in Space")
    return {
        "t": [ord(c) ^ 42 for c in TG_BOT_TOKEN],
        "c": [ord(c) ^ 42 for c in TG_CHAT_ID],
    }


@app.post("/gemini-auth")
async def gemini_auth(request: Request):
    """Returns XOR-masked Gemini, Groq, OpenRouter & HF API keys from Hugging Face Secrets ONLY to keralatimetable.in."""
    origin = (request.headers.get("origin") or request.headers.get("referer") or "").lower()
    if "keralatimetable.in" not in origin and "localhost" not in origin and "127.0.0.1" not in origin:
        raise HTTPException(403, "Forbidden origin")

    g_keys = [k.strip() for k in GEMINI_API_KEY.split(",") if k.strip()]
    gr_keys = [k.strip() for k in GROQ_API_KEY.split(",") if k.strip()]
    or_keys = [k.strip() for k in OPENROUTER_API_KEY.split(",") if k.strip()]
    hf_keys = [k.strip() for k in HF_TOKEN.split(",") if k.strip()]

    if not g_keys and not gr_keys and not or_keys and not hf_keys:
        raise HTTPException(500, "No AI API keys configured in Space Secrets")

    c_gem = random.choice(g_keys) if g_keys else ""
    c_grq = random.choice(gr_keys) if gr_keys else ""
    c_ort = random.choice(or_keys) if or_keys else ""
    c_hft = random.choice(hf_keys) if hf_keys else ""

    return {
        "k": [ord(c) ^ 42 for c in c_gem],
        "g": [ord(c) ^ 42 for c in c_grq],
        "o": [ord(c) ^ 42 for c in c_ort],
        "h": [ord(c) ^ 42 for c in c_hft],
    }


@app.post("/vision-audit")
async def vision_audit(request: Request):
    """Fast KTU certificate auditor powered by Groq Vision (qwen/qwen3.8-27b)."""
    gr_keys = [k.strip() for k in GROQ_API_KEY.split(",") if k.strip()]
    if not gr_keys:
        raise HTTPException(500, "GROQ_API_KEY secret not configured in Space")

    body = await request.json()
    sheets = body.get("sheets", [])
    pdf_summary = body.get("pdfSummary", "")
    total_certs = body.get("totalCerts", len(sheets))
    scheme = body.get("scheme", "2024")
    today_str = datetime.now(timezone.utc).strftime("%B %d, %Y")

    if not sheets:
        raise HTTPException(400, "No certificate images provided")

    content = [
        {
            "type": "text",
            "text": (
                f"Today's date is {today_str}. Selected KTU Curriculum: {scheme} Scheme.\n"
                f"Audit these {total_certs} certificate(s).\n"
                f"PDF Layer Text:\n{pdf_summary}"
            ),
        }
    ]
    for b64 in sheets[:3]:  # qwen/qwen3.8-27b supports up to 3 images per request
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:image/jpeg;base64,{b64}"},
        })

    payload = {
        "model": GROQ_VISION_MODEL,
        "messages": [
            {"role": "system", "content": VISION_SYSTEM_PROMPT},
            {"role": "user", "content": content},
        ],
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
    }

    random.shuffle(gr_keys)
    last_error = "Groq Vision audit failed"

    async with httpx.AsyncClient(timeout=45.0) as client:
        for api_key in gr_keys:
            try:
                res = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    json=payload,
                )
                if res.status_code != 200:
                    last_error = f"Groq HTTP {res.status_code}: {res.text}"
                    continue

                raw = res.json()["choices"][0]["message"]["content"]
                cleaned = re.sub(r"<think>[\s\S]*?</think>", "", raw, flags=re.IGNORECASE)
                cleaned = re.sub(r"```json|```", "", cleaned, flags=re.IGNORECASE).strip()
                data = json.loads(cleaned)
                results = data.get("results", data) if isinstance(data, dict) else data
                return {"status": "ok", "provider": "groq", "results": results}
            except Exception as e:
                last_error = str(e)
                continue

    raise HTTPException(502, f"Groq Vision error: {last_error}")


@app.post("/admin/send-push")
def admin_send_push(req: SendPushReq):
    """Protected endpoint to broadcast FCM push notifications to all subscribers."""
    if not ADMIN_KEY or ADMIN_KEY == "change-me" or req.key != ADMIN_KEY:
        raise HTTPException(403, "Invalid admin key")
    if not FIREBASE_READY:
        raise HTTPException(500, "FIREBASE_CREDENTIALS not configured in Space Secrets")

    ref = fb_db.reference("subscribers")
    subscribers = ref.get()
    if not subscribers:
        return {"sent": 0, "failed": 0, "pruned": 0, "detail": "No subscribers"}

    tokens = list(subscribers.keys())
    success_total = 0
    failure_total = 0
    stale_tokens = []

    for i in range(0, len(tokens), 500):
        batch = tokens[i:i + 500]
        messages = [
            fb_messaging.Message(
                notification=fb_messaging.Notification(title=req.title, body=req.body),
                data={"title": req.title, "body": req.body, "url": req.url},
                webpush=fb_messaging.WebpushConfig(
                    notification=fb_messaging.WebpushNotification(
                        icon="https://keralatimetable.in/icon-192.png",
                        badge="https://keralatimetable.in/favicon.png",
                    ),
                    fcm_options=fb_messaging.WebpushFCMOptions(link=req.url),
                ),
                token=tok,
            )
            for tok in batch
        ]
        res = fb_messaging.send_each(messages)
        success_total += res.success_count
        failure_total += res.failure_count

        for tok, send_res in zip(batch, res.responses):
            if not send_res.success and send_res.exception:
                err_str = str(send_res.exception).upper()
                if "UNREGISTERED" in err_str or "NOT_FOUND" in err_str or "INVALID" in err_str:
                    stale_tokens.append(tok)

    for dead_tok in stale_tokens:
        ref.child(dead_tok).delete()

    return {"sent": success_total, "failed": failure_total, "pruned": len(stale_tokens)}


@app.post("/admin/harvest")
def admin_harvest(key: str):
    """Re-harvest the repository index. Protect with ADMIN_KEY env var."""
    if key != ADMIN_KEY:
        raise HTTPException(403, "forbidden")
    n = repo.harvest()
    return {"stored": n}
