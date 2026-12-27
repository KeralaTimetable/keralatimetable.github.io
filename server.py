"""
server.py
---------
FastAPI REST API exposing KTU paper search + 15-day trending PYQ tracker + branded download +
PDF notes watermarker (with automatic competitor watermark removal) + live status pinging +
native .ics calendar export + protected FCM push broadcast + cross-subdomain daily XP check-in +
Wrapped '26 XP & card sync + live IST streak sync + secure Telegram, Gemini, Groq, OpenRouter &
queued Vision Audit relay (NVIDIA NIM -> Groq waterfall with per-account daily IST quota).
"""
from __future__ import annotations

import asyncio
import base64
from collections import Counter, deque
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import io
import json
import os
import random
import re
import time
from urllib.parse import quote
import uuid

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
import firebase_admin
from firebase_admin import credentials as fb_credentials, db as fb_db, messaging as fb_messaging
import httpx
from pydantic import BaseModel

import ktu_repo as repo
import watermark as wm

# ---- branding config ----
BRAND_TEXT = os.getenv("BRAND_TEXT", "Downloaded from Keralatimetable.in")
LOGO_PATH = os.getenv("BRAND_LOGO_PATH", "keralattlogo.png")
LOGO_BYTES = open(LOGO_PATH, "rb").read() if LOGO_PATH and os.path.exists(LOGO_PATH) else None
ADMIN_KEY = os.getenv("ADMIN_KEY", "change-me")

# ---- Firebase Admin Setup (Push Broadcasts + Daily Quota + XP + PYQ Trending) ----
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
NVIDIA_API_KEY = os.getenv("NVIDIA_API_KEY", "")
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
HF_TOKEN = os.getenv("HF_TOKEN", "")

# ---- Hugging Face URLs ----
DATASET_RAW_URL = "https://huggingface.co/datasets/KeralaTimetable/ktu-pyq-archive/resolve/main"
INDEX_DB_URL = f"{DATASET_RAW_URL}/ktu_index.db"
INDEX_REFRESH_SEC = int(os.getenv("INDEX_REFRESH_SEC", "900"))

# ---- Vision Audit, Quota, XP, Trending & Queue Config ----
IST = timezone(timedelta(hours=5, minutes=30))
DAILY_CERT_LIMIT = int(os.getenv("DAILY_CERT_LIMIT", "10"))
DAILY_CHECKIN_XP = int(os.getenv("DAILY_CHECKIN_XP", "5"))
WRAPPED26_XP = int(os.getenv("WRAPPED26_XP", "50"))
VISION_MAX_CONCURRENCY = int(os.getenv("VISION_MAX_CONCURRENCY", "3"))
VISION_MAX_QUEUE = int(os.getenv("VISION_MAX_QUEUE", "80"))
NVIDIA_VISION_MODEL = os.getenv("NVIDIA_VISION_MODEL", "nvidia/nemotron-3.5-super-vl-120b-a12b")
GROQ_VISION_MODEL = os.getenv("GROQ_VISION_MODEL", "qwen/qwen3.8-27b")

PYQ_CODE_RE = re.compile(r"^[A-Z]{2,7}\d{2,4}[A-Z0-9]?$")
TRENDING_CACHE_TTL_SEC = int(os.getenv("TRENDING_CACHE_TTL_SEC", "1800"))  # 30 mins
_TRENDING_CACHE: dict[tuple[int, int], tuple[float, dict]] = {}
_MEM_PYQ_TRENDING: dict[str, dict[str, int]] = {}

_MEM_DAILY_USAGE: dict[str, dict[str, int]] = {}
_VISION_QUEUE: asyncio.Queue[str] | None = None
_QUEUED_ORDER: deque[str] = deque()
_VISION_JOBS: dict[str, dict] = {}
_AVG_BATCH_SEC: float = 6.0

VISION_SYSTEM_PROMPT = """You are a strict, fair APJAKTU (KTU) Activity Points Auditor.
Inspect each labeled certificate image (CERT #1, CERT #2, etc.) and any PDF text provided.

CRITICAL CONTEXT (DO NOT VIOLATE):
1. "2024 Scheme" and "2019 Scheme" are B.Tech curriculum regulations, NOT the calendar year. NEVER reject a certificate because of its date or year (2024, 2025, 2026, 2027, 2028+ are all valid).
2. Digital certificates with a QR code, verification URL, certificate ID, or official header are VALID—do NOT require a handwritten signature or physical stamp.
3. Accept English, Malayalam, and bilingual certificates (e.g., Kerala Govt, NSS, Blood Banks, Local Bodies).
4. Reject ONLY clear non-certificates: standalone logos, event posters/brochures, blank pages, memes, or screenshots lacking both recipient name and issuer.
5. Return EXACTLY one JSON object per input image, in the same order (matching the CERT # label on each image).

KTU 2024 SCHEME CODE CHEAT-SHEET (Use ONLY these codes when 2024 Scheme is selected):
- Group I: 1.1 Sports/Arts Participation | 1.2 Sports/Arts Winner (Single) | 1.3 Winner (Group) | 1.4 College Magazine Pub | 1.5 4-Wheeler DL | 1.6 Community Service 2-Day | 1.7 Comm Service 1-Wk | 1.8 Blood Donation | 1.9 THRIVE | 1.10 Tree Geo-Tagging | 1.11 NSS 2-Yr | 1.12–1.18 NSS/NCC Camps & Awards | 1.19 NCC Cert (1Yr/B/C) | 1.20 First Aid/CPR/Fire Safety | 1.21 Swimming
- Group II: 2.1 Tech-Fest Participation | 2.2 Tech-Fest Winner | 2.3 Prof Society Comp Participation (IEEE/IET/ASME/SAE) | 2.4 Prof Society Comp Winner | 2.5 Workshop/Seminar strictly at IIT/NIT/IIIT/INI/NIRF Top 100 (NOT regular colleges) | 2.6 Poster Presentation | 2.7–2.8 Paper Pres at KTU/IIT/NIT | 2.9–2.10 Paper Pres at KTU College | 2.11 Prof Society Role | 2.12 College/Univ Union | 2.13 Dept Assoc | 2.14 Class Rep | 2.15 IV Coord | 2.16 CGPU | 2.17 IEDC | 2.18 YIP Coord | 2.19 STRIDE Role | 2.20 Magazine Ed Board | 2.21 Hobby Club | 2.22 ICFOSS/FOSS Club | 2.23 Short Internship (>=2 wks) | 2.24 TOEFL/IELTS/PTE/BEC | 2.25 GATE/GRE/CAT/GMAT
- Group III: 3.1 IV Report | 3.2 Best Mini/Main Project/Seminar | 3.3 Long Internship (>=3.5 mo) | 3.4 LEAP IITM | 3.5 YIP Winner | 3.6 STRIDE Phase/Winner | 3.7 GDC AI | 3.8 ICFOSS Solution | 3.9 Startup | 3.10 Patent | 3.11 Prototype/Industry Tech | 3.12 VC Funding | 3.13 Societal Innovation | 3.14 SCI/Scopus Journal | 3.15 National Hackathon Winner (SIH/KAVACH/MoE/AICTE) | 3.16 International Hackathon (NASA Space Apps, Imagine Cup, Google Solution Challenge, etc.: 30 participation, 35 2nd/3rd, 40 1st) | 3.17 KTU-Approved Skilling ONLY (NPTEL/SWAYAM/K-DISC/Spoken Tutorial — 1 pt/hr; if only weeks shown: 4wk=10h, 8wk=20h, 12wk=30h). Reject unapproved Udemy/Coursera freebies unless KTU-notified.

KTU 2019 SCHEME CODE CHEAT-SHEET (Use ONLY numeric codes "1" to "32" when 2019 Scheme is selected):
- 1 NCC | 2 NSS | 3 Sports | 4 Games | 5 Music | 6 Performing Arts | 7 Literary Arts | 8 Tech Fest/Quiz | 9 MOOC with Final Assessment | 10 Prof Society Comp | 11 IIT/NIT Workshop/Conference | 12 IIT/NIT Paper Pres | 13 IIT/NIT Poster Pres | 14 Internship (>=5 days) | 15 Industrial Visit | 16 TOEFL/IELTS/BEC | 17 Startup | 18–21 Patents (Filed/Published/Approved/Licensed) | 22 Prototype | 23 Product Award | 24 Industry Tech | 25 VC Funding | 26 Startup Employment | 27 Societal Innovation | 28 Prof Society Role | 29 College Assoc | 30 Fest/Tech Event Role | 31 Hobby Club | 32 Elected Student Rep

Return ONLY a valid JSON object with a "results" array. No markdown, no extra text.
{
  "results": [
    {
      "certIndex": 1,
      "eligible": true,
      "code": "3.16",
      "points": 30,
      "hours": 0,
      "detectedTitle": "Short Event/Certificate Title",
      "detectedLogo": "Issuer Name or None",
      "reason": "1-sentence verification reason citing recipient, issuer, and rule."
    }
  ]
}"""


def _check_origin(request: Request) -> None:
    origin = (request.headers.get("origin") or request.headers.get("referer") or "").lower()
    if "keralatimetable.in" not in origin and "localhost" not in origin and "127.0.0.1" not in origin:
        raise HTTPException(403, "Forbidden origin")


def _prune_old_jobs() -> None:
    now = time.time()
    for jid in list(_VISION_JOBS.keys()):
        job = _VISION_JOBS.get(jid)
        if not job:
            continue
        finished_at = job.get("finished_at")
        if finished_at and (now - finished_at > 90):
            _VISION_JOBS.pop(jid, None)
        elif now - job.get("created_at", now) > 300:
            _VISION_JOBS.pop(jid, None)


def _get_queue_position(job_id: str) -> int:
    try:
        return list(_QUEUED_ORDER).index(job_id) + 1
    except ValueError:
        return 0


def _estimate_eta_seconds(position: int) -> int:
    if position <= 0:
        return max(2, int(round(_AVG_BATCH_SEC)))
    batches_ahead = (position + VISION_MAX_CONCURRENCY - 1) // VISION_MAX_CONCURRENCY
    return max(2, int(round(batches_ahead * _AVG_BATCH_SEC)))


async def _execute_vision_batch(
    user_id: str,
    scheme: str,
    sheets: list[str],
    pdf_summary: str,
) -> dict:
    nv_keys = [k.strip() for k in NVIDIA_API_KEY.split(",") if k.strip()]
    gr_keys = [k.strip() for k in GROQ_API_KEY.split(",") if k.strip()]
    random.shuffle(nv_keys)
    random.shuffle(gr_keys)

    providers: list[tuple[str, str, str, str]] = []
    for k in nv_keys:
        providers.append(("nvidia", "https://integrate.api.nvidia.com/v1/chat/completions", NVIDIA_VISION_MODEL, k))
    for k in gr_keys:
        providers.append(("groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_VISION_MODEL, k))

    if not providers:
        raise RuntimeError("AI verification service is not configured")

    expected_count = len(sheets)
    today_str = datetime.now(IST).strftime("%B %d, %Y")
    code_hint = 'codes "1.1" to "3.17"' if scheme == "2024" else 'numeric codes "1" to "32"'

    content = [
        {
            "type": "text",
            "text": (
                f"Today's date is {today_str}. Selected KTU Curriculum: {scheme} Scheme (use {code_hint}).\n"
                f"Audit these {expected_count} certificate(s) and return EXACTLY {expected_count} object(s) in `results`.\n"
                f"PDF Layer Text:\n{pdf_summary}"
            ),
        }
    ]
    for b64 in sheets:
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:image/jpeg;base64,{b64}"},
        })

    base_messages = [
        {"role": "system", "content": VISION_SYSTEM_PROMPT},
        {"role": "user", "content": content},
    ]

    last_error = "Vision audit failed"
    async with httpx.AsyncClient(timeout=60.0) as client:
        for provider_name, api_url, model_id, api_key in providers:
            payload = {
                "model": model_id,
                "messages": base_messages,
                "temperature": 0.1,
                "max_tokens": 4096 if provider_name == "nvidia" else 2048,
            }
            if provider_name == "groq":
                payload["response_format"] = {"type": "json_object"}

            try:
                res = await client.post(
                    api_url,
                    headers={"Authorization": f"Bearer {api_key}"},
                    json=payload,
                )
                if res.status_code != 200:
                    last_error = f"{provider_name} HTTP {res.status_code}: {res.text[:240]}"
                    print(f"[vision-audit] fallback: {last_error}")
                    continue

                raw = res.json()["choices"][0]["message"]["content"]
                data = _extract_json_payload(raw)
                raw_results = data.get("results", data) if isinstance(data, dict) else data
                results = _normalize_batch_results(raw_results, expected_count)
                new_used = _increment_daily_used(user_id, expected_count)
                return {
                    "status": "done",
                    "results": results,
                    "quota": {
                        "used": new_used,
                        "limit": DAILY_CERT_LIMIT,
                        "remaining": max(0, DAILY_CERT_LIMIT - new_used),
                    },
                }
            except Exception as e:
                last_error = f"{provider_name}: {e}"
                print(f"[vision-audit] exception: {last_error}")
                continue

    print(f"[vision-audit] all providers failed: {last_error}")
    raise RuntimeError("Verification service is temporarily busy. Please retry in a few seconds.")


async def _vision_worker() -> None:
    global _AVG_BATCH_SEC
    assert _VISION_QUEUE is not None
    while True:
        job_id = await _VISION_QUEUE.get()
        try:
            try:
                _QUEUED_ORDER.remove(job_id)
            except ValueError:
                pass
            job = _VISION_JOBS.get(job_id)
            if not job:
                continue

            job["status"] = "processing"
            payload = job.pop("payload", None)
            if not payload:
                job["status"] = "error"
                job["error"] = "Invalid job payload"
                job["finished_at"] = time.time()
                continue

            t0 = time.time()
            try:
                result = await _execute_vision_batch(
                    user_id=payload["user_id"],
                    scheme=payload["scheme"],
                    sheets=payload["sheets"],
                    pdf_summary=payload["pdf_summary"],
                )
                elapsed = max(1.0, time.time() - t0)
                _AVG_BATCH_SEC = (_AVG_BATCH_SEC * 0.7) + (elapsed * 0.3)
                job["status"] = "done"
                job["result"] = result
            except Exception as e:
                job["status"] = "error"
                job["error"] = str(e)
            finally:
                job["finished_at"] = time.time()
        finally:
            _VISION_QUEUE.task_done()


_index_etag = ""
_index_status: dict = {"refreshed_at": None, "error": None, "runs": 0}


async def _refresh_index_db() -> None:
    """Replace the local search index when the copy on the HF dataset has changed."""
    global _index_etag
    async with httpx.AsyncClient(timeout=60.0) as client:
        head = await client.head(INDEX_DB_URL)  # 302 carries the file's etag; not followed
        etag = head.headers.get("x-linked-etag", "")
        if not etag or etag == _index_etag:
            return
        res = await client.get(INDEX_DB_URL, follow_redirects=True)
        res.raise_for_status()
        if not res.content.startswith(b"SQLite format 3"):
            raise ValueError("downloaded index is not a SQLite file")
        tmp = f"{repo.DB_PATH}.tmp"
        with open(tmp, "wb") as f:
            f.write(res.content)
        os.replace(tmp, repo.DB_PATH)
        _index_etag = etag
        _index_status["refreshed_at"] = datetime.now(IST).isoformat()
        print(f"[index] refreshed {repo.DB_PATH} ({len(res.content)} bytes)", flush=True)


async def _index_refresher() -> None:
    print("[index] refresher started", flush=True)
    while True:
        _index_status["runs"] += 1
        try:
            await _refresh_index_db()
            _index_status["error"] = None
        except Exception as e:
            _index_status["error"] = repr(e)
            print(f"[index] refresh failed: {e!r}", flush=True)
        await asyncio.sleep(INDEX_REFRESH_SEC)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _VISION_QUEUE
    _VISION_QUEUE = asyncio.Queue()
    workers = [asyncio.create_task(_vision_worker()) for _ in range(VISION_MAX_CONCURRENCY)]
    workers.append(asyncio.create_task(_index_refresher()))
    try:
        yield
    finally:
        for w in workers:
            w.cancel()


app = FastAPI(
    title="KTU Papers API",
    version="2.5",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://keralatimetable.in",
        "https://www.keralatimetable.in",
        "https://account.keralatimetable.in",
        "http://localhost:5500",
        "http://127.0.0.1:5500",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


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


class DailyCheckInReq(BaseModel):
    uid: str
    username: str


class Wrapped26Req(BaseModel):
    uid: str
    username: str
    score: int = 0
    total: int = 15
    accuracy: int = 0
    persona: str = ""
    timeSeconds: int = 0
    latestCard: dict | None = None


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


def _ist_today_key() -> str:
    return datetime.now(IST).strftime("%Y-%m-%d")


def _ist_date_key(offset_days: int = 0) -> str:
    return (datetime.now(IST) - timedelta(days=offset_days)).strftime("%Y-%m-%d")


def _ist_period_keys() -> tuple[str, str, str]:
    now_ist = datetime.now(IST)
    today_key = now_ist.strftime("%Y-%m-%d")
    month_key = now_ist.strftime("%Y-%m")
    iso_year, iso_week, _ = now_ist.isocalendar()
    week_key = f"{iso_year}-W{iso_week:02d}"
    return today_key, week_key, month_key


def _resolve_canonical_code(raw_query: str, results: list[dict]) -> str | None:
    """Resolve lowercase, spaced, or subject-name queries to one valid KTU course code."""
    if not results:
        return None

    clean_q = re.sub(r"[\s-]+", "", str(raw_query or "").strip().upper())

    freq: Counter[str] = Counter()
    for r in results:
        code = re.sub(r"[\s-]+", "", str(r.get("course_code") or "").strip().upper())
        if PYQ_CODE_RE.match(code):
            freq[code] += 1

    if not freq:
        return None

    # 1. Exact course code match inside actual returned papers
    if PYQ_CODE_RE.match(clean_q) and clean_q in freq:
        return clean_q

    # 2. Subject-name search: log only if >= 60% of results belong to one course code
    top_code, top_count = freq.most_common(1)[0]
    if top_count / len(results) >= 0.6:
        return top_code

    # 3. Too vague (e.g. "maths" returning mixed course codes) -> ignore
    return None


def _log_pyq_trending(raw_query: str, results: list[dict]) -> None:
    """Background task: atomically increments today's IST counter for a valid PYQ search."""
    code = _resolve_canonical_code(raw_query, results)
    if not code:
        return

    today_key = _ist_today_key()
    if FIREBASE_READY:
        try:
            fb_db.reference(f"pyq_trending/{today_key}/{code}").transaction(
                lambda cur: int(cur or 0) + 1
            )
            return
        except Exception as e:
            print(f"[pyq-trending] write fallback: {e}")

    day_bucket = _MEM_PYQ_TRENDING.setdefault(today_key, {})
    day_bucket[code] = day_bucket.get(code, 0) + 1


def _prune_expired_trending(expired_keys: list[str]) -> None:
    """Background task: deletes pyq_trending date buckets older than the rolling window."""
    if not expired_keys:
        return
    if FIREBASE_READY:
        ref = fb_db.reference("pyq_trending")
        for key in expired_keys:
            try:
                ref.child(key).delete()
            except Exception:
                pass
    for key in expired_keys:
        _MEM_PYQ_TRENDING.pop(key, None)


def _award_leaderboard_xp(path: str, delta: int, meta: dict) -> int:
    def _tx(cur):
        data = dict(cur) if isinstance(cur, dict) else {}
        data.update(meta)
        data["xp"] = int(data.get("xp") or 0) + delta
        return data

    updated = fb_db.reference(path).transaction(_tx)
    return int(updated.get("xp", delta)) if isinstance(updated, dict) else delta


def _extract_history_streak(handle: str, up_to_date: str | None = None) -> tuple[int, int, str, str]:
    """Reconstructs (count, best, last_date, freeze_used_month) from xpHistory for existing users."""
    try:
        raw = fb_db.reference(f"xpHistory/{handle}").order_by_child("createdAt").limit_to_last(40).get()
    except Exception:
        raw = fb_db.reference(f"xpHistory/{handle}").get()

    if not isinstance(raw, dict):
        return 0, 0, "", ""

    dates: set[str] = set()
    for item in raw.values():
        if not isinstance(item, dict):
            continue
        detail = str(item.get("detail") or "")
        m = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", detail)
        if m:
            d_key = m.group(1)
        elif item.get("createdAt"):
            try:
                ts_sec = float(item["createdAt"]) / 1000.0
                d_key = datetime.fromtimestamp(ts_sec, tz=IST).strftime("%Y-%m-%d")
            except Exception:
                continue
        else:
            continue
        if up_to_date is None or d_key <= up_to_date:
            dates.add(d_key)

    sorted_dates = sorted(dates)
    if not sorted_dates:
        return 0, 0, "", ""

    run = 1
    best = 1
    freeze_used_month = ""
    for i in range(1, len(sorted_dates)):
        prev_d = datetime.strptime(sorted_dates[i - 1], "%Y-%m-%d").date()
        curr_d = datetime.strptime(sorted_dates[i], "%Y-%m-%d").date()
        diff = (curr_d - prev_d).days
        curr_month = sorted_dates[i][:7]
        if diff == 1:
            run += 1
        elif diff == 2 and freeze_used_month != curr_month:
            run += 1
            freeze_used_month = curr_month
        else:
            run = 1
        if run > best:
            best = run

    return run, best, sorted_dates[-1], freeze_used_month


def _compute_next_streak(uid: str, handle: str, profile: dict, today_key: str) -> tuple[dict, bool]:
    """Calculates today's updated streak + monthly freeze state."""
    today_date = datetime.strptime(today_key, "%Y-%m-%d").date()
    yesterday_key = (today_date - timedelta(days=1)).strftime("%Y-%m-%d")
    two_days_ago_key = (today_date - timedelta(days=2)).strftime("%Y-%m-%d")
    cur_month = today_key[:7]

    prev = profile.get("streak") if isinstance(profile.get("streak"), dict) else {}
    last_date = str(prev.get("lastDate") or "")
    if last_date:
        count = int(prev.get("count") or 0)
        best = int(prev.get("best") or count)
        freeze_used_month = str(prev.get("freezeUsedMonth") or "")
    else:
        count, best, last_date, freeze_used_month = _extract_history_streak(handle, up_to_date=yesterday_key)

    freeze_triggered = False
    if last_date == today_key and count > 0:
        pass
    elif last_date == yesterday_key and count > 0:
        count += 1
    elif last_date == two_days_ago_key and count > 0 and freeze_used_month != cur_month:
        count += 1
        freeze_used_month = cur_month
        freeze_triggered = True
    else:
        count = 1

    best = max(best, count)
    next_streak = {
        "count": count,
        "best": best,
        "lastDate": today_key,
        "freezeUsedMonth": freeze_used_month,
    }
    return next_streak, freeze_triggered


def _sanitize_uid(raw_uid: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "_", str(raw_uid or "").strip().lower())
    return cleaned[:64]


def _get_daily_used(uid: str) -> int:
    day = _ist_today_key()
    safe_uid = _sanitize_uid(uid)
    if not safe_uid:
        return 0
    if FIREBASE_READY:
        try:
            val = fb_db.reference(f"ai_daily_usage/{day}/{safe_uid}").get()
            return int(val or 0)
        except Exception as e:
            print(f"Quota read fallback: {e}")
    return _MEM_DAILY_USAGE.get(day, {}).get(safe_uid, 0)


def _increment_daily_used(uid: str, delta: int) -> int:
    day = _ist_today_key()
    safe_uid = _sanitize_uid(uid)
    if not safe_uid:
        return 0
    if FIREBASE_READY:
        try:
            ref = fb_db.reference(f"ai_daily_usage/{day}/{safe_uid}")
            new_val = ref.transaction(lambda cur: int(cur or 0) + delta)
            return int(new_val or delta)
        except Exception as e:
            print(f"Quota write fallback: {e}")
    for old_day in list(_MEM_DAILY_USAGE.keys()):
        if old_day != day:
            _MEM_DAILY_USAGE.pop(old_day, None)
    day_bucket = _MEM_DAILY_USAGE.setdefault(day, {})
    day_bucket[safe_uid] = day_bucket.get(safe_uid, 0) + delta
    return day_bucket[safe_uid]


def _extract_json_payload(raw: str) -> dict | list:
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", str(raw or ""), flags=re.IGNORECASE)
    cleaned = re.sub(r"```json|```", "", cleaned, flags=re.IGNORECASE).strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            return json.loads(cleaned[start:end + 1])
        raise


def _normalize_batch_results(raw_results: list, expected_count: int) -> list[dict]:
    """Ensures the response always has exactly expected_count items in order without shifting indexes."""
    if not isinstance(raw_results, list):
        raw_results = []
    normalized: list[dict] = []
    for idx in range(expected_count):
        if idx < len(raw_results) and isinstance(raw_results[idx], dict):
            item = dict(raw_results[idx])
            item.setdefault("certIndex", idx + 1)
            item.setdefault("eligible", False)
            item.setdefault("code", "none")
            item.setdefault("points", 0)
            item.setdefault("hours", 0)
            item.setdefault("detectedTitle", f"Certificate #{idx + 1}")
            item.setdefault("detectedLogo", "None")
            item.setdefault("reason", "Verification completed.")
            normalized.append(item)
        else:
            normalized.append({
                "certIndex": idx + 1,
                "eligible": False,
                "code": "none",
                "points": 0,
                "hours": 0,
                "detectedTitle": f"Certificate #{idx + 1}",
                "detectedLogo": "None",
                "reason": "Could not read this file cleanly in the batch—please retry uploading it individually.",
            })
    return normalized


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
def search(
    background_tasks: BackgroundTasks,
    q: str = Query(..., min_length=2),
    year: int | None = None,
    limit: int = 50,
):
    """Search papers by course code or keyword with exact-match priority, deduplication & background trending log."""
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

    # Log only valid searches that actually returned PYQs (0ms impact on response)
    if final_results:
        background_tasks.add_task(_log_pyq_trending, q, final_results)

    return {"query": q, "year": year, "count": len(final_results), "results": final_results}


@app.get("/trending")
def trending_pyqs(
    response: Response,
    background_tasks: BackgroundTasks,
    days: int = Query(15, ge=1, le=30),
    limit: int = Query(7, ge=1, le=15),
):
    """Returns the top searched valid KTU course codes over the last 15 days (IST), cached for 30 mins."""
    response.headers["Cache-Control"] = f"public, max-age={TRENDING_CACHE_TTL_SEC}"
    cache_key = (days, limit)
    now = time.time()

    cached = _TRENDING_CACHE.get(cache_key)
    if cached and (now - cached[0] < TRENDING_CACHE_TTL_SEC):
        return cached[1]

    valid_dates = {_ist_date_key(i) for i in range(days)}
    keep_dates = {_ist_date_key(i) for i in range(max(days, 15))}
    all_days: dict = {}

    if FIREBASE_READY:
        try:
            raw = fb_db.reference("pyq_trending").get()
            if isinstance(raw, dict):
                all_days = raw
        except Exception as e:
            print(f"[pyq-trending] read fallback: {e}")
            all_days = _MEM_PYQ_TRENDING
    else:
        all_days = _MEM_PYQ_TRENDING

    totals: Counter[str] = Counter()
    expired_keys: list[str] = []

    for date_key, counts in all_days.items():
        if date_key not in keep_dates:
            expired_keys.append(date_key)
        if date_key not in valid_dates or not isinstance(counts, dict):
            continue
        for code, count in counts.items():
            try:
                totals[code] += int(count)
            except (ValueError, TypeError):
                pass

    if expired_keys:
        background_tasks.add_task(_prune_expired_trending, expired_keys)

    top = [{"code": code, "count": cnt} for code, cnt in totals.most_common(limit)]
    payload = {"days": days, "top": top}
    _TRENDING_CACHE[cache_key] = (now, payload)
    return payload


@app.get("/index-status")
def index_status():
    """Shows whether the search index is being refreshed from the HF dataset."""
    con = repo._connect()
    try:
        row = con.execute(
            "SELECT COUNT(*), MAX(CAST(SUBSTR(handle, INSTR(handle, '/') + 1) AS INTEGER)) FROM papers"
        ).fetchone()
    finally:
        con.close()
    return {**_index_status, "etag": _index_etag, "db_path": repo.DB_PATH, "papers": row[0], "max_handle": row[1]}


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
    Accepts uploaded PDF study notes or PPT slides (as base64),
    strips existing third-party watermarks (like Ktunotes.live / Ktuspecial.in),
    and stamps them using keralattlogo.png (LOGO_BYTES) with adjustable logo_opacity & logo_scale.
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
    _check_origin(request)
    if not TG_BOT_TOKEN:
        raise HTTPException(500, "TG_BOT_TOKEN secret not configured in Space")
    return {
        "t": [ord(c) ^ 42 for c in TG_BOT_TOKEN],
        "c": [ord(c) ^ 42 for c in TG_CHAT_ID],
    }


@app.post("/gemini-auth")
async def gemini_auth(request: Request):
    """Returns XOR-masked Gemini, Groq, OpenRouter & HF API keys from Hugging Face Secrets ONLY to keralatimetable.in."""
    _check_origin(request)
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


@app.post("/xp/daily-checkin")
def xp_daily_checkin(request: Request, req: DailyCheckInReq):
    """Cross-subdomain daily +5 XP check-in + live streak sync across all pages."""
    _check_origin(request)
    if not FIREBASE_READY:
        raise HTTPException(500, "FIREBASE_CREDENTIALS not configured in Space Secrets")

    uid = str(req.uid or "").strip()
    handle = str(req.username or "").strip().lstrip("@").lower()
    if not uid or not re.match(r"^[a-z0-9_]{3,20}$", handle):
        raise HTTPException(400, "Invalid account session")

    owner_uid = fb_db.reference(f"usernames/{handle}").get()
    if owner_uid != uid:
        raise HTTPException(403, "Account verification failed")

    today_key, week_key, month_key = _ist_period_keys()
    claim_ref = fb_db.reference(f"xp_daily_claims/{today_key}/{handle}")
    claim_token = uuid.uuid4().hex

    def _claim_tx(cur):
        return cur if cur is not None else claim_token

    stored_token = claim_ref.transaction(_claim_tx)
    if stored_token != claim_token:
        prev_streak = fb_db.reference(f"users/{uid}/streak").get()
        streak_count = int(prev_streak.get("count") or 0) if isinstance(prev_streak, dict) else 0
        if streak_count <= 0:
            run, best, last_d, freeze_m = _extract_history_streak(handle, up_to_date=today_key)
            streak_count = max(1, run)
            fb_db.reference(f"users/{uid}/streak").set({
                "count": streak_count,
                "best": max(streak_count, best),
                "lastDate": last_d or today_key,
                "freezeUsedMonth": freeze_m,
            })
        return {
            "ok": False,
            "already_claimed": True,
            "date": today_key,
            "xp": 0,
            "streak": streak_count,
        }

    profile = fb_db.reference(f"users/{uid}").get() or {}
    next_streak, freeze_triggered = _compute_next_streak(uid, handle, profile, today_key)
    fb_db.reference(f"users/{uid}/streak").set(next_streak)

    meta = {
        "name": profile.get("name") or handle,
        "sem": profile.get("sem") or "",
        "branch": profile.get("branch") or "",
        "streak": next_streak["count"],
        "avatar": profile.get("avatar") or {
            "style": "notionists",
            "seed": handle,
            "bg": "indigo",
            "frame": "glass",
        },
    }

    _award_leaderboard_xp(f"leaderboards/weekly/{week_key}/{handle}", DAILY_CHECKIN_XP, meta)
    _award_leaderboard_xp(f"leaderboards/monthly/{month_key}/{handle}", DAILY_CHECKIN_XP, meta)
    lifetime_xp = _award_leaderboard_xp(f"leaderboards/lifetime/{handle}", DAILY_CHECKIN_XP, meta)

    fb_db.reference(f"xpHistory/{handle}").push({
        "type": "daily",
        "label": "Daily Visit Bonus",
        "detail": f"Daily check-in ({today_key})",
        "xp": DAILY_CHECKIN_XP,
        "createdAt": int(time.time() * 1000),
    })

    return {
        "ok": True,
        "already_claimed": False,
        "xp": DAILY_CHECKIN_XP,
        "date": today_key,
        "lifetime_xp": lifetime_xp,
        "streak": next_streak["count"],
        "best": next_streak["best"],
        "freezeTriggered": freeze_triggered,
    }


@app.get("/xp/wrapped26")
def xp_wrapped26_status(request: Request, uid: str = Query(...), username: str = Query(...)):
    """Returns a user's saved Wrapped '26 card across devices."""
    _check_origin(request)
    if not FIREBASE_READY:
        raise HTTPException(500, "FIREBASE_CREDENTIALS not configured in Space Secrets")

    clean_uid = str(uid or "").strip()
    handle = str(username or "").strip().lstrip("@").lower()
    if not clean_uid or not re.match(r"^[a-z0-9_]{3,20}$", handle):
        raise HTTPException(400, "Invalid account session")

    owner_uid = fb_db.reference(f"usernames/{handle}").get()
    if owner_uid != clean_uid:
        raise HTTPException(403, "Account verification failed")

    saved_card = fb_db.reference(f"users/{clean_uid}/wrapped26/latestCard").get()
    already_claimed = fb_db.reference(f"wrapped26_xp_claims/{handle}").get() is not None
    return {
        "completed": isinstance(saved_card, dict),
        "already_claimed": already_claimed,
        "latestCard": saved_card if isinstance(saved_card, dict) else None,
    }


@app.post("/xp/wrapped26")
def xp_wrapped26_claim(request: Request, req: Wrapped26Req):
    """Saves latest Wrapped '26 card & awards flat +50 XP strictly once per account."""
    _check_origin(request)
    if not FIREBASE_READY:
        raise HTTPException(500, "FIREBASE_CREDENTIALS not configured in Space Secrets")

    uid = str(req.uid or "").strip()
    handle = str(req.username or "").strip().lstrip("@").lower()
    if not uid or not re.match(r"^[a-z0-9_]{3,20}$", handle):
        raise HTTPException(400, "Invalid account session")

    owner_uid = fb_db.reference(f"usernames/{handle}").get()
    if owner_uid != uid:
        raise HTTPException(403, "Account verification failed")

    now_ms = int(time.time() * 1000)

    # Always save/update latest card so replays refresh the card
    if isinstance(req.latestCard, dict):
        fb_db.reference(f"users/{uid}/wrapped26").set({
            "latestCard": req.latestCard,
            "updatedAt": now_ms,
        })

    # Log attempt for analytics
    fb_db.reference("wrapped26_quiz_results").push({
        "uid": uid,
        "username": handle,
        "score": req.score,
        "totalQuestions": req.total,
        "accuracyPercent": req.accuracy,
        "persona": req.persona[:60],
        "timeSeconds": req.timeSeconds,
        "completedAt": now_ms,
    })

    # Atomic once-per-account +50 XP claim
    claim_ref = fb_db.reference(f"wrapped26_xp_claims/{handle}")
    claim_token = uuid.uuid4().hex
    stored_token = claim_ref.transaction(lambda cur: cur if cur is not None else claim_token)
    if stored_token != claim_token:
        return {
            "ok": False,
            "already_claimed": True,
            "xp": 0,
        }

    _, week_key, month_key = _ist_period_keys()
    profile = fb_db.reference(f"users/{uid}").get() or {}
    streak_obj = profile.get("streak") if isinstance(profile.get("streak"), dict) else {}
    streak_count = int(streak_obj.get("count") or 0)

    meta = {
        "name": profile.get("name") or handle,
        "sem": profile.get("sem") or "",
        "branch": profile.get("branch") or "",
        "avatar": profile.get("avatar") or {
            "style": "notionists",
            "seed": handle,
            "bg": "indigo",
            "frame": "glass",
        },
    }
    if streak_count > 0:
        meta["streak"] = streak_count

    _award_leaderboard_xp(f"leaderboards/weekly/{week_key}/{handle}", WRAPPED26_XP, meta)
    _award_leaderboard_xp(f"leaderboards/monthly/{month_key}/{handle}", WRAPPED26_XP, meta)
    lifetime_xp = _award_leaderboard_xp(f"leaderboards/lifetime/{handle}", WRAPPED26_XP, meta)

    fb_db.reference(f"xpHistory/{handle}").push({
        "type": "quiz",
        "label": "Wrapped '26 Quiz",
        "detail": f"Scored {req.score}/{req.total} · {req.persona}"[:90],
        "xp": WRAPPED26_XP,
        "createdAt": now_ms,
    })

    return {
        "ok": True,
        "already_claimed": False,
        "xp": WRAPPED26_XP,
        "lifetime_xp": lifetime_xp,
    }


@app.get("/vision-quota")
def vision_quota(request: Request, user_id: str = Query(..., min_length=1)):
    """Returns remaining daily certificate scans for a signed-in student account (resets 12:00 AM IST)."""
    _check_origin(request)
    used = _get_daily_used(user_id)
    return {
        "used": used,
        "limit": DAILY_CERT_LIMIT,
        "remaining": max(0, DAILY_CERT_LIMIT - used),
        "date": _ist_today_key(),
    }


@app.post("/vision-audit")
async def vision_audit(request: Request):
    """Enqueues a certificate batch and returns a job_id with live queue position & ETA."""
    _check_origin(request)
    _prune_old_jobs()
    if _VISION_QUEUE is None:
        raise HTTPException(503, "Queue is initializing. Please retry.")
    if len(_QUEUED_ORDER) >= VISION_MAX_QUEUE:
        raise HTTPException(429, "High student traffic right now—please retry in 30 seconds.")

    body = await request.json()
    user_id = _sanitize_uid(body.get("userId", ""))
    if not user_id:
        raise HTTPException(401, "Sign in required to verify certificates")

    sheets = body.get("sheets", [])[:3]
    pdf_summary = str(body.get("pdfSummary", ""))[:3500]
    expected_count = len(sheets)
    scheme = str(body.get("scheme", "2024")).strip()
    if not sheets:
        raise HTTPException(400, "No certificate images provided")

    used_today = _get_daily_used(user_id)
    remaining_today = max(0, DAILY_CERT_LIMIT - used_today)
    if expected_count > remaining_today:
        raise HTTPException(
            429,
            f"Daily limit reached ({used_today}/{DAILY_CERT_LIMIT} certificates used today). Resets at 12:00 AM IST.",
        )

    job_id = uuid.uuid4().hex[:16]
    _VISION_JOBS[job_id] = {
        "status": "queued",
        "created_at": time.time(),
        "finished_at": None,
        "result": None,
        "error": None,
        "payload": {
            "user_id": user_id,
            "scheme": scheme,
            "sheets": sheets,
            "pdf_summary": pdf_summary,
        },
    }
    _QUEUED_ORDER.append(job_id)
    await _VISION_QUEUE.put(job_id)
    pos = _get_queue_position(job_id)
    return {
        "status": "queued",
        "job_id": job_id,
        "position": pos,
        "eta_seconds": _estimate_eta_seconds(pos),
    }


@app.get("/vision-job/{job_id}")
def vision_job_status(request: Request, job_id: str):
    """Polls live queue position, processing state, or completed results for a queued audit job."""
    _check_origin(request)
    _prune_old_jobs()
    job = _VISION_JOBS.get(job_id)
    if not job:
        raise HTTPException(404, "Job expired or not found. Please retry.")
    status = job["status"]
    if status == "queued":
        pos = _get_queue_position(job_id)
        return {
            "status": "queued",
            "position": pos,
            "eta_seconds": _estimate_eta_seconds(pos),
        }
    if status == "processing":
        return {
            "status": "processing",
            "position": 0,
            "eta_seconds": _estimate_eta_seconds(0),
        }
    if status == "done":
        return job["result"]
    return {
        "status": "error",
        "detail": job.get("error") or "Verification failed. Please retry.",
    }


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
