import concurrent.futures
import json
import os
import ssl
import time
import urllib.parse
import urllib.request

OUTPUT_FILE = "nav_data.json"
SSL_CTX = ssl._create_unverified_context()

S = chr(47)
AMFI_PATH = S + "spages" + S + "NAVAll.txt"
AMFI_A = "https:" + S + S + "amfiindia.com" + AMFI_PATH
AMFI_B = "https:" + S + S + "amfiindia.com" + AMFI_PATH
MFAPI_MASTER = "https:" + S + S + "api.mfapi.in" + S + "mf"
PROXY_A = "https:" + S + S + "api.allorigins.win" + S + "raw?url="
PROXY_B = "https:" + S + S + "corsproxy.io" + S + "?"


def get_text(url, timeout=45):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
            "Accept": "*/*"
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


def fetch_batch_from_mfapi(master):
    # पुराने बंद/Series/FMP हटाकर केवल सक्रिय (Active) स्कीम्स लें
    skip = ("discontinued", "series", "fmp", "fixed maturity", "bonus", "interval", "plan a", "plan b")
    active = []
    for row in master:
        c = str(row.get("schemeCode", "")).strip()
        n = row.get("schemeName", "").strip()
        if c and n and not any(w in n.lower() for w in skip):
            active.append((c, n))

    def one(pair):
        code, name = pair
        url = MFAPI_MASTER + S + code + S + "latest"
        try:
            obj = json.loads(get_text(url, timeout=10))
            d = obj.get("data", [])
            m = obj.get("meta", {})
            if d:
                v = float(d[0]["nav"])
                if v > 0:
                    return {
                        "c": code,
                        "n": name,
                        "v": f"{v:.4f}",
                        "d": d[0].get("date", ""),
                        "a": m.get("fund_house", "AMFI Verified")
                    }
        except Exception:
            return None
        return None

    out = []
    for i in range(0, len(active), 150):
        chunk = active[i:i + 150]
        with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
            for item in pool.map(one, chunk):
                if item:
                    out.append(item)
        time.sleep(0.35)
    return out


def main():
    schemes = []

    # 1. AMFI Direct या Proxy से पूरी फ़ाइल एक साथ लाने की कोशिश करें
    for src in [
        AMFI_A,
        AMFI_B,
        PROXY_A + urllib.parse.quote(AMFI_A, safe=""),
        PROXY_A + urllib.parse.quote(AMFI_B, safe=""),
        PROXY_B + urllib.parse.quote(AMFI_A, safe="")
    ]:
        try:
            print("Checking:", src)
            txt = get_text(src, timeout=45)
            if len(txt) > 100000 and ";" in txt:
                parsed = parse_amfi(txt)
                if len(parsed) > 5000:
                    schemes = parsed
                    print("AMFI Success:", len(schemes), "schemes")
                    break
        except Exception as e:
            print("Source skipped:", e)

    # 2. यदि AMFI ब्लॉक रहे, तो MFAPI से सक्रिय स्कीम्स का ताज़ा NAV लाएं
    if len(schemes) < 5000:
        try:
            print("Fetching via MFAPI...")
            master = json.loads(get_text(MFAPI_MASTER, timeout=45))
            schemes = fetch_batch_from_mfapi(master)
        except Exception as e:
            print("MFAPI skipped:", e)

    # 3. सुरक्षित सेव (यदि डेटा पर्याप्त हो तभी फ़ाइल अपडेट करें, वरना पुरानी फ़ाइल बचाएं)
    if len(schemes) >= 2000:
        with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
            json.dump(schemes, f, ensure_ascii=False, separators=(",", ":"))
        print("Saved", OUTPUT_FILE, "with", len(schemes), "schemes.")
    else:
        print("Keeping existing", OUTPUT_FILE, "unchanged.")


if __name__ == "__main__":
    main()
