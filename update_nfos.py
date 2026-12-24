import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

RSS_URL = "https://amfiindia.com"
OUTPUT_FILE = "nfos.json"

def parse_date_safe(date_str):
    if not date_str:
        return None
    for fmt in ("%d-%b-%Y", "%d %b %Y", "%d/%m/%Y", "%Y-%m-%d", "%a, %d %b %Y %H:%M:%S %Z"):
        try:
            return datetime.strptime(date_str.strip(), fmt)
        except ValueError:
            continue
    return None

def format_display_date(dt):
    return dt.strftime("%d %b %Y") if dt else "—"

def add_business_days(start_dt, days=5):
    if not start_dt:
        return "—"
    curr = start_dt
    added = 0
    while added < days:
        curr += timedelta(days=1)
        if curr.weekday() < 5:
            added += 1
    return curr.strftime("%d %b %Y")

def fetch_amfi_nfos():
    req = urllib.request.Request(
        RSS_URL,
        headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
    )
    with urllib.request.urlopen(req, timeout=25) as response:
        xml_data = response.read()

    root = ET.fromstring(xml_data)
    items = root.findall(".//item")
    nfos = []
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)

    for item in items:
        title = (item.findtext("title") or "").strip()
        desc = (item.findtext("description") or "").strip()

        if not title:
            continue

        # Extract dates from description
        open_match = re.search(r"(?:Launch|Open)\s*Date\s*[:\-]\s*([0-9]{1,2}[\s\-/][A-Za-z0-9]+[\s\-/][0-9]{4})", desc, re.I)
        close_match = re.search(r"(?:Clos(?:e|ing))\s*Date\s*[:\-]\s*([0-9]{1,2}[\s\-/][A-Za-z0-9]+[\s\-/][0-9]{4})", desc, re.I)
        amc_match = re.search(r"(?:AMC|Fund House)\s*[:\-]\s*([^<\n\r]+)", desc, re.I)
        cat_match = re.search(r"(?:Category|Type)\s*[:\-]\s*([^<\n\r]+)", desc, re.I)
        min_match = re.search(r"(?:Min(?:imum)?\s*(?:Subscription|Investment|Amount))\s*[:\-]\s*([^<\n\r]+)", desc, re.I)

        open_dt = parse_date_safe(open_match.group(1)) if open_match else None
        close_dt = parse_date_safe(close_match.group(1)) if close_match else None

        # Skip closed NFOs
        if close_dt and close_dt < today:
            continue

        amc = amc_match.group(1).strip() if amc_match else title.split()[0] + " Mutual Fund"
        category = cat_match.group(1).strip() if cat_match else "Open-Ended Scheme"
        min_invest = min_match.group(1).strip() if min_match else "₹500 / ₹5,000"

        nfos.append({
            "amc": amc,
            "name": title,
            "category": category,
            "openDate": format_display_date(open_dt),
            "closeDate": format_display_date(close_dt),
            "allotmentDate": add_business_days(close_dt, 5),
            "minInvest": min_invest,
            "status": "● Live NFO"
        })

    return nfos

if __name__ == "__main__":
    try:
        latest_nfos = fetch_amfi_nfos()
        if latest_nfos:
            with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
                json.dump({"updatedAt": datetime.now().strftime("%d %b %Y %I:%M %p"), "nfos": latest_nfos}, f, indent=2, ensure_ascii=False)
            print(f"Successfully updated {len(latest_nfos)} NFOs.")
        else:
            print("No active NFOs found in RSS feed; keeping existing file.")
    except Exception as e:
        print("Error fetching AMFI NFOs:", e)
