import concurrent.futures
import json
import os
import ssl
import urllib.parse
import urllib.request

AMFI_URLS = [
    "https://amfiindia.com",
    "https://amfiindia.com"
]
MFAPI_MASTER = "https://mfapi.in"
MFAPI_LATEST = "https://mfapi.in{code}/latest"

OUTPUT_FILE = "nav_data.json"
SSL_CTX = ssl._create_unverified_context()


def download_text(url, timeout=45):
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36",
        "Accept": "text/plain,application/json,*/*",
        "Connection": "keep-alive"
    }
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def fetch_from_amfi():
    # 1. Direct AMFI servers
    for url in AMFI_URLS:
        try:
            print("Trying direct AMFI:", url)
            text = download_text(url, timeout=45)
            if len(text) > 100000 and ";" in text:
                return parse_amfi_text(text)
        except Exception as e:
            print("Direct AMFI failed:", url, e)

    # 2. Proxy servers (bypasses GitHub US IP block)
    for base in AMFI_URLS:
        for proxy_prefix in [
            "https://allorigins.win",
            "https://corsproxy.io?"
        ]:
            proxy_url = proxy_prefix + urllib.parse.quote(base, safe="")
            try:
                print("Trying proxy:", proxy_url)
                text = download_text(proxy_url, timeout=60)
                if len(text) > 100000 and ";" in text:
                    return parse_amfi_text(text)
            except Exception as e:
                print("Proxy failed:", e)

    return []


def parse_amfi_text(raw_text):
    schemes = []
    current_amc = "AMFI Verified"

    for line in raw_text.splitlines():
        line = line.strip()
        if not line:
            continue
        if ";" in line:
            parts = [p.strip() for p in line.split(";")]
            if len(parts) >= 6 and parts[0].isdigit():
                code = parts[0]
                name = parts[3]
                nav_str = parts[4]
                nav_date = parts[5]
                try:
                    nav_val = float(nav_str)
                    if nav_val > 0 and name:
                        schemes.append({
                            "c": code,
                            "n": name,
                            "v": f"{nav_val:.4f}",
                            "d": nav_date,
                            "a": current_amc
                        })
                except ValueError:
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


def fetch_from_mfapi_parallel():
    print("Fetching via MFAPI parallel fallback...")
    raw_master = download_text(MFAPI_MASTER, timeout=45)
    master = json.loads(raw_master)
    print("Master schemes count:", len(master))

    # केवल Regular/Direct Growth और IDCW सक्रिय स्कीम्स चुनें (पुराने बंद/Bonus/Discontinued हटाएं)
    active_candidates = []
    for item in master:
        code = str(item.get("schemeCode", ""))
        name = item.get("schemeName", "")
        lower = name.lower()
        if not code or not name:
            continue
        if "discontinued" in lower or "series" in lower or "fmp" in lower or "fixed maturity" in lower:
            continue
        active_candidates.append((code, name))

    print("Checking latest NAV for", len(active_candidates), "candidate schemes...")

    def get_latest(pair):
        code, name = pair
        try:
            txt = download_text(MFAPI_LATEST.format(code=code), timeout=10)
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
    with concurrent.futures.ThreadPoolExecutor(max_workers=40) as pool:
        for res in pool.map(get_latest, active_candidates):
            if res:
                results.append(res)

    return results


def main():
    schemes = fetch_from_amfi()
    if len(schemes) < 5000:
        schemes = fetch_from_mfapi_parallel()

    print("Total schemes with valid closing NAV saved:", len(schemes))
    if len(schemes) < 1000:
        raise RuntimeError(f"Too few schemes fetched ({len(schemes)}).")

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(schemes, f, ensure_ascii=False, separators=(",", ":"))

    print("Successfully wrote", OUTPUT_FILE, "size:", os.path.getsize(OUTPUT_FILE), "bytes")


if __name__ == "__main__":
    main()
