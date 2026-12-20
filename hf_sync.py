import os
import sqlite3
import shutil
import sys
import time
from huggingface_hub import HfApi

# Ensure local import works properly in GitHub Actions
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.append(BASE_DIR)
try:
    from ktu_repo import resolve_pdf_url, download_pdf
except ImportError:
    print("❌ Error: Could not find 'ktu_repo.py' in the current directory.")
    sys.exit(1)

# --- CONFIGURATION ---
HF_TOKEN = os.getenv("HF_TOKEN")
DATASET_REPO_ID = "KeralaTimetable/ktu-pyq-archive"
DB_PATH = os.path.join(BASE_DIR, "ktu_index.db")

BATCH_DIR = os.path.join(BASE_DIR, "temp_batch")
BATCH_SIZE = 50
MAX_RUN_SECONDS = 5 * 60 * 60  # Stop cleanly at 5h (before GitHub's 5.5h/6h cutoff)

api = HfApi()


def upload_batch(batch_dir: str, count: int, label: str = "Batch") -> bool:
    print(f"🚀 Uploading {label.lower()} of {count} files to Hugging Face...")
    try:
        api.upload_folder(
            folder_path=batch_dir,
            repo_id=DATASET_REPO_ID,
            repo_type="dataset",
            token=HF_TOKEN,
            commit_message=f"{label} upload of {count} PYQs",
        )
        print(f"✅ {label} upload successful!")
        return True
    except Exception as e:
        print(f"❌ {label} upload failed: {e}")
        return False


def sync_to_huggingface():
    start_time = time.monotonic()

    if not HF_TOKEN:
        print("❌ Error: HF_TOKEN environment variable is missing.")
        sys.exit(1)

    if not os.path.exists(DB_PATH):
        print(f"❌ Error: Database file not found at {DB_PATH}")
        sys.exit(1)

    # 1. Fetch existing files ONCE — abort if this fails so we never re-upload everything
    print("Scanning Hugging Face dataset for already uploaded files...")
    try:
        existing_files = set(
            api.list_repo_files(
                repo_id=DATASET_REPO_ID,
                repo_type="dataset",
                token=HF_TOKEN,
            )
        )
        print(f"Found {len(existing_files)} files already safely in the cloud.")
    except Exception as e:
        print(f"❌ Fatal: Could not fetch existing files list: {e}")
        sys.exit(1)

    # 2. Setup clean batch folder
    if os.path.exists(BATCH_DIR):
        shutil.rmtree(BATCH_DIR)
    os.makedirs(BATCH_DIR)

    con = sqlite3.connect(DB_PATH)
    rows = con.execute(
        "SELECT handle FROM papers ORDER BY exam_year DESC, handle DESC"
    ).fetchall()
    con.close()

    queued_count = 0
    uploaded_total = 0
    skipped_invalid = 0

    print(f"Checking {len(rows)} papers in database (newest first)...")

    for (handle,) in rows:
        if time.monotonic() - start_time >= MAX_RUN_SECONDS:
            print("⏱️ Reached safe 5-hour runtime limit. Flushing remaining batch...")
            break

        safe_filename = f"{handle.replace('/', '_')}.pdf"
        if safe_filename in existing_files:
            continue

        local_path = os.path.join(BATCH_DIR, safe_filename)
        print(f"Downloading {handle} from JEC...")

        try:
            pdf_url = resolve_pdf_url(handle)
            if not pdf_url:
                print(f"❌ Could not resolve URL for {handle}")
                continue

            pdf_bytes = download_pdf(pdf_url)

            # Verify it's actually a PDF and not an HTML error page from DSpace
            if not pdf_bytes or not pdf_bytes[:1024].lstrip().startswith(b"%PDF"):
                print(f"⚠️ Skipping {handle}: response is not a valid PDF ({len(pdf_bytes)} bytes)")
                skipped_invalid += 1
                continue

            with open(local_path, "wb") as f:
                f.write(pdf_bytes)

            queued_count += 1
            time.sleep(0.2)  # Be polite to JEC DSpace

        except Exception as e:
            print(f"⚠️ Failed to process {handle}: {e}")
            continue

        if queued_count >= BATCH_SIZE:
            if upload_batch(BATCH_DIR, queued_count, "Batch"):
                uploaded_total += queued_count
                for fname in os.listdir(BATCH_DIR):
                    existing_files.add(fname)
            shutil.rmtree(BATCH_DIR)
            os.makedirs(BATCH_DIR)
            queued_count = 0

    # 3. Upload remaining files
    if queued_count > 0:
        if upload_batch(BATCH_DIR, queued_count, "Final batch"):
            uploaded_total += queued_count

    if os.path.exists(BATCH_DIR):
        shutil.rmtree(BATCH_DIR)

    # 4. Upload updated ktu_index.db back to Hugging Face so next run is incremental
    try:
        print("📦 Syncing updated ktu_index.db to Hugging Face...")
        api.upload_file(
            path_or_fileobj=DB_PATH,
            path_in_repo="ktu_index.db",
            repo_id=DATASET_REPO_ID,
            repo_type="dataset",
            token=HF_TOKEN,
            commit_message=f"Update ktu_index.db ({uploaded_total} new PDFs synced)",
        )
        print("✅ ktu_index.db synced!")
    except Exception as e:
        print(f"⚠️ Failed to upload ktu_index.db: {e}")

    print("\n" + "=" * 40)
    print("🎉 Sync Session Complete!")
    print(f"✅ New PDFs Backed Up: {uploaded_total}")
    if skipped_invalid:
        print(f"⚠️ Skipped Non-PDF Responses: {skipped_invalid}")
    print("=" * 40)


if __name__ == "__main__":
    sync_to_huggingface()
