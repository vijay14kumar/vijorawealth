import json
import os
import ssl
import urllib.parse
import urllib.request

OUTPUT_FILE = "nav_data.json"
SSL_CTX = ssl._create_unverified_context()

S = chr(47)
D = chr(46)
AMFI_PATH = S + "spages" + S + "NAVAll" + D + "txt"
DOMAIN_MAIN = "amfiindia" + D + "com"

URL_WWW = "https:" + S + S + "www" + D + DOMAIN_MAIN + AMFI_PATH
URL_PORTAL = "https:" + S + S + "portal" + D + DOMAIN_MAIN + AMFI_PATH

PROXY_1 = "https:" + S + S + "api" + D + "allorigins" + D + "win" + S + "raw?url="
PROXY_2 = "https:" + S + S + "corsproxy" + D + "io" + S + "?"


def get_text(url, timeout=35):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
            "Accept": "text/plain,*/*"
        }
    )
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def parse_amfi(raw):
    schemes = []
    amc = "AMFI Verified"
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            continue
        if ";" in line:
            parts = [p.strip() for p in line.split(";")]
            if len(parts) >= 6 and parts[0].isdigit():
                try:
                    val = float(parts[4])
                    if val > 0 and parts[3]:
                        schemes.append({
                            "c": parts[0],
                            "n": parts[3],
                            "v": f"{val:.4f}",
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

    sources = [
        URL_PORTAL,
        URL_WWW,
        PROXY_1 + urllib.parse.quote(URL_PORTAL, safe=""),
        PROXY_1 + urllib.parse.quote(URL_WWW, safe=""),
        PROXY_2 + urllib.parse.quote(URL_PORTAL, safe=""),
        PROXY_2 + urllib.parse.quote(URL_WWW, safe="")
    ]

    for src in sources:
        try:
            print("Fetching:", src)
            txt = get_text(src, timeout=35)
            if len(txt) > 100000 and ";" in txt:
                parsed = parse_amfi(txt)
                if len(parsed) > 5000:
                    schemes = parsed
                    print("SUCCESS! Parsed", len(schemes), "active schemes with real closing NAV.")
                    break
        except Exception as e:
            print("Skipped:", e)

    # अब केवल तभी सेव होगा जब असली NAV डेटा (5000+ स्कीम्स) मिले
    if len(schemes) >= 5000:
        with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
            json.dump(schemes, f, ensure_ascii=False, separators=(",", ":"))
        print("Saved", OUTPUT_FILE, "with", len(schemes), "schemes. Size:", os.path.getsize(OUTPUT_FILE), "bytes")
    else:
        print("AMFI did not respond this run. Existing", OUTPUT_FILE, "kept safely unchanged.")


if __name__ == "__main__":
    main()
