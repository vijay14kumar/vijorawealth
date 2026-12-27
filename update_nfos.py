import json
import os
import re
import ssl
import urllib.request
from datetime import datetime, timedelta

AMFI_URL = "https://www." + "amfiindia.com" + "/new-fund-offer"
BACKUP_URL = "https://www." + "5paisa.com" + "/nfo"
OUTPUT_FILE = "nfos.json"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9"
}

def parse_date_safe(date_str):
    if not date_str:
        return None
    clean_str = re.sub(r"T.*$", "", date_str.strip())
    clean_str = re.sub(r"\s+", " ", clean_str)
    for fmt in ("%d %b %Y", "%Y-%m-%d", "%d-%b-%Y", "%d/%m/%Y", "%d-%m-%Y", "%d %B %Y"):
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
    if any(w in s for w in ("money market", "liquid", "overnight", "debt", "bond", "gilt")):
        return "Debt Scheme"
    if any(w in s for w in ("hybrid", "balanced", "arbitrage")):
        return "Hybrid Scheme"
    return "Equity / Open-Ended Scheme"

def fetch_html(url):
    try:
        print(f"Fetching: {url}")
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, context=ctx, timeout=30) as resp:
            return resp.read().decode("utf-8", errors="ignore")
    except Exception as e:
        print(f"Fetch error: {e}")
        return None

def parse_backup_nfo_page(html):
    nfos = []
    seen = set()
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)

    # Strip tags and normalize lines so both <table> and <div> layouts work
    text = re.sub(r"<script[^>]*>.*?</script>", " ", html, flags=re.DOTALL | re.I)
    text = re.sub(r"<style[^>]*>.*?</style>", " ", text, flags=re.DOTALL | re.I)
    text = re.sub(r"<[^>]+>", "\n", text)
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines() if line.strip()]

    date_pattern = re.compile(r"^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$")

    for i in range(len(lines) - 2):
        # Look for two consecutive date lines (Launch Date followed by Closing Date)
        if date_pattern.match(lines[i + 1]) and date_pattern.match(lines[i + 2]):
            raw_name = lines[i]
            if not any(k in raw_name.lower() for k in ("fund", "etf", "fof", "plan")):
                continue

            clean_name = re.sub(
                r"\s*-?\s*(?:Direct\s*-?\s*\(?G(?:rowth)?\)?|\(?Growth\)?)",
                "",
                raw_name,
                flags=re.I
            ).strip()

            if not clean_name or clean_name.lower() in seen:
                continue

            open_dt = parse_date_safe(lines[i + 1])
            close_dt = parse_date_safe(lines[i + 2])

            # Exclude expired/closed NFOs
            if not close_dt or close_dt < today:
                continue

            seen.add(clean_name.lower())
            status = "🕒 Upcoming NFO" if (open_dt and open_dt > today) else "● Live NFO"

            nfos.append({
                "amc": get_amc_from_name(clean_name),
                "name": clean_name,
                "category": get_category_from_name(clean_name),
                "openDate": format_display_date(open_dt),
                "closeDate": format_display_date(close_dt),
                "allotmentDate": add_business_days(close_dt, 5),
                "minInvest": "₹500 / ₹5,000",
                "status": status
            })

    return nfos

def parse_amfi_nfo_page(html):
    nfos = []
    seen = set()
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    clean_text = re.sub(r'\\"', '"', html)

    obj_matches = re.findall(r'\{[^{}]*"schemeName"\s*:\s*"[^"]+"[^{}]*\}', clean_text, re.I)
    for obj in obj_matches:
        name_m = re.search(r'"schemeName"\s*:\s*"([^"]+)"', obj, re.I)
        if not name_m:
            continue
        name = name_m.group(1).strip()
        if not name or name.lower() in seen:
            continue

        open_m = re.search(r'"(?:launchDate|openDate|nfoOpenDate|nfoLaunchDate|startDate)"\s*:\s*"([^"]+)"', obj, re.I)
        close_m = re.search(r'"(?:closureDate|closeDate|nfoCloseDate|offerClosureDate|endDate)"\s*:\s*"([^"]+)"', obj, re.I)
        min_m = re.search(r'"(?:minSubscription|minimumAmount|minAmount|minimumSubscription)"\s*:\s*"([^"]+)"', obj, re.I)

        open_dt = parse_date_safe(open_m.group(1)) if open_m else None
        close_dt = parse_date_safe(close_m.group(1)) if close_m else None

        if close_dt and close_dt < today:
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
            "minInvest": min_m.group(1).strip() if min_m else "₹500 / ₹5,000",
            "status": status
        })

    return nfos

if __name__ == "__main__":
    final_nfos = []

    # Step 1: Fetch structured NFO table with exact Open & Close dates
    backup_html = fetch_html(BACKUP_URL)
    if backup_html:
        final_nfos = parse_backup_nfo_page(backup_html)
        print(f"Primary NFO list count: {len(final_nfos)}")

    # Step 2: Fallback to AMFI official page if needed
    if not final_nfos:
        amfi_html = fetch_html(AMFI_URL)
        if amfi_html:
            final_nfos = parse_amfi_nfo_page(amfi_html)
            print(f"AMFI fallback count: {len(final_nfos)}")

    # Step 3: Save valid NFOs safely
    if final_nfos:
        with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
            json.dump({
                "updatedAt": datetime.now().strftime("%d %b %Y %I:%M %p"),
                "nfos": final_nfos
            }, f, indent=2, ensure_ascii=False)
        print(f"Saved {len(final_nfos)} NFOs successfully!")
    else:
        print("No valid NFOs fetched; keeping existing file safe.")
        if not os.path.exists(OUTPUT_FILE):
            with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
                json.dump({"updatedAt": "Pending", "nfos": []}, f, indent=2)
