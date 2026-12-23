import urllib.request
import json
import re

def clean_name(name):
    n = name.lower()
    n = n.replace("sbi large cap fund", "sbi bluechip fund")
    n = re.sub(r'-(regular|direct|growth|idcw|dividend|plan|option).*', '', n)
    return re.sub(r'[^a-z0-9]', '', n)

aum_by_isin = {}
aum_by_name = {}

# 1. Real AUM Dataset (Direct JSON File URL)
meta_url = "https://githubusercontent.com"

try:
    req_meta = urllib.request.Request(meta_url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req_meta, timeout=30) as res:
        meta_data = json.loads(res.read().decode('utf-8', errors='ignore'))
        for item in meta_data:
            aum = item.get("aum")
            if aum and str(aum).replace('.', '', 1).isdigit() and float(aum) > 0:
                info = f"₹{int(float(aum)):,} Cr"
                if item.get("isin"):
                    aum_by_isin[item["isin"].strip()] = info
                if item.get("name"):
                    aum_by_name[clean_name(item["name"])] = info
except Exception as e:
    print("Meta fetch warning:", e)

# 2. AMFI Official NAVAll.txt (Direct Text File URL)
nav_url = "https://amfiindia.com"
req_nav = urllib.request.Request(nav_url, headers={'User-Agent': 'Mozilla/5.0'})

with urllib.request.urlopen(req_nav, timeout=30) as response:
    lines = response.read().decode('utf-8', errors='ignore').splitlines()

schemes = []
for line in lines:
    parts = line.split(';')
    if len(parts) >= 6 and parts[0].strip().isdigit():
        isin1 = parts[1].strip()
        isin2 = parts[2].strip()
        scheme_name = parts[3].strip()
        
        aum_text = (
            aum_by_isin.get(isin1)
            or aum_by_isin.get(isin2)
            or aum_by_name.get(clean_name(scheme_name))
            or "As per Factsheet"
        )

        schemes.append({
            "c": parts[0].strip(),
            "n": scheme_name,
            "v": parts[4].strip(),
            "d": parts[5].strip(),
            "a": aum_text
        })

if len(schemes) > 1000:
    with open("nav_data.json", "w", encoding="utf-8") as f:
        json.dump(schemes, f, separators=(',', ':'))
    print(f"Successfully updated {len(schemes)} schemes with AUM!")
else:
    raise RuntimeError(f"Fetched too few schemes ({len(schemes)}). Aborting overwrite.")
