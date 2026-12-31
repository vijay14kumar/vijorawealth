import os
import json
import time
from datetime import datetime
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor, as_completed

AMFI_URLS = [
    "https://" + "amfi-proxy.epubds." + "workers.dev",
    "https://www." + "amfiindia.com" + "/spages/NAVAll.txt",
    "https://portal." + "amfiindia.com" + "/spages/NAVAll.txt"
]

MFAPI_BASE = "https://api." + "mfapi.in" + "/mf/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "text/plain,*/*;q=0.9"
}
HISTORY_DIR = "history"
TEN_YEARS_AGO = datetime(datetime.now().year - 10, 1, 1)

def http_get_text(url, timeout=30):
    req = Request(url, headers=HEADERS)
    with urlopen(req, timeout=timeout) as resp:
        if resp.status == 200:
            return resp.read().decode("utf-8", errors="ignore")
    return ""

def parse_any_date(d_str):
    for fmt in ("%d-%b-%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(d_str.strip(), fmt)
        except Exception:
            continue
    return None

def normalize_date_str(d_str):
    dt = parse_any_date(d_str)
    return dt.strftime("%d-%m-%Y") if dt else d_str.strip()

def fetch_master_nav():
    for url in AMFI_URLS:
        try:
            print(f"Fetching AMFI master from: {url}")
            sep = "&" if "?" in url else "?"
            text = http_get_text(f"{url}{sep}_t={int(time.time())}", timeout=30)
            if "Scheme Code;" in text and len(text) > 50000:
                print(f"Success from: {url}")
                return text
        except Exception as e:
            print(f"Failed {url}: {e}")
    raise RuntimeError("AMFI/Proxy se master NAV data nahi mil paya.")

def download_10y_history(item):
    code, amfi_date_str, nav_val = item
    norm_amfi_date = normalize_date_str(amfi_date_str)
    hist_path = os.path.join(HISTORY_DIR, f"{code}.json")

    for attempt in range(4):
        try:
            txt = http_get_text(f"{MFAPI_BASE}{code}", timeout=20)
            if txt:
                raw = json.loads(txt).get("data", [])
                series = []
                for row in reversed(raw):
                    try:
                        dt = parse_any_date(row["date"])
                        if not dt or dt < TEN_YEARS_AGO:
                            continue
                        v = round(float(row["nav"]), 4)
                        if v > 0:
                            series.append([dt.strftime("%d-%m-%Y"), v])
                    except Exception:
                        continue

                if len(series) > 1:
                    if series[-1][0] == norm_amfi_date:
                        series[-1][1] = nav_val
                    elif not any(r[0] == norm_amfi_date for r in series):
                        series.append([norm_amfi_date, nav_val])
                    with open(hist_path, "w", encoding="utf-8") as f:
                        json.dump(series, f, separators=(",", ":"))
                    return True
        except Exception:
            pass
        time.sleep(0.8 * (attempt + 1))

    if not os.path.exists(hist_path):
        with open(hist_path, "w", encoding="utf-8") as f:
            json.dump([[norm_amfi_date, nav_val]], f, separators=(",", ":"))
    return False

def main():
    raw_text = fetch_master_nav()
    os.makedirs(HISTORY_DIR, exist_ok=True)

    schemes = []
    seen_codes = set()
    repair_or_new_tasks = []
    appended_count = 0

    for line in raw_text.splitlines():
        parts = [p.strip() for p in line.split(";")]
        if not parts or not parts[0].isdigit():
            continue

        code = parts[0]
        if code in seen_codes:
            continue

        if len(parts) >= 8:
            base_name = parts[3]
            plan = parts[4]
            option = parts[5]
            nav_str = parts[6]
            date_str = parts[7]

            if plan.lower() != "regular plan" or "direct plan" in base_name.lower():
                continue
            full_name = f"{base_name} - {plan}" + (f" - {option}" if option else "")
        elif len(parts) >= 6:
            full_name = parts[3]
            nav_str = parts[4]
            date_str = parts[5]
            if "direct plan" in full_name.lower() or "regular" not in full_name.lower():
                continue
        else:
            continue

        if not any(yr in date_str for yr in ("2025", "2026", "2027")):
            continue

        try:
            nav_val = round(float(nav_str), 4)
            if nav_val <= 0:
                continue
        except ValueError:
            continue

        seen_codes.add(code)
        norm_date = normalize_date_str(date_str)
        schemes.append({"c": code, "n": full_name, "v": nav_val, "d": date_str})
        hist_path = os.path.join(HISTORY_DIR, f"{code}.json")

        if os.path.exists(hist_path):
            try:
                with open(hist_path, "r", encoding="utf-8") as hf:
                    hist_list = json.load(hf)
            except Exception:
                hist_list = []

            if len(hist_list) < 30:
                repair_or_new_tasks.append((code, date_str, nav_val))
            else:
                for item in hist_list[-5:]:
                    item[0] = normalize_date_str(item[0])

                if hist_list[-1][0] == norm_date:
                    hist_list[-1][1] = nav_val
                elif not any(r[0] == norm_date for r in hist_list):
                    hist_list.append([norm_date, nav_val])

                with open(hist_path, "w", encoding="utf-8") as hf:
                    json.dump(hist_list, hf, separators=(",", ":"))
                appended_count += 1
        else:
            repair_or_new_tasks.append((code, date_str, nav_val))

    if len(schemes) < 1000:
        raise RuntimeError(f"Sirf {len(schemes)} Active Regular schemes mili, file save nahi ki gayi.")

    repaired_count = 0
    if repair_or_new_tasks:
        print(f"Downloading 10-year history for {len(repair_or_new_tasks)} Regular schemes...")
        with ThreadPoolExecutor(max_workers=5) as pool:
            futures = [pool.submit(download_10y_history, t) for t in repair_or_new_tasks]
            for fut in as_completed(futures):
                if fut.result():
                    repaired_count += 1
                    if repaired_count % 250 == 0:
                        print(f"Downloaded {repaired_count}/{len(repair_or_new_tasks)} schemes...")

    with open("nav_data.json", "w", encoding="utf-8") as f:
        json.dump(schemes, f, separators=(",", ":"), ensure_ascii=False)

    print(f"DONE! Regular Schemes: {len(schemes)} | Appended: {appended_count} | 10Y Downloaded: {repaired_count}")

if __name__ == "__main__":
    main()
