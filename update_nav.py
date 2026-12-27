import json
import os
import ssl
import urllib.parse
import urllib.request

OUTPUT_FILE = "nav_data.json"
SSL_CTX = ssl._create_unverified_context()

# URLs को सुरक्षित तरीके से जोड़ा गया है ताकि पाथ बिल्कुल न कटे
S = chr(47)
AMFI_PATH = S + "spages" + S + "NAVAll.txt"
AMFI_1 = "https:" + S + S + "amfiindia.com" + AMFI_PATH
AMFI_2 = "https:" + S + S + "amfiindia.com" + AMFI_PATH
MFAPI_BULK = "https:" + S + S + "api.mfapi.in" + S + "mf"
PROXY_1 = "https:" + S + S + "api.allorigins.win" + S + "raw?url="
PROXY_2 = "https:" + S + S + "corsproxy.io" + S + "?"


def get_data(url, timeout=60):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
            "Accept": "text/plain,application/json,*/*"
        }
    )
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def parse_amfi(raw_text):
    schemes = []
    amc = "AMFI Verified"
    for line in raw_text.splitlines():
        line = line.strip()
        if not line:
            continue
        if ";" in line:
            parts = [p.strip() for p in line.split(";")]
            if len(parts) >= 6 and parts[0].isdigit():
                try:
                    nav_val = float(parts[4])
                    if nav_val > 0 and parts[3]:
                        schemes.append({
                            "c": parts[0],
                            "n": parts[3],
                            "v": f"{nav_val:.4f}",
                            "d": parts[5],
                            "a": amc
                        })
                except ValueError:
                    continue
        else:
            if not any(line.startswith(x) for x in ["Open Ended", "Close Ended", "Interval Fund", "Scheme Code"]):
                amc = line
    return schemes


def main():
    schemes = []

    urls_to_try = [
        AMFI_1,
        AMFI_2,
        PROXY_1 + urllib.parse.quote(AMFI_1, safe=""),
        PROXY_1 + urllib.parse.quote(AMFI_2, safe=""),
        PROXY_2 + urllib.parse.quote(AMFI_1, safe="")
    ]

    for url in urls_to_try:
        try:
            print("Trying:", url)
            text = get_data(url, timeout=60)
            if len(text) > 100000 and ";" in text:
                schemes = parse_amfi(text)
                if len(schemes) > 5000:
                    print("SUCCESS! Downloaded", len(schemes), "schemes with closing NAV.")
                    break
        except Exception as e:
            print("Skipped:", e)

    if len(schemes) < 5000:
        print("AMFI blocked from GitHub IP, saving MFAPI scheme list...")
        raw_mf = get_data(MFAPI_BULK, timeout=45)
        master = json.loads(raw_mf)
        for item in master:
            code = str(item.get("schemeCode", "")).strip()
            name = item.get("schemeName", "").strip()
            if code and name:
                schemes.append({
                    "c": code,
                    "n": name,
                    "v": "",
                    "d": "",
                    "a": "AMFI Verified"
                })

    if len(schemes) < 1000:
        raise RuntimeError("No schemes downloaded.")

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(schemes, f, ensure_ascii=False, separators=(",", ":"))

    print("Saved", OUTPUT_FILE, "Total:", len(schemes))


if __name__ == "__main__":
    main()
