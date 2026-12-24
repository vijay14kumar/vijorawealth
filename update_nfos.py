import json
import os
import re
import ssl
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

RSS_URLS = [
    "https://amfiindia.com",
    "https://amfiindia.com"
]
OUTPUT_FILE = "nfos.json"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "application/xml,text/xml,application/xhtml+xml,text/html;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://amfiindia.com"
}

def parse_date_safe(date_str):
    if not date_str:
        return None
    clean_str = re.sub(r"\s+", " ", date_str.strip())
    for fmt in ("%d-%b-%Y", "%d %b %Y", "%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(clean_str, fmt)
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

def fetch_xml():
    for url in RSS_URLS:
        try:
            print(f"Trying {url}...")
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, context=ctx, timeout=30) as response:
                data = response.read()
                if b"<item>" in data or b"<rss" in data:
                    print(f"Fetched valid XML from {url}")
                    return data
        except Exception as e:
            print(f"Failed {url}: {e}")
    return None

def parse_nfos(xml_data):
    root = ET.fromstring(xml_data)
    items = root.findall(".//item")
    nfos = []
    seen_names = set()
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)

    for item in items:
        title = (item.findtext("title") or "").strip()
        desc = (item.findtext("description") or "").strip()

        if not title or title.lower() in seen_names:
            continue

        open_match = re.search(r"(?:Launch|Open)\s*Date\s*[:\-]\s*([0-9]{1,2}[\s\-/][A-Za-z0-9]+[\s\-/][0-9]{4})", desc, re.I)
        close_match = re.search(r"(?:Clos(?:e|ing))\s*Date\s*[:\-]\s*([0-9]{1,2}[\s\-/][A-Za-z0-9]+[\s\-/][0-9]{4})", desc, re.I)
        amc_match = re.search(r"(?:AMC|Fund House|Mutual Fund)\s*[:\-]\s*([^<\n\r]+)", desc, re.I)
        cat_match = re.search(r"(?:Category|Type)\s*[:\-]\s*([^<\n\r]+)", desc, re.I)
        min_match = re.search(r"(?:Min(?:imum)?\s*(?:Subscription|Investment|Amount))\s*[:\-]\s*([^<\n\r]+)", desc, re.I)

        open_dt = parse_date_safe(open_match.group(1)) if open_match else None
        close_dt = parse_date_safe(close_match.group(1)) if close_match else None

        if close_dt and close_dt < today:
            continue

        seen_names.add(title.lower())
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
    xml_data = fetch_xml()
    if xml_data:
        try:
            latest_nfos = parse_nfos(xml_data)
            if latest_nfos:
                with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
                    json.dump({
                        "updatedAt": datetime.now().strftime("%d %b %Y %I:%M %p"),
                        "nfos": latest_nfos
                    }, f, indent=2, ensure_ascii=False)
                print(f"Success: {len(latest_nfos)} NFOs saved to {OUTPUT_FILE}")
            else:
                print("XML parsed, but 0 active NFOs found.")
        except Exception as e:
            print("XML Parse Error:", e)
    else:
        print("Could not fetch AMFI RSS feed right now.")
        # Ensure nfos.json exists so git add never fails
        if not os.path.exists(OUTPUT_FILE):
            with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
                json.dump({"updatedAt": "Pending", "nfos": []}, f, indent=2)
