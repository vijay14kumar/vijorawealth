import concurrent.futures
import json
import os
import ssl
import urllib.request

AMFI_ENDPOINTS = [
    "https://" + "amfiindia.com",
    "https://" + "amfiindia.com"
]
MFAPI_LIST_URL = "https://" + "api.mfapi.in/mf"
MFAPI_LATEST_TEMPLATE = "https://" + "api.mfapi.in/mf/{code}/latest"

OUTPUT_FILE = "nav_data.json"
SSL_CTX = ssl._create_unverified_context()


def fetch_url_text(url, timeout=45):
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/plain,application/json,*/*"
    }
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def try_amfi_direct():
    for url in AMFI_ENDPOINTS:
        try:
            print("Trying AMFI:", url)
            raw = fetch_url_text(url, timeout=45)
            if len(raw) > 50000 and ";" in raw:
                schemes = []
                current_amc = "AMFI Verified"
                for line in raw.splitlines():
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
                if len(schemes) >= 5000:
                    print("AMFI Success:", len(schemes), "active schemes parsed.")
                    return schemes
        except Exception as e:
            print("AMFI endpoint failed:", url, e)
    return []


def try_mfapi_fallback():
    print("Switching to MFAPI backup source:", MFAPI_LIST_URL)
    raw_list = fetch_url_text(MFAPI_LIST_URL, timeout=45)
    master = json.loads(raw_list)
    print("Fetched", len(master), "schemes from MFAPI master list.")

    existing_map = {}
    if os.path.exists(OUTPUT_FILE):
        try:
            with open(OUTPUT_FILE, "r", encoding="utf-8") as f:
                old_data = json.load(f)
                if isinstance(old_data, list):
                    for item in old_data:
                        c = str(item.get("c", ""))
                        if c and item.get("v"):
                            existing_map[c] = item
        except Exception:
            pass

    popular_codes = {
        "151812", "152521", "118989", "120503", "122639", "125497",
        "119551", "120716", "145552", "147622", "152712", "148918"
    }
    for item in master[-1500:]:
        popular_codes.add(str(item.get("schemeCode", "")))

    def fetch_single_latest(code):
        try:
            txt = fetch_url_text(MFAPI_LATEST_TEMPLATE.format(code=code), timeout=12)
            obj = json.loads(txt)
            data = obj.get("data", [])
            meta = obj.get("meta", {})
            if data:
                nav_val = float(data[0]["nav"])
                return code, {
                    "v": f"{nav_val:.4f}",
                    "d": data[0].get("date", ""),
                    "a": meta.get("fund_house", "AMFI Verified")
                }
        except Exception:
            return code, None
        return code, None

    fresh_navs = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=20) as executor:
        futures = [executor.submit(fetch_single_latest, c) for c in popular_codes if c]
        for fut in concurrent.futures.as_completed(futures):
            code, info = fut.result()
            if info:
                fresh_navs[code] = info

    schemes = []
    for item in master:
        code = str(item.get("schemeCode", ""))
        name = item.get("schemeName", "")
        if not code or not name:
            continue

        if code in fresh_navs:
            info = fresh_navs[code]
            schemes.append({
                "c": code,
                "n": name,
                "v": info["v"],
                "d": info["d"],
                "a": info["a"]
            })
        elif code in existing_map:
            schemes.append(existing_map[code])
        else:
            schemes.append({
                "c": code,
                "n": name,
                "v": "",
                "d": "",
                "a": "AMFI Verified"
            })

    return schemes


def main():
    schemes = try_amfi_direct()
    if not schemes:
        schemes = try_mfapi_fallback()

    if len(schemes) < 5000:
        raise RuntimeError(f"Insufficient schemes fetched: {len(schemes)}")

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(schemes, f, ensure_ascii=False, separators=(",", ":"))

    print("Successfully updated", OUTPUT_FILE, "with", len(schemes), "schemes.")


if __name__ == "__main__":
    main()
