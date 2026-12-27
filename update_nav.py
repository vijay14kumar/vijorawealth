import json
import os
import urllib.request

AMFI_URLS = [
    "https://amfiindia.com",
    "https://amfiindia.com"
]

OUTPUT_FILE = "nav_data.json"


def fetch_amfi_text():
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36",
        "Accept": "text/plain,*/*"
    }
    for url in AMFI_URLS:
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=60) as resp:
                raw = resp.read().decode("utf-8", errors="ignore")
                if len(raw) > 50000 and ";" in raw:
                    print(f"Downloaded {len(raw)} bytes from {url}")
                    return raw
        except Exception as e:
            print(f"Failed {url}: {e}")
    return ""


def parse_nav_data(raw_text):
    schemes = []
    current_amc = "AMFI Verified"

    for line in raw_text.splitlines():
        line = line.strip()
        if not line:
            continue

        # AMFI Format: Scheme Code;ISIN Div Payout/Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date
        if ";" in line:
            parts = [p.strip() for p in line.split(";")]
            if len(parts) >= 6 and parts[0].isdigit():
                code = parts[0]
                name = parts[3]
                nav_str = parts[4]
                nav_date = parts[5]

                try:
                    nav_val = float(nav_str)
                    if nav_val <= 0:
                        continue
                    nav_clean = f"{nav_val:.4f}"
                except ValueError:
                    # Skip closed/N.A. schemes with no active NAV
                    continue

                if name:
                    schemes.append({
                        "c": code,
                        "n": name,
                        "v": nav_clean,
                        "d": nav_date,
                        "a": current_amc
                    })
        else:
            # Non-semicolon lines are AMC names or Category headers
            if (
                not line.startswith("Open Ended")
                and not line.startswith("Close Ended")
                and not line.startswith("Interval Fund")
                and "Scheme Code" not in line
            ):
                current_amc = line

    return schemes


def main():
    raw = fetch_amfi_text()
    if not raw:
        print("ERROR: Could not download AMFI NAVAll.txt. Keeping existing file.")
        return

    schemes = parse_nav_data(raw)
    print(f"Parsed {len(schemes)} active schemes with valid NAVs.")

    if len(schemes) < 5000:
        print("ERROR: Too few valid schemes parsed. Aborting overwrite.")
        return

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(schemes, f, ensure_ascii=False, separators=(",", ":"))

    print(f"Successfully saved {OUTPUT_FILE} ({os.path.getsize(OUTPUT_FILE)} bytes).")


if __name__ == "__main__":
    main()
