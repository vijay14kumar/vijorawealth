import json
import time
from urllib.request import Request, urlopen

AMFI_URLS = [
    "https://" + "amfi-proxy.epubds." + "workers.dev",
    "https://www." + "amfiindia.com" + "/spages/NAVAll.txt",
    "https://portal." + "amfiindia.com" + "/spages/NAVAll.txt"
]

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "text/plain,*/*;q=0.9"
}

def fetch_master_nav():
    for url in AMFI_URLS:
        try:
            print(f"Fetching AMFI latest NAV from: {url}")
            sep = "&" if "?" in url else "?"
            req = Request(f"{url}{sep}_t={int(time.time())}", headers=HEADERS)
            with urlopen(req, timeout=30) as resp:
                if resp.status == 200:
                    text = resp.read().decode("utf-8", errors="ignore")
                    if "Scheme Code;" in text and len(text) > 50000:
                        print(f"Success from: {url}")
                        return text
        except Exception as e:
            print(f"Failed {url}: {e}")
    raise RuntimeError("AMFI/Proxy se latest NAV data nahi mil paya.")

def main():
    raw_text = fetch_master_nav()
    schemes = []
    seen_codes = set()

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
        schemes.append({"c": code, "n": full_name, "v": nav_val, "d": date_str})

    if len(schemes) < 1000:
        raise RuntimeError(f"Sirf {len(schemes)} Active Regular schemes mili, file save nahi ki gayi.")

    with open("nav_data.json", "w", encoding="utf-8") as f:
        json.dump(schemes, f, separators=(",", ":"), ensure_ascii=False)

    print(f"DONE in seconds! Updated {len(schemes)} Regular schemes in nav_data.json")

if __name__ == "__main__":
    main()
