#!/usr/bin/env python3
# Vijora Wealth - Daily Mutual Fund Closing NAV updater
# Output format remains: c = scheme code, n = scheme name,
# v = latest closing NAV, d = NAV date, a = fund house.

import concurrent.futures
import json
import os
import re
import shutil
import tempfile
import time
from datetime import datetime
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

AMFI_URL = "https://portal.amfiindia.com/spages/NAVAll.txt"
MFAPI_BASE = "https://api.mfapi.in"
INPUT_FILE = "nav_data.json"
OUTPUT_FILE = "nav_data.json"
BACKUP_FILE = "nav_data_backup.json"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/125.0.0.0 Safari/537.36"
)

# Set to True if you want every currently listed AMFI scheme appended
# to nav_data.json, in addition to updating the schemes already present.
ADD_NEW_AMFI_SCHEMES = True

# Keep this moderate to avoid overloading MFAPI during fallback.
MFAPI_WORKERS = 12
REQUEST_TIMEOUT = 45


def http_get(url, timeout=REQUEST_TIMEOUT):
    request = Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/plain,application/json,*/*",
            "Connection": "close",
        },
    )
    with urlopen(request, timeout=timeout) as response:
        return response.read().decode("utf-8-sig", errors="replace")


def clean_nav(value):
    try:
        number = float(str(value).replace(",", "").strip())
        if number > 0 and number < float("inf"):
            return f"{number:.4f}"
    except (TypeError, ValueError, OverflowError):
        pass
    return ""


def valid_date(value):
    value = str(value or "").strip()
    if not value:
        return ""
    # AMFI usually supplies dd-MMM-yyyy; MFAPI commonly uses dd-mm-yyyy.
    for fmt in ("%d-%b-%Y", "%d-%m-%Y", "%d/%m/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(value, fmt).strftime("%d-%b-%Y")
        except ValueError:
            continue
    return value


def parse_amfi(text):
    """Parse AMFI NAVAll.txt into {scheme_code: scheme_record}."""
    result = {}
    current_fund_house = "AMFI Verified"

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        parts = [part.strip() for part in line.split(";")]

        # NAV data rows: Scheme Code;ISIN1;ISIN2;Scheme Name;NAV;Date
        if len(parts) >= 6 and parts[0].isdigit():
            code = parts[0]
            name = parts[3]
            nav = clean_nav(parts[4])
            date = valid_date(parts[5])

            if name and nav and date:
                result[code] = {
                    "c": code,
                    "n": name,
                    "v": nav,
                    "d": date,
                    "a": current_fund_house,
                }
            continue

        # AMC / fund-house heading lines are not semicolon-delimited.
        if ";" not in line and not re.search(
            r"(open ended|close ended|interval fund|scheme code)",
            line,
            flags=re.IGNORECASE,
        ):
            current_fund_house = line

    return result


def fetch_amfi():
    print("1/4: Downloading NAV from official AMFI source...")
    try:
        raw = http_get(AMFI_URL)
        if len(raw) < 50000:
            raise RuntimeError(
                f"AMFI response looks incomplete ({len(raw)} bytes)."
            )
        schemes = parse_amfi(raw)
        if len(schemes) < 1000:
            raise RuntimeError(
                f"Only {len(schemes)} valid schemes parsed from AMFI."
            )
        print(f"   AMFI returned {len(schemes)} schemes.")
        return schemes
    except Exception as exc:
        print(f"   AMFI download/parse failed: {exc}")
        return {}


def load_existing():
    if not os.path.isfile(INPUT_FILE):
        raise FileNotFoundError(
            f"{INPUT_FILE} was not found in the repository root."
        )

    with open(INPUT_FILE, "r", encoding="utf-8") as file:
        data = json.load(file)

    if not isinstance(data, list):
        raise ValueError(
            f"{INPUT_FILE} must contain a JSON array (list of schemes)."
        )

    cleaned = []
    seen = set()

    for item in data:
        if not isinstance(item, dict):
            continue

        code = str(item.get("c", "")).strip()
        if not code or code in seen:
            continue

        seen.add(code)
        cleaned.append({
            "c": code,
            "n": str(item.get("n", "")).strip(),
            "v": clean_nav(item.get("v", "")),
            "d": valid_date(item.get("d", "")),
            "a": str(item.get("a", "AMFI Verified")).strip()
                 or "AMFI Verified",
        })

    return cleaned


def fetch_mfapi_scheme(item):
    """Fallback for one scheme when AMFI did not return its code."""
    code = str(item.get("c", "")).strip()
    if not code:
        return None

    url = f"{MFAPI_BASE}/mf/{code}/latest"
    try:
        payload = json.loads(http_get(url, timeout=25))
        data = payload.get("data") or []
        meta = payload.get("meta") or {}

        if not data:
            return None

        latest = data[0]
        nav = clean_nav(latest.get("nav", ""))
        date = valid_date(latest.get("date", ""))

        if not nav or not date:
            return None

        return code, {
            "v": nav,
            "d": date,
            "a": meta.get("fund_house") or item.get("a") or "AMFI Verified",
        }
    except (HTTPError, URLError, TimeoutError, ValueError, KeyError) as exc:
        print(f"   MFAPI failed for scheme {code}: {exc}")
        return None
    except Exception:
        return None


def fetch_mfapi_fallback(missing_items):
    if not missing_items:
        return {}

    print(
        "2/4: Trying MFAPI fallback for "
        f"{len(missing_items)} schemes missing from AMFI..."
    )
    found = {}

    with concurrent.futures.ThreadPoolExecutor(
        max_workers=MFAPI_WORKERS
    ) as executor:
        futures = [
            executor.submit(fetch_mfapi_scheme, item)
            for item in missing_items
        ]
        for future in concurrent.futures.as_completed(futures):
            result = future.result()
            if result:
                code, values = result
                found[code] = values

    print(f"   MFAPI fallback returned {len(found)} schemes.")
    return found


def backup_existing_file():
    if not os.path.isfile(OUTPUT_FILE):
        return

    # Keep a simple latest backup file, replacing it on each successful run.
    shutil.copy2(OUTPUT_FILE, BACKUP_FILE)
    print(f"   Backup saved as {BACKUP_FILE}.")


def save_json_safely(data):
    directory = os.path.dirname(os.path.abspath(OUTPUT_FILE))
    fd, temp_path = tempfile.mkstemp(
        prefix="nav_data_",
        suffix=".tmp",
        dir=directory,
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
    print("=" * 58)
    print("VIJORA WEALTH - MUTUAL FUND CLOSING NAV UPDATE")
    print("=" * 58)

    existing = load_existing()
    print(f"Existing schemes in nav_data.json: {len(existing)}")

    # AMFI is the primary source for latest published NAV values.
    amfi_data = fetch_amfi()

    if not amfi_data:
        # If AMFI is unavailable, try MFAPI for every existing scheme.
        print("3/4: AMFI unavailable; using MFAPI for existing schemes.")
        fallback = fetch_mfapi_fallback(existing)
        market_data = {}
        for code, values in fallback.items():
            market_data[code] = values
    else:
        market_data = amfi_data

        # Only query MFAPI for existing codes not found in AMFI.
        missing = [
            item for item in existing
            if item["c"] not in market_data
        ]
        fallback = fetch_mfapi_fallback(missing)
        for code, values in fallback.items():
            market_data[code] = values

    # Update existing entries, retaining the last known good NAV if
    # a source has no current record for that scheme.
    output = []
    existing_codes = set()
    updated = 0
    retained = 0
    unavailable = 0

    for item in existing:
        code = item["c"]
        existing_codes.add(code)
        latest = market_data.get(code)

        if latest and clean_nav(latest.get("v")) and latest.get("d"):
            item["v"] = clean_nav(latest["v"])
            item["d"] = valid_date(latest["d"])
            if latest.get("a"):
                item["a"] = latest["a"]
            updated += 1
        elif item.get("v") and item.get("d"):
            retained += 1
        else:
            unavailable += 1

        output.append(item)

    # Append all valid schemes in the current AMFI file that are not
    # already in the user's JSON. This makes new AMFI schemes searchable.
    added = 0
    if ADD_NEW_AMFI_SCHEMES and amfi_data:
        for code, scheme in amfi_data.items():
            if code in existing_codes:
                continue
            output.append({
                "c": code,
                "n": scheme["n"],
                "v": scheme["v"],
                "d": scheme["d"],
                "a": scheme["a"],
            })
            added += 1

    # Never overwrite the original file with an empty or obviously bad result.
    valid_count = sum(
        1 for item in output
        if clean_nav(item.get("v")) and item.get("d")
    )
    if not output or valid_count < min(500, len(existing)):
        raise RuntimeError(
            "Safety check failed: too few valid NAV records. "
            "Original nav_data.json has not been overwritten."
        )

    print("4/4: Saving updated nav_data.json...")
    backup_existing_file()
    save_json_safely(output)

    print("-" * 58)
    print("UPDATE COMPLETED")
    print(f"Existing schemes:       {len(existing)}")
    print(f"Existing schemes updated: {updated}")
    print(f"Old valid NAV retained: {retained}")
    print(f"NAV unavailable/blank:  {unavailable}")
    print(f"New AMFI schemes added: {added}")
    print(f"Total schemes saved:    {len(output)}")
    print(f"Records with NAV/date:  {valid_count}")
    print(f"Output file:            {OUTPUT_FILE}")
    print("=" * 58)


if __name__ == "__main__":
    main()
