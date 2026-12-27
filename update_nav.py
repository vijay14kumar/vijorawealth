import concurrent.futures
import json
import os
import ssl
import urllib.request

# सही पूरे यूआरएल
AMFI_URL_1 = "https://" + "amfiindia.com"
AMFI_URL_2 = "https://" + "amfiindia.com"
MFAPI_LIST = "https://" + "api.mfapi.in/mf"
MFAPI_ITEM = "https://" + "api.mfapi.in/mf/{code}/latest"

OUTPUT_FILE = "nav_data.json"
SSL_CTX = ssl._create_unverified_context()


def http_get(url, timeout=30):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
            "Accept": "*/*"
        }
    )
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def try_amfi():
    for url in [AMFI_URL_1, AMFI_URL_2]:
        try:
            print("Trying AMFI:", url)
            text = http_get(url, timeout=45)
            if len(text) > 100000 and ";" in text:
                schemes = []
                amc = "AMFI Verified"
                for line in text.splitlines():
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
                if len(schemes) > 5000:
                    print("AMFI Download Success:", len(schemes), "schemes")
                    return schemes
        except Exception as e:
            print("AMFI failed:", url, e)
    return []


def try_mfapi():
    print("Downloading master list from:", MFAPI_LIST)
    raw = http_get(MFAPI_LIST, timeout=45)
    master = json.loads(raw)
    print("Master list total:", len(master))

    # केवल सक्रिय (Active) स्कीम्स फ़िल्टर करें (बंद/Series/FMP हटाएं)
    active = []
    for item in master:
        code = str(item.get("schemeCode", "")).strip()
        name = item.get("schemeName", "").strip()
        low = name.lower()
        if not code or not name:
            continue
        if any(w in low for w in ["discontinued", "series", "fmp", "fixed maturity", "bonus", "interval"]):
            continue
        active.append((code, name))

    print("Fetching latest closing NAV for", len(active), "active schemes...")

    def fetch_one(pair):
        code, name = pair
        try:
            txt = http_get(MFAPI_ITEM.format(code=code), timeout=10)
            obj = json.loads(txt)
            data = obj.get("data", [])
            meta = obj.get("meta", {})
            if data:
                nav_val = float(data[0]["nav"])
                if nav_val > 0:
                    return {
                        "c": code,
                        "n": name,
                        "v": f"{nav_val:.4f}",
                        "d": data[0].get("date", ""),
                        "a": meta.get("fund_house", "AMFI Verified")
                    }
        except Exception:
            return None
        return None

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=60) as executor:
        for res in executor.map(fetch_one, active):
            if res:
                results.append(res)

    return results


def main():
    schemes = try_amfi()
    if len(schemes) < 5000:
        schemes = try_mfapi()

    print("Total valid closing NAV schemes:", len(schemes))
    if len(schemes) < 1000:
        raise RuntimeError(f"Failed: only {len(schemes)} schemes fetched.")

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(schemes, f, ensure_ascii=False, separators=(",", ":"))

    print("SUCCESS! Saved", OUTPUT_FILE, "Size:", os.path.getsize(OUTPUT_FILE), "bytes")


if __name__ == "__main__":
    main()
