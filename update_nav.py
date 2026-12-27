import json
import os
import ssl
import urllib.parse
import urllib.request

OUTPUT_FILE = "nav_data.json"
SSL_CTX = ssl._create_unverified_context()

S = chr(47)
P = S + "spages" + S + "NAVAll.txt"
U1 = "https:" + S + S + "amfiindia.com" + P
U2 = "https:" + S + S + "amfiindia.com" + P
PX1 = "https:" + S + S + "api.allorigins.win" + S + "raw?url="
PX2 = "https:" + S + S + "corsproxy.io" + S + "?"


def fetch_raw(url, timeout=60):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
            "Accept": "text/plain,*/*"
        }
    )
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def parse_amfi_txt(raw_text):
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
    sources = [
        U1,
        U2,
        PX1 + urllib.parse.quote(U1, safe=""),
        PX1 + urllib.parse.quote(U2, safe=""),
        PX2 + urllib.parse.quote(U1, safe=""),
        PX2 + urllib.parse.quote(U2, safe="")
    ]

    schemes = []
    for src in sources:
        try:
            print("Fetching:", src)
            raw = fetch_raw(src, timeout=60)
            if len(raw) > 100000 and ";" in raw:
                parsed = parse_amfi_txt(raw)
                if len(parsed) > 5000:
                    schemes = parsed
                    print("SUCCESS! Parsed", len(schemes), "active schemes with closing NAV.")
                    break
        except Exception as e:
            print("Attempt failed:", e)

    if len(schemes) < 5000:
        raise RuntimeError("Could not fetch AMFI NAVAll.txt. Keeping existing nav_data.json intact.")

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(schemes, f, ensure_ascii=False, separators=(",", ":"))

    print("Updated", OUTPUT_FILE, "successfully! Size:", os.path.getsize(OUTPUT_FILE), "bytes")


if __name__ == "__main__":
    main()
