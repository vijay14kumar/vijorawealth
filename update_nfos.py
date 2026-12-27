import json
import os
import re
import ssl
import urllib.request
from datetime import datetime, timedelta

AMFI_NFO_URL = "https://amfiindia.com"
BACKUP_NFO_URL = "https://5paisa.com"
OUTPUT_FILE = "nfos.json"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://amfiindia.com"
}

def parse_date_safe(date_str):
    if not date_str:
        return None
    # Handle ISO format like 2026-12-14T00:00:00.000Z
    clean_str = re.sub(r"T.*$", "", date_str.strip())
    clean_str = re.sub(r"\s+", " ", clean_str)
    for fmt in ("%Y-%m-%d", "%d %b %Y", "%d-%b-%Y", "%d/%m/%Y", "%d-%m-%Y", "%d %B %Y"):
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

def get_amc_from_name(scheme_name):
    s = scheme_name.lower()
    amc_map = [
        ("aditya birla", "Aditya Birla Sun Life Mutual Fund"),
        ("axis", "Axis Mutual Fund"),
        ("bandhan", "Bandhan Mutual Fund"),
        ("baroda bnp", "Baroda BNP Paribas Mutual Fund"),
        ("canara robeco", "Canara Robeco Mutual Fund"),
        ("carnelian", "Carnelian Mutual Fund"),
        ("dsp", "DSP Mutual Fund"),
        ("edelweiss", "Edelweiss Mutual Fund"),
        ("franklin", "Franklin Templeton Mutual Fund"),
        ("hdfc", "HDFC Mutual Fund"),
        ("hsbc", "HSBC Mutual Fund"),
        ("icici", "ICICI Prudential Mutual Fund"),
        ("invesco", "Invesco Mutual Fund"),
        ("iti", "ITI Mutual Fund"),
        ("jioblackrock", "JioBlackRock Mutual Fund"),
        ("kotak", "Kotak Mahindra Mutual Fund"),
        ("lic", "LIC Mutual Fund"),
        ("mahindra", "Mahindra Manulife Mutual Fund"),
        ("mirae", "Mirae Asset Mutual Fund"),
        ("motilal oswal", "Motilal Oswal Mutual Fund"),
        ("nippon", "Nippon India Mutual Fund"),
        ("parag parikh", "PPFAS Mutual Fund"),
        ("pgim", "PGIM India Mutual Fund"),
        ("quant", "quant Mutual Fund"),
        ("sbi", "SBI Mutual Fund"),
        ("shriram", "Shriram Mutual Fund"),
        ("sundaram", "Sundaram Mutual Fund"),
        ("tata", "Tata Mutual Fund"),
        ("trust", "Trust Mutual Fund"),
        ("union", "Union Mutual Fund"),
        ("uti", "UTI Mutual Fund"),
        ("whiteoak", "WhiteOak Capital Mutual Fund"),
    ]
    for key, full_amc in amc_map:
        if s.startswith(key):
            return full_amc
    return f"{scheme_name.split()[0]} Mutual Fund"

def get_category_from_name(scheme_name):
    s = scheme_name.lower()
    if "etf" in s and "fof" not in s:
        return "ETF (Exchange Traded Fund)"
    if "fof" in s or "fund of fund" in s:
        return "Fund of Funds (FoF)"
    if "index" in s:
        return "Index Fund"
    if "money market" in s or "liquid" in s or "overnight" in s or "debt" in s or "bond" in s or "gilt" in s:
        return "Debt Scheme"
    if "hybrid" in s or "balanced" in s or "arbitrage" in s:
        return "Hybrid Scheme"
    return "Equity / Open-Ended Scheme"

def fetch_html(url):
    try:
        print(f"Fetching {url}...")
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, context=ctx, timeout=30) as response:
            return response.read().decode("utf-8", errors="ignore")
    except Exception as e:
        print(f"Error fetching {url}: {e}")
        return None

def extract_from_amfi_html(html):
    nfos = []
    seen = set()
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    clean_text = re.sub(r'\\"', '"', html)

    # Extract individual JSON objects {...} containing schemeName so fields never bleed across items
    obj_matches = re.findall(r'\{[^{}]*"schemeName"\s*:\s*"[^"]+"[^{}]*\}', clean_text, re.IGNORECASE)

    for obj in obj_matches:
        name_m = re.search(r'"schemeName"\s*:\s*"([^"]+)"', obj, re.I)
        if not name_m:
            continue
        name = name_m.group(1).strip()
        if not name or name.lower() in seen:
            continue

        amc_m = re.search(r'"(?:amcName|mutualFund|amc)"\s*:\s*"([^"]+)"', obj, re.I)
        cat_m = re.search(r'"(?:schemeCategory|category|schemeType)"\s*:\s*"([^"]+)"', obj, re.I)
        open_m = re.search(r'"(?:launchDate|openDate|nfoOpenDate|nfoLaunchDate|startDate)"\s*:\s*"([^"]+)"', obj, re.I)
        close_m = re.search(r'"(?:closureDate|closeDate|nfoCloseDate|offerClosureDate|endDate)"\s*:\s*"([^"]+)"', obj, re.I)
        min_m = re.search(r'"(?:minSubscription|minimumAmount|minAmount|minimumSubscription)"\s*:\s*"([^"]+)"', obj, re.I)

        open_dt = parse_date_safe(open_m.group(1)) if open_m else None
        close_dt = parse_date_safe(close_m.group(1)) if close_m else None

        if close_dt and close_dt < today:
            continue

        seen.add(name.lower())
        amc = amc_m.group(1).strip() if amc_m else get_amc_from_name(name)
        category = cat_m.group(1).strip() if cat_m else get_category_from_name(name)
        min_amt = min_m.group(1).strip() if min_m else "₹500 / ₹5,000"
        status = "🕒 Upcoming NFO" if (open_dt and open_dt > today) else "● Live NFO"

        nfos.append({
            "amc": amc,
            "name": name,
            "category": category,
            "openDate": format_display_date(open_dt),
            "closeDate": format_display_date(close_dt),
            "allotmentDate": add_business_days(close_dt, 5),
            "minInvest": min_amt,
            "status": status
        })

    return nfos

def extract_from_backup(html):
    nfos = []
    seen = set()
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.DOTALL | re.IGNORECASE)

    for row in rows:
        cells = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.DOTALL | re.IGNORECASE)]
        if len(cells) >= 3 and any(k in cells[0].lower() for k in ("fund", "etf", "fof", "plan")):
            # Clean "- Direct (G)", "Direct-growth", "-growth"
            name = re.sub(r"\s*-?\s*(?:Direct\s*-?\s*\(?G(?:rowth)?\)?|\(?Growth\)?)", "", cells[0], flags=re.I).strip()
            if not name or name.lower() in seen:
                continue

            open_dt = parse_date_safe(cells[1])
            close_dt = parse_date_safe(cells[2])

            # Skip closed NFOs
            if not close_dt or close_dt < today:
                continue

            seen.add(name.lower())
            status = "🕒 Upcoming NFO" if (open_dt and open_dt > today) else "● Live NFO"

            nfos.append({
                "amc": get_amc_from_name(name),
                "name": name,
                "category": get_category_from_name(name),
                "openDate": format_display_date(open_dt),
                "closeDate": format_display_date(close_dt),
                "allotmentDate": add_business_days(close_dt, 5),
                "minInvest": "₹500 / ₹5,000",
                "status": status
            })
    return nfos

if __name__ == "__main__":
    amfi_nfos = []
    backup_nfos = []

    amfi_html = fetch_html(AMFI_NFO_URL)
    if amfi_html:
        amfi_nfos = extract_from_amfi_html(amfi_html)
        print(f"AMFI parsed count: {len(amfi_nfos)}")

    backup_html = fetch_html(BACKUP_NFO_URL)
    if backup_html:
        backup_nfos = extract_from_backup(backup_html)
        print(f"Backup parsed count: {len(backup_nfos)}")

    # Merge: Use AMFI if it has complete dates, otherwise enrich/use Backup
    final_nfos = []
    if amfi_nfos and any(item["closeDate"] != "—" for item in amfi_nfos):
        final_nfos = amfi_nfos
    elif backup_nfos:
        final_nfos = backup_nfos
    else:
        final_nfos = amfi_nfos

    if final_nfos:
        with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
            json.dump({
                "updatedAt": datetime.now().strftime("%d %b %Y %I:%M %p"),
                "nfos": final_nfos
            }, f, indent=2, ensure_ascii=False)
        print(f"Successfully saved {len(final_nfos)} NFOs to {OUTPUT_FILE}")
    else:
        print("Warning: 0 NFOs fetched. Keeping existing nfos.json untouched.")
        if not os.path.exists(OUTPUT_FILE):
            with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
                json.dump({"updatedAt": "Pending", "nfos": []}, f, indent=2)
