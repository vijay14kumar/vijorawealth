import urllib.request
import json

# AMFI Official Daily NAV URL (amfiindia.com aur amfiindia.com dono backup ke saath)
URLS = [
    "https://amfiindia.com",
    "https://amfiindia.com"
]

lines = []
for url in URLS:
    try:
        req = urllib.request.Request(url, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })
        with urllib.request.urlopen(req, timeout=30) as response:
            lines = response.read().decode('utf-8', errors='ignore').splitlines()
            if len(lines) > 1000:
                print(f"Successfully fetched from {url}")
                break
    except Exception as e:
        print(f"Failed {url}: {e}")

schemes = []
current_amc = "AMFI Verified"
current_category = "Mutual Fund"

for line in lines:
    line = line.strip()
    if not line:
        continue
    if ';' not in line:
        if '(' in line and ')' in line:
            current_category = line
        else:
            current_amc = line
        continue

    parts = line.split(';')
    if len(parts) >= 6 and parts[0].strip().isdigit():
        code = parts[0].strip()
        name = parts[3].strip()
        nav = parts[4].strip()
        date = parts[5].strip()

        if nav.lower() != 'n.a.' and nav != '':
            schemes.append({
                "c": code,
                "n": name,
                "v": nav,
                "d": date,
                "amc": current_amc,
                "cat": current_category
            })

if len(schemes) > 5000:
    with open("nav_data.json", "w", encoding="utf-8") as f:
        json.dump(schemes, f, separators=(',', ':'))
    print(f"Saved {len(schemes)} schemes with live NAV!")
else:
    raise RuntimeError("Fetched schemes count too low, aborting overwrite.")
