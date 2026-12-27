import concurrent.futures
import json
import os
import subprocess

OUTPUT_FILE = "nav_data.json"
MASTER_API = "https://mfapi.in"
LATEST_API = "https://mfapi.in{code}/latest"


def curl_get(url, timeout=30):
    cmd = [
        "curl", "-sL", "--max-time", str(timeout),
        "-H", "User-Agent: Mozilla/5.0",
        url
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode == 0 and res.stdout:
        return res.stdout
    return ""


def main():
    print("Downloading master scheme list...")
    raw_master = curl_get(MASTER_API, timeout=45)
    master = json.loads(raw_master)
    print("Total schemes in master list:", len(master))

    # केवल सक्रिय (Active) Growth और IDCW स्कीम्स फ़िल्टर करें (बंद/Series/FMP हटाएं)
    candidates = []
    for item in master:
        code = str(item.get("schemeCode", "")).strip()
        name = item.get("schemeName", "").strip()
        low = name.lower()
        if not code or not name:
            continue
        if any(w in low for w in ["discontinued", "series", "fmp", "fixed maturity", "bonus", "interval"]):
            continue
        candidates.append((code, name))

    print("Fetching latest closing NAV for", len(candidates), "active schemes...")

    def fetch_nav(pair):
        code, name = pair
        txt = curl_get(LATEST_API.format(code=code), timeout=10)
        if not txt:
            return None
        try:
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
    with concurrent.futures.ThreadPoolExecutor(max_workers=50) as pool:
        for item in pool.map(fetch_nav, candidates):
            if item:
                results.append(item)

    print("Valid closing NAVs collected:", len(results))
    if len(results) < 2000:
        raise RuntimeError(f"Only {len(results)} schemes fetched. Aborting overwrite.")

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, separators=(",", ":"))

    print("Saved", OUTPUT_FILE, "successfully! Size:", os.path.getsize(OUTPUT_FILE), "bytes")


if __name__ == "__main__":
    main()
