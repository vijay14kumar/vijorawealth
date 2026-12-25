import urllib.request
import subprocess
import json
import os

def fetch_via_curl(url):
    try:
        cmd = [
            "curl", "-s", "-L", "--max-time", "30",
            "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            "-H", "Accept: text/plain,text/html,application/json,*/*",
            "-H", "Referer: https://amfiindia.com",
            url
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=35)
        return result.stdout
    except Exception as e:
        print(f"Curl failed for {url}: {e}")
        return ""

schemes = []

# 1. Try AMFI Official NAVAll.txt via curl
amfi_urls = [
    "https://amfiindia.com",
    "https://amfiindia.com"
]

for url in amfi_urls:
    raw_text = fetch_via_curl(url)
    if len(raw_text) > 100000 and ";" in raw_text:
        print(f"Fetched AMFI data from {url}")
        current_amc = "AMFI Verified"
        current_category = "Mutual Fund"
        for line in raw_text.splitlines():
            line = line.strip()
            if not line:
                continue
            if ";" not in line:
                if "(" in line and ")" in line:
                    current_category = line
                else:
                    current_amc = line
                continue
            parts = line.split(";")
            if len(parts) >= 6 and parts[0].strip().isdigit():
                code = parts[0].strip()
                name = parts[3].strip()
                nav = parts[4].strip()
                date = parts[5].strip()
                if nav.lower() != "n.a." and nav != "":
                    schemes.append({
                        "c": code,
                        "n": name,
                        "v": nav,
                        "d": date,
                        "amc": current_amc,
                        "cat": current_category
                    })
        if len(schemes) > 5000:
            break

# 2. Backup: Try MFAPI scheme list if AMFI blocks US IP
if len(schemes) < 5000:
    print("AMFI blocked or empty, trying MFAPI list...")
    for mf_url in ["https://mfapi.in", "https://mfapi.in"]:
        raw_json = fetch_via_curl(mf_url)
        if raw_json.startswith("["):
            try:
                data = json.loads(raw_json)
                if len(data) > 5000:
                    # Purana NAV data load karein taaki existing NAV values lost na hon
                    old_navs = {}
                    if os.path.exists("nav_data.json"):
                        with open("nav_data.json", "r", encoding="utf-8") as f:
                            for old_item in json.load(f):
                                if old_item.get("v"):
                                    old_navs[str(old_item["c"])] = old_item
                    for item in data:
                        code = str(item.get("schemeCode", ""))
                        name = item.get("schemeName", "")
                        if code and name:
                            prev = old_navs.get(code, {})
                            schemes.append({
                                "c": code,
                                "n": name,
                                "v": prev.get("v", ""),
                                "d": prev.get("d", ""),
                                "amc": prev.get("amc", "AMFI Verified"),
                                "cat": prev.get("cat", "Mutual Fund")
                            })
                    print(f"Fetched {len(schemes)} schemes from MFAPI")
                    break
            except Exception as e:
                print(f"MFAPI parse error: {e}")

# 3. Save if valid, otherwise keep existing file safely without failing
if len(schemes) > 5000:
    with open("nav_data.json", "w", encoding="utf-8") as f:
        json.dump(schemes, f, separators=(",", ":"))
    print(f"Successfully saved {len(schemes)} schemes to nav_data.json!")
else:
    print("Warning: Both AMFI and MFAPI are currently unreachable from GitHub runner. Keeping existing nav_data.json safely.")
