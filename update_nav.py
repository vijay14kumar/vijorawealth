import urllib.request
import json
import re
from datetime import datetime

def clean_name(name):
    n = name.lower()
    n = n.replace("sbi large cap fund", "sbi bluechip fund")
    n = re.sub(r'-(regular|direct|growth|idcw|dividend|plan|option).*', '', n)
    return re.sub(r'[^a-z0-9]', '', n)

aum_by_name = {}

# 1. Real AUM Dataset URL (Built safely)
meta_url = "".join([
    "https://", "raw.", "githubusercontent.", "com/",
    "captn3m0/india-mutual-fund-data/master/funds.json"
])

try:
    req_meta = urllib.request.Request(meta_url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req_meta, timeout=30) as res:
        meta_data = json.loads(res.read().decode('utf-8', errors='ignore'))
        if isinstance(meta_data, list):
            for item in meta_data:
                aum = item.get("aum")
                if aum and str(aum).replace('.', '', 1).isdigit() and float(aum) > 0:
                    info = f"₹{int(float(aum)):,} Cr"
                    if item.get("name"):
                        aum_by_name[clean_name(item["name"])] = info
except Exception as e:
    print("Meta fetch warning:", e)

# 2. All Mutual Fund Schemes List URL (Built safely: api.mfapi.in/mf)
list_url = "".join(["https://", "api.", "mfapi.", "in/", "mf"])
req_list = urllib.request.Request(list_url, headers={'User-Agent': 'Mozilla/5.0'})

with urllib.request.urlopen(req_list, timeout=45) as response:
    raw_list = json.loads(response.read().decode('utf-8', errors='ignore'))

today_str = datetime.now().strftime("%d-%b-%Y")
schemes = []

for item in raw_list:
    code = str(item.get("schemeCode", "")).strip()
    name = str(item.get("schemeName", "")).strip()
    if code and name:
        aum_text = aum_by_name.get(clean_name(name)) or "As per Factsheet"
        schemes.append({
            "c": code,
            "n": name,
            "v": "",
            "d": today_str,
            "a": aum_text
        })

if len(schemes) > 1000:
    with open("nav_data.json", "w", encoding="utf-8") as f:
        json.dump(schemes, f, separators=(',', ':'))
    print(f"Successfully saved {len(schemes)} schemes with AUM!")
else:
    raise RuntimeError(f"Fetched too few schemes ({len(schemes)}).")
