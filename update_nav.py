#!/usr/bin/env python3
# Vijora Wealth - FAST daily Mutual Fund NAV updater
# Updates nav_data.json using bulk downloads (not thousands of individual API calls).

import json
import os
import re
import shutil
import tempfile
from datetime import datetime
from urllib.request import Request, urlopen

AMFI_URL = "https://portal.amfiindia.com/spages/NAVAll.txt"
MFAPI_BULK_URL = "https://api.mfapi.in/mf/latest"

INPUT_FILE = "nav_data.json"
OUTPUT_FILE = "nav_data.json"
BACKUP_FILE = "nav_data_backup.json"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/125.0.0.0 Safari/537.36"
)

# True = append newly listed AMFI schemes to nav_data.json.
ADD_NEW_AMFI_SCHEMES = True

TIMEOUT_SECONDS = 60


def download_text(url):
    request = Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json,text/plain,*/*",
        },
    )
    with urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        return response.read().decode("utf-8-sig", errors="replace")


def clean_nav(value):
    try:
        number = float(str(value).replace(",", "").strip())
        if number > 0 and number != float("inf"):
            return f"{number:.4f}"
    except (TypeError, ValueError, OverflowError):
        pass
    return ""


def clean_date(value):
    value = str(value or "").strip()
    if not value:
        return ""
    for fmt in ("%d-%b-%Y", "%d-%m-%Y", "%d/%m/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(value, fmt).strftime("%d-%b-%Y")
        except ValueError:
            continue
    return value


def parse_amfi(raw_text):
    records = {}
    fund_house = "AMFI Verified"

    for raw_line in raw_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        parts = [part.strip() for part in line.split(";")]

        # AMFI format: code;ISIN1;ISIN2;scheme name;NAV;NAV date
        if len(parts) >= 6 and parts[0].isdigit():
            code = parts[0]
            name = parts[3]
            nav = clean_nav(parts[4])
            date = clean_date(parts[5])

            if name and nav and date:
                records[code] = {
                    "c": code,
                    "n": name,
                    "v": nav,
                    "d": date,
                    "a": fund_house,
                }
        elif ";" not in line and not re.search(
            r"open ended|close ended|interval fund|scheme code",
            line,
            flags=re.IGNORECASE,
        ):
            fund_house = line

    return records


def fetch_amfi():
    print("[1/3] Downloading AMFI NAV file...")
    try:
        raw = download_text(AMFI_URL)
        if len(raw) < 50000:
            raise RuntimeError(f"AMFI response too small: {len(raw)} bytes")
        records = parse_amfi(raw)
        if len(records) < 1000:
            raise RuntimeError(
                f"AMFI parsed only {len(records)} valid records"
            )
        print(f"      AMFI records: {len(records)}")
        return records
    except Exception as exc:
        print(f"      AMFI unavailable: {exc}")
        return {}


def fetch_mfapi_bulk():
    """One bulk request for all schemes; avoids one request per scheme."""
    print("[2/3] Downloading MFAPI bulk latest NAV (single request)...")
    try:
        raw = download_text(MFAPI_BULK_URL)
        payload = json.loads(raw)

        # Current documented response is a JSON list.
        if isinstance(payload, dict):
            payload = payload.get("data", [])

        if not isinstance(payload, list):
            raise ValueError("Unexpected MFAPI bulk response format")

        records = {}
        for item in payload:
            if not isinstance(item, dict):
                continue

            code = str(item.get("schemeCode", "")).strip()
            nav = clean_nav(item.get("nav", ""))
            date = clean_date(item.get("date", ""))
            name = str(item.get("schemeName", "")).strip()
            fund_house = str(item.get("fundHouse", "")).strip()

            if code and nav and date:
                records[code] = {
                    "c": code,
                    "n": name,
                    "v": nav,
                    "d": date,
                    "a": fund_house or "AMFI Verified",
                }

        print(f"      MFAPI bulk records: {len(records)}")
        return records

    except Exception as exc:
        print(f"      MFAPI bulk unavailable: {exc}")
        return {}


def load_existing():
    if not os.path.isfile(INPUT_FILE):
        raise FileNotFoundError(f"{INPUT_FILE} not found.")

    with open(INPUT_FILE, "r", encoding="utf-8") as file:
        data = json.load(file)

    if not isinstance(data, list):
        raise ValueError("nav_data.json must contain a JSON array.")

    cleaned = []
    seen = set()

    for row in data:
        if not isinstance(row, dict):
            continue

        code = str(row.get("c", "")).strip()
        if not code or code in seen:
            continue

        seen.add(code)
        cleaned.append({
            "c": code,
            "n": str(row.get("n", "")).strip(),
            "v": clean_nav(row.get("v", "")),
            "d": clean_date(row.get("d", "")),
            "a": str(row.get("a", "AMFI Verified")).strip()
                 or "AMFI Verified",
        })

    return cleaned


def save_safely(data):
    folder = os.path.dirname(os.path.abspath(OUTPUT_FILE))
    fd, temp_path = tempfile.mkstemp(
        prefix="nav_data_",
        suffix=".tmp",
        dir=folder,
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as file:
            json.dump(
                data,
                file,
                ensure_ascii=False,
                separators=(",", ":"),
            )
            file.write("\n")
        os.replace(temp_path, OUTPUT_FILE)
    except Exception:
        try:
            os.remove(temp_path)
        except OSError:
            pass
        raise


def main():
    started = datetime.now()
    print("=" * 55)
    print("VIJORA WEALTH - FAST NAV UPDATE")
    print("=" * 55)

    existing = load_existing()
    print(f"Existing schemes: {len(existing)}")

    # Primary source: official AMFI.
    amfi = fetch_amfi()

    # Secondary source: one bulk MFAPI request only when needed.
    need_mfapi = not amfi
    if amfi:
        missing_codes = {
            row["c"] for row in existing if row["c"] not in amfi
        }
        need_mfapi = bool(missing_codes)
        print(f"      Existing codes not found in AMFI: {len(missing_codes)}")

    mfapi = fetch_mfapi_bulk() if need_mfapi else {}

    # Prefer AMFI values. Use MFAPI only for codes absent from AMFI.
    latest_by_code = dict(amfi)
    for code, row in mfapi.items():
        if code not in latest_by_code:
            latest_by_code[code] = row

    output = []
    old_codes = set()
    updated = 0
    retained = 0
    blank = 0

    for row in existing:
        code = row["c"]
        old_codes.add(code)
        latest = latest_by_code.get(code)

        if latest and clean_nav(latest.get("v")) and latest.get("d"):
            row["v"] = clean_nav(latest["v"])
            row["d"] = clean_date(latest["d"])
            if latest.get("a"):
                row["a"] = latest["a"]
            if latest.get("n"):
                row["n"] = latest["n"]
            updated += 1
        elif row["v"] and row["d"]:
            # Keep last known valid NAV if neither source has a record.
            retained += 1
        else:
            blank += 1

        output.append(row)

    # Add new AMFI schemes, not all historical/discontinued MFAPI schemes.
    added = 0
    if ADD_NEW_AMFI_SCHEMES:
        for code, row in amfi.items():
            if code in old_codes:
                continue
            output.append(row)
            added += 1

    valid_count = sum(
        1 for row in output
        if clean_nav(row.get("v")) and row.get("d")
    )

    # Safety check: never replace a working file with an empty/failed update.
    if not output:
        raise RuntimeError("No scheme data. Original JSON left unchanged.")
    if valid_count == 0:
        raise RuntimeError(
            "No valid NAV records received. Original JSON left unchanged."
        )

    print("[3/3] Saving updated JSON...")
    if os.path.isfile(OUTPUT_FILE):
        shutil.copy2(OUTPUT_FILE, BACKUP_FILE)
        print(f"      Backup: {BACKUP_FILE}")

    save_safely(output)

    elapsed = (datetime.now() - started).total_seconds()
    print("-" * 55)
    print("UPDATE FINISHED")
    print(f"Existing schemes updated : {updated}")
    print(f"Previous NAV retained    : {retained}")
    print(f"Schemes still blank      : {blank}")
    print(f"New AMFI schemes added   : {added}")
    print(f"Total schemes saved      : {len(output)}")
    print(f"Valid NAV records        : {valid_count}")
    print(f"Time taken               : {elapsed:.1f} seconds")
    print("=" * 55)


if __name__ == "__main__":
    main()
