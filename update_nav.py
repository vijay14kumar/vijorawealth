import json
import os
import ssl
import urllib.parse
import urllib.request

AMFI_DIRECT_URLS = [
    "https://" + "amfiindia.com" + "/spages/NAVAll.txt",
    "https://" + "amfiindia.com" + "/spages/NAVAll.txt"
]

OUTPUT_FILE = "nav_data.json"
SSL_CTX = ssl._create_unverified_context()


def download_text(url, timeout=60):
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36",
        "Accept": "text/plain,*/*",
        "Connection": "keep-alive"
    }
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def get_amfi_nav_file():
    # 1. Direct AMFI endpoints
    for url in AMFI_DIRECT_URLS:
        try:
            print("Fetching AMFI direct:", url)
            text = download_text(url, timeout=60)
            if len(text) > 100000 and ";" in text:
                print("Success from direct AMFI:", len(text), "bytes")
                return text
        except Exception as e:
            print("Direct failed:", url, e)

    # 2. Proxy fallback if GitHub US IP is blocked by AMFI firewall
    for base_url in AMFI_DIRECT_URLS:
        proxy_url = "https://" + "api.allorigins.win/raw?url=" + urllib.parse.quote(base_url, safe="")
        try:
            print("Fetching AMFI via proxy:", proxy_url)
            text = download_text(proxy_url, timeout=75)
            if len(text) > 100000 and ";" in text:
                print("Success from proxy:", len(text), "bytes")
                return text
        except Exception as e:
            print("Proxy failed:", e)

    return ""


def parse_all_closing_navs(raw_text):
    schemes = []
    current_amc = "AMFI Verified"

    for line in raw_text.splitlines():
        line = line.strip()
        if not line:
            continue

        # AMFI format: Scheme Code;ISIN Div Payout;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date
        if ";" in line:
            parts = [p.strip() for p in line.split(";")]
            if len(parts) >= 6 and parts[0].isdigit():
                code = parts[0]
                name = parts[3]
                nav_str = parts[4]
                nav_date = parts[5]

                try:
                    nav_val = float(nav_str)
                    if nav_val <= 0 or not name:
                        continue
                    schemes.append({
                        "c": code,
                        "n": name,
                        "v": f"{nav_val:.4f}",
                        "d": nav_date,
                        "a": current_amc
                    })
                except ValueError:
                    # Skip closed/merged schemes with N.A.
                    continue
        else:
            if (
                not line.startswith("Open Ended")
                and not line.startswith("Close Ended")
                and not line.startswith("Interval Fund")
                and "Scheme Code" not in line
            ):
                current_amc = line

    return schemes


def main():
    raw_text = get_amfi_nav_file()
    if not raw_text:
        raise RuntimeError("Failed to download AMFI NAVAll.txt from both direct and proxy endpoints.")

    schemes = parse_all_closing_navs(raw_text)
    print("Total schemes with valid closing NAV:", len(schemes))

    if len(schemes) < 8000:
        raise RuntimeError(f"Parsed scheme count too low ({len(schemes)}). Aborting save.")

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(schemes, f, ensure_ascii=False, separators=(",", ":"))

    print("Saved", OUTPUT_FILE, "size:", os.path.getsize(OUTPUT_FILE), "bytes")


if __name__ == "__main__":
    main()
