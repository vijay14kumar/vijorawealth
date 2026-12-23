import urllib.request
import json

# 1. Real AUM aur Expense Ratio fetch karein (ISIN mapped)
aum_map = {}
try:
    meta_url = "https://githubusercontent.com"
    req_meta = urllib.request.Request(meta_url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req_meta, timeout=25) as res:
        meta_data = json.loads(res.read().decode('utf-8', errors='ignore'))
        for item in meta_data:
            isin = item.get("isin")
            if isin:
                aum_map[isin.strip()] = {
                    "aum": item.get("aum"),
                    "er": item.get("expense_ratio")
                }
except Exception as e:
    print("Meta fetch warning:", e)

# 2. AMFI Official Latest NAV fetch karein
nav_url = "https://amfiindia.com"
req_nav = urllib.request.Request(nav_url, headers={'User-Agent': 'Mozilla/5.0'})

with urllib.request.urlopen(req_nav, timeout=25) as response:
    lines = response.read().decode('utf-8', errors='ignore').splitlines()

schemes = []
for line in lines:
    parts = line.split(';')
    if len(parts) >= 6 and parts[0].strip().isdigit():
        isin_growth = parts[1].strip()
        isin_reinv = parts[2].strip()
        
        meta = aum_map.get(isin_growth) or aum_map.get(isin_reinv) or {}
        aum_val = meta.get("aum")
        er_val = meta.get("er")
        
        try:
            formatted_aum = f"₹{int(float(aum_val)):,} Cr" if aum_val and float(aum_val) > 0 else "As per Factsheet"
        except:
            formatted_aum = "As per Factsheet"

        schemes.append({
            "c": parts[0].strip(),      # Scheme Code
            "n": parts[3].strip(),      # Scheme Name
            "v": parts[4].strip(),      # Latest NAV
            "d": parts[5].strip(),      # Date
            "a": formatted_aum,         # Real AUM
            "e": str(er_val) if er_val else "" # Expense Ratio
        })

with open("nav_data.json", "w", encoding="utf-8") as f:
    json.dump(schemes, f, separators=(',', ':'))

print(f"Successfully updated {len(schemes)} schemes with NAV & AUM!")
