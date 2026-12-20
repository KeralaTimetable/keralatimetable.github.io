"""
ktu_repo.py
-----------
Search KTU question papers and fetch paper details (course code, exam session
like "December 2025", PDF URL) directly from the source DSpace repository.

Hardened for Cloudflare Worker + HTTPS proxy deployments:
- SQLite WAL mode + busy_timeout for safe concurrent reads/writes
- OAI-PMH harvesting + XMLUI web fallback (catches new uploads when OAI is stale)
- True chronological sorting (Year DESC, Month DESC)
- SSRF-safe handle-based PDF downloads + Worker proxy URL support
"""

from __future__ import annotations
import os
import re
import sqlite3
import time
import html
from dataclasses import dataclass, asdict
from typing import Optional
from urllib.parse import quote
from xml.etree import ElementTree as ET

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

# ----------------------------------------------------------------------------- config
REPO_HOST  = os.getenv("KTU_REPO_HOST", "http://202.88.225.92").rstrip("/")
XMLUI      = f"{REPO_HOST}/xmlui"
OAI_URL    = f"{REPO_HOST}/oai/request"
DB_PATH    = os.getenv("KTU_DB_PATH", "ktu_index.db")
USER_AGENT = "Mozilla/5.0 (compatible; KTUPaperBot/1.0)"

PDF_PROXY_BASE = os.getenv("KTU_PDF_PROXY_BASE", "").rstrip("/")

# ----------------------------------------------------------------------------- http session with retries
def make_session() -> requests.Session:
    s = requests.Session()
    s.headers.update({"User-Agent": USER_AGENT})
    retry = Retry(
        total=4,
        backoff_factor=1.2,
        status_forcelist=[429, 500, 502, 503, 504],
        allowed_methods=["GET"],
    )
    s.mount("http://", HTTPAdapter(max_retries=retry))
    s.mount("https://", HTTPAdapter(max_retries=retry))
    return s

SESSION = make_session()

# ----------------------------------------------------------------------------- parsing helpers
MONTHS = (
    "JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|"
    "SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER"
)
_SESSION_RE = re.compile(rf"\b({MONTHS})\b[\s,./-]*([0-9]{{4}})", re.I)
_COURSE_RE  = re.compile(r"\b([A-Z]{2,6})\s*0?\s*([0-9]{3}[A-Z]?)\b")
_HANDLE_RE  = re.compile(r"^\d+/\d+$")
_XMLUI_LINK_RE = re.compile(
    r'<a[^>]+href=["\'](?:https?://[^"\']+)?(?:/xmlui)?/?handle/(\d+/\d+)(?:[;?][^"\']*)?["\'][^>]*>(.*?)</a>',
    re.I | re.S,
)

_MONTH_ORDER_SQL = """
CASE LOWER(exam_month)
    WHEN 'december'  THEN 12 WHEN 'november'  THEN 11 WHEN 'october'   THEN 10
    WHEN 'september' THEN 9  WHEN 'august'    THEN 8  WHEN 'july'      THEN 7
    WHEN 'june'      THEN 6  WHEN 'may'       THEN 5  WHEN 'april'     THEN 4
    WHEN 'march'     THEN 3  WHEN 'february'  THEN 2  WHEN 'january'   THEN 1
    ELSE 0
END
"""

def parse_session(title: str):
    """Return (month, year, 'Month Year') extracted from the paper title."""
    m = _SESSION_RE.search(title or "")
    if not m:
        return None, None, None
    month = m.group(1).title()
    year = int(m.group(2))
    return month, year, f"{month} {year}"

def parse_course_code(title: str) -> Optional[str]:
    """Return a normalised course code like 'MAT101' / 'GAMAT101' if present."""
    m = _COURSE_RE.search((title or "").upper())
    return (m.group(1) + m.group(2)) if m else None

def validate_handle(handle: str) -> str:
    """Validate DSpace handle format (e.g. '1/8891') to prevent path/SSRF abuse."""
    h = (handle or "").strip()
    if not _HANDLE_RE.match(h):
        raise ValueError(f"Invalid handle: {handle!r}")
    return h

# ----------------------------------------------------------------------------- data model
@dataclass
class Paper:
    handle: str
    title: str
    course_code: Optional[str]
    exam_month: Optional[str]
    exam_year: Optional[int]
    exam_session: Optional[str]
    item_url: str
    pdf_url: Optional[str]

    def to_dict(self):
        return asdict(self)

# ----------------------------------------------------------------------------- DB
def _connect() -> sqlite3.Connection:
    con = sqlite3.connect(DB_PATH, timeout=30.0)
    con.execute("PRAGMA journal_mode=WAL;")
    con.execute("PRAGMA busy_timeout=5000;")
    con.execute("""CREATE TABLE IF NOT EXISTS papers(
        handle TEXT PRIMARY KEY,
        title TEXT,
        course_code TEXT,
        exam_month TEXT,
        exam_year INTEGER,
        exam_session TEXT,
        item_url TEXT,
        pdf_url TEXT
    )""")
    con.execute("CREATE INDEX IF NOT EXISTS idx_course ON papers(course_code)")
    con.execute("CREATE INDEX IF NOT EXISTS idx_year ON papers(exam_year DESC)")
    con.commit()
    return con

def _upsert_paper(con: sqlite3.Connection, handle: str, title: str) -> None:
    month, year, sess = parse_session(title)
    p = Paper(
        handle=handle,
        title=title,
        course_code=parse_course_code(title),
        exam_month=month,
        exam_year=year,
        exam_session=sess,
        item_url=f"{XMLUI}/handle/{handle}",
        pdf_url=None,
    )
    con.execute(
        """INSERT INTO papers
           (handle,title,course_code,exam_month,exam_year,exam_session,item_url,pdf_url)
           VALUES(?,?,?,?,?,?,?,?)
           ON CONFLICT(handle) DO UPDATE SET
           title=excluded.title, course_code=excluded.course_code,
           exam_month=excluded.exam_month, exam_year=excluded.exam_year,
           exam_session=excluded.exam_session, item_url=excluded.item_url""",
        (
            p.handle, p.title, p.course_code, p.exam_month,
            p.exam_year, p.exam_session, p.item_url, None,
        ),
    )

# ----------------------------------------------------------------------------- harvest (OAI-PMH)
_OAI_NS = {
    "oai": "http://www.openarchives.org/OAI/2.0/",
    "dc":  "http://purl.org/dc/elements/1.1/",
    "od":  "http://www.openarchives.org/OAI/2.0/oai_dc/",
}

def harvest(
    max_pages: int | None = None,
    sleep: float = 0.5,
    from_date: Optional[str] = None,
) -> int:
    """Harvest records via OAI-PMH into the local SQLite index.
    Pass `from_date='YYYY-MM-DD'` for fast incremental daily syncs.
    Safe to re-run (upserts without wiping cached pdf_url)."""
    con = _connect()
    url = f"{OAI_URL}?verb=ListRecords&metadataPrefix=oai_dc"
    if from_date:
        url += f"&from={quote(from_date, safe='')}"

    stored, pages = 0, 0
    try:
        while url:
            r = SESSION.get(url, timeout=(10, 50))
            r.raise_for_status()
            root = ET.fromstring(r.text)

            for rec in root.findall(".//oai:record", _OAI_NS):
                header = rec.find("oai:header", _OAI_NS)
                if header is not None and header.attrib.get("status") == "deleted":
                    continue

                oai_id = rec.findtext(".//oai:identifier", default="", namespaces=_OAI_NS)
                handle = oai_id.split(":")[-1] if oai_id else ""
                dc = rec.find(".//od:dc", _OAI_NS)
                if not handle or dc is None:
                    continue

                title = (dc.findtext("dc:title", default="", namespaces=_OAI_NS) or "").strip()
                if not title:
                    continue

                _upsert_paper(con, handle, title)
                stored += 1

            con.commit()
            pages += 1

            token_el = root.find(".//oai:resumptionToken", _OAI_NS)
            token = (token_el.text or "").strip() if token_el is not None else ""
            if token and (max_pages is None or pages < max_pages):
                url = f"{OAI_URL}?verb=ListRecords&resumptionToken={quote(token, safe='')}"
                time.sleep(sleep)
            else:
                url = None
    finally:
        con.close()

    return stored

# ----------------------------------------------------------------------------- harvest (XMLUI web fallback)
def harvest_xmlui(
    max_pages: int = 25,
    sleep: float = 0.4,
    stop_when_known: bool = True,
) -> int:
    """Scrape DSpace XMLUI discovery, recent-submissions & browse-by-date pages.
    Catches newly uploaded papers even when DSpace's OAI-PMH index is stale."""
    con = _connect()
    existing = {row[0] for row in con.execute("SELECT handle FROM papers").fetchall()}
    added = 0

    # Prime session cookie once so Tomcat stops appending ;jsessionid
    try:
        SESSION.get(XMLUI, timeout=(10, 20))
    except Exception:
        pass

    feeds = [
        ("discover", f"{XMLUI}/discover?rpp=100&etal=0&group_by=none&sort_by=dc.date.accessioned_dt&order=desc&page={{page}}", "page"),
        ("browse",   f"{XMLUI}/browse?type=dateissued&order=DESC&rpp=100&offset={{offset}}", "offset"),
        ("recent",   f"{XMLUI}/recent-submissions?offset={{offset}}", "offset"),
    ]

    try:
        for name, url_tpl, mode in feeds:
            page_size = 20 if name == "recent" else 100
            empty_new_streak = 0
            feed_added = 0

            for page in range(max_pages):
                url = (
                    url_tpl.format(page=page + 1)
                    if mode == "page"
                    else url_tpl.format(offset=page * page_size)
                )
                try:
                    r = SESSION.get(url, timeout=(10, 35))
                    if r.status_code != 200:
                        print(f"⚠️ XMLUI [{name}] HTTP {r.status_code} on page {page + 1}")
                        break
                except Exception as e:
                    print(f"⚠️ XMLUI [{name}] fetch failed: {e}")
                    break

                raw_links = _XMLUI_LINK_RE.findall(r.text)
                page_items = 0
                page_new = 0
                seen_on_page = set()

                for handle, raw_title in raw_links:
                    if handle in seen_on_page:
                        continue
                    title = html.unescape(re.sub(r"<[^>]+>", " ", raw_title))
                    title = re.sub(r"\s+", " ", title).strip()
                    if not title:
                        continue
                    if not (parse_course_code(title) or parse_session(title)[2]):
                        continue

                    seen_on_page.add(handle)
                    page_items += 1
                    _upsert_paper(con, handle, title)
                    if handle not in existing:
                        existing.add(handle)
                        page_new += 1
                        feed_added += 1
                        added += 1

                con.commit()
                if page == 0:
                    print(f"XMLUI [{name}] page 1: {len(raw_links)} raw links -> {page_items} papers ({page_new} new)")

                if page_items == 0:
                    break

                if stop_when_known:
                    if page_new == 0:
                        empty_new_streak += 1
                        if empty_new_streak >= 5:
                            break
                    else:
                        empty_new_streak = 0

                time.sleep(sleep)

            print(f"XMLUI [{name}] total new: {feed_added}")
    finally:
        con.close()

    return added

# ----------------------------------------------------------------------------- search
def search(
    query: str,
    year: int | None = None,
    limit: int = 50,
    dedupe: bool = True,
) -> list[dict]:
    """Search the local index by course code or title keyword. Newest first."""
    con = _connect()
    try:
        q = f"%{query.strip()}%"
        sql = (
            "SELECT handle,title,course_code,exam_month,exam_year,exam_session,"
            "item_url,pdf_url FROM papers "
            "WHERE (course_code LIKE ? OR title LIKE ?)"
        )
        args: list = [q, q]
        if year:
            sql += " AND exam_year = ?"
            args.append(year)
        sql += f" ORDER BY exam_year DESC, {_MONTH_ORDER_SQL} DESC, title"
        rows = con.execute(sql, args).fetchall()
    finally:
        con.close()

    cols = [
        "handle", "title", "course_code", "exam_month",
        "exam_year", "exam_session", "item_url", "pdf_url",
    ]
    results = [dict(zip(cols, r)) for r in rows]

    if dedupe:
        seen, unique = set(), []
        for r in results:
            key = (
                (r["course_code"], r["exam_session"])
                if r["course_code"] and r["exam_session"]
                else (r["title"],)
            )
            if key in seen:
                continue
            seen.add(key)
            unique.append(r)
        results = unique

    if PDF_PROXY_BASE:
        for r in results:
            r["proxy_pdf_url"] = f"{PDF_PROXY_BASE}?handle={quote(r['handle'], safe='')}"

    return results[:limit]

# ----------------------------------------------------------------------------- resolve PDF url (lazy)
def resolve_pdf_url(handle: str) -> Optional[str]:
    """Fetch the item page and extract the real PDF bitstream URL. Cached in DB."""
    handle = validate_handle(handle)
    con = _connect()
    try:
        cached = con.execute(
            "SELECT pdf_url FROM papers WHERE handle=?", (handle,)
        ).fetchone()
        if cached and cached[0]:
            return cached[0]

        r = SESSION.get(f"{XMLUI}/handle/{handle}", timeout=(10, 35))
        r.raise_for_status()

        links = re.findall(r'(/xmlui/bitstream/handle/[^"\']+?\?sequence=\d+[^"\']*)', r.text)
        pdf_url = None
        for link in links:
            if link.lower().split("?")[0].endswith(".pdf"):
                pdf_url = REPO_HOST + html.unescape(link)
                break
        if not pdf_url and links:
            pdf_url = REPO_HOST + html.unescape(links[0])

        if pdf_url:
            con.execute("UPDATE papers SET pdf_url=? WHERE handle=?", (pdf_url, handle))
            con.commit()
        return pdf_url
    finally:
        con.close()

# ----------------------------------------------------------------------------- download (server-side proxy)
def download_pdf(pdf_url: str) -> bytes:
    """Download raw PDF bytes server-side (restricted strictly to REPO_HOST)."""
    if not pdf_url or not pdf_url.startswith(f"{REPO_HOST}/"):
        raise ValueError("Refusing to fetch URL outside configured REPO_HOST")
    r = SESSION.get(pdf_url, timeout=(10, 45))
    r.raise_for_status()
    return r.content

def download_pdf_by_handle(handle: str) -> tuple[bytes, str]:
    """Safe entry point for API routes: resolve handle -> download PDF bytes."""
    pdf_url = resolve_pdf_url(handle)
    if not pdf_url:
        raise FileNotFoundError(f"No PDF bitstream found for handle {handle}")
    return download_pdf(pdf_url), pdf_url


if __name__ == "__main__":
    import sys, json
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "harvest":
        from_arg = sys.argv[2] if len(sys.argv) > 2 else None
        print(f"Harvesting OAI-PMH (from={from_arg or 'all'})...")
        n_oai = harvest(from_date=from_arg)
        print(f"OAI-PMH stored/updated {n_oai} records.")
        print("Harvesting XMLUI discovery, recent submissions & newest pages...")
        n_xmlui = harvest_xmlui(max_pages=40 if not from_arg else 15)
        print(f"XMLUI added {n_xmlui} new records into {DB_PATH}")
    elif cmd == "xmlui":
        n_xmlui = harvest_xmlui(max_pages=40, stop_when_known=True)
        print(f"XMLUI added {n_xmlui} new records into {DB_PATH}")
    else:
        q = cmd or "MAT101"
        results = search(q, limit=10)
        print(json.dumps(results, indent=2, ensure_ascii=False))
