import json
import os
import re
import ssl
import urllib.request
from datetime import datetime, timedelta

AMFI_NFO_URL = "https://www.amfiindia.com/new-fund-offer"
BACKUP_NFO_URL = "https://www.5paisa.com/nfo"
OUTPUT_FILE = "nfos.json"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.amfiindia.com/"
}

def parse_date_safe(date_str):
    if not date_str:
        return None
    clean_str = re.sub(r"\s+", " ", date_str.strip())
    for fmt in ("%d %b %Y", "%d-%b-%Y", "%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y", "%d %B %Y"):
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

    # Next.js embedded JSON / HTML text pattern matching for AMFI NFO page
    clean_text = re.sub(r'\\"', '"', html)
    
    # Pattern 1: Look for JSON-like objects inside Next.js scripts
    scheme_blocks = re.findall(
        r'"schemeName"\s*:\s*"([^"]+)"(.*?)(?="schemeName"|$)',
        clean_text,
        re.DOTALL | re.IGNORECASE
    )

    for name, block in scheme_blocks:
        name = name.strip()
        if not name or name.lower() in seen:
            continue

        amc_m = re.search(r'"(?:amcName|mutualFund)"\s*:\s*"([^"]+)"', block, re.I)
        cat_m = re.search(r'"(?:schemeCategory|category)"\s*:\s*"([^"]+)"', block, re.I)
        open_m = re.search(r'"(?:launchDate|openDate|nfoOpenDate)"\s*:\s*"([^"]+)"', block, re.I)
        close_m = re.search(r'"(?:closureDate|closeDate|nfoCloseDate)"\s*:\s*"([^"]+)"', block, re.I)
        min_m = re.search(r'"(?:minSubscription|minimumAmount|minAmount)"\s*:\s*"([^"]+)"', block, re.I)

        open_dt = parse_date_safe(open_m.group(1)) if open_m else None
        close_dt = parse_date_safe(close_m.group(1)) if close_m else None

        if close_dt and close_dt < today:
            continue

        seen.add(name.lower())
        amc = amc_m.group(1).strip() if amc_m else f"{name.split()[0]} Mutual Fund"
        category = cat_m.group(1).strip() if cat_m else "Open-Ended Scheme"
        min_amt = min_m.group(1).strip() if min_m else "₹500 / ₹5,000"

        nfos.append({
            "amc": amc,
            "name": name,
            "category": category,
            "openDate": format_display_date(open_dt),
            "closeDate": format_display_date(close_dt),
            "allotmentDate": add_business_days(close_dt, 5),
            "minInvest": min_amt,
            "status": "● Live NFO"
        })

    # Pattern 2: Fallback HTML table parsing if JSON keys differ
    if not nfos:
        rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.DOTALL | re.IGNORECASE)
        data_map = {}
        for row in rows:
            cells = [re.sub(r"<[^>]+>", "", c).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.DOTALL | re.IGNORECASE)]
            if len(cells) >= 2:
                data_map[cells[0].lower()] = cells[1]
        
        if "scheme name" in data_map:
            s_name = data_map["scheme name"]
            open_dt = parse_date_safe(data_map.get("new fund launch date", ""))
            close_dt = parse_date_safe(data_map.get("new fund offer closure date", ""))
            if not (close_dt and close_dt < today):
                nfos.append({
                    "amc": data_map.get("mutual fund", f"{s_name.split()[0]} Mutual Fund"),
                    "name": s_name,
                    "category": data_map.get("scheme category", "Open-Ended Scheme"),
                    "openDate": format_display_date(open_dt),
                    "closeDate": format_display_date(close_dt),
                    "allotmentDate": add_business_days(close_dt, 5),
                    "minInvest": data_map.get("minimum subscription amount", "₹500 / ₹5,000"),
                    "status": "● Live NFO"
                })

    return nfos

def extract_from_backup(html):
    nfos = []
    seen = set()
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.DOTALL | re.IGNORECASE)
    for row in rows:
        cells = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.DOTALL | re.IGNORECASE)]
        if len(cells) >= 3 and "fund" in cells[0].lower() or (len(cells) >= 3 and "etf" in cells[0].lower()):
            name = re.sub(r"\s*-?\s*Direct\s*-?\s*Growth", "", cells[0], flags=re.I).strip()
            if name.lower() in seen:
                continue
            open_dt = parse_date_safe(cells[1])
            close_dt = parse_date_safe(cells[2])
            if close_dt and close_dt < today:
                continue
            seen.add(name.lower())
            nfos.append({
                "amc": f"{name.split()[0]} Mutual Fund",
                "name": name,
                "category": "Open-Ended Scheme",
                "openDate": format_display_date(open_dt),
                "closeDate": format_display_date(close_dt),
                "allotmentDate": add_business_days(close_dt, 5),
                "minInvest": "₹500 / ₹5,000",
                "status": "● Live NFO"
            })
    return nfos

if __name__ == "__main__":
    nfos = []
    
    # 1. Try Official AMFI NFO Page
    amfi_html = fetch_html(AMFI_NFO_URL)
    if amfi_html:
        nfos = extract_from_amfi_html(amfi_html)
        print(f"AMFI parsed count: {len(nfos)}")

    # 2. Try Backup Source if AMFI returns 0 items
    if not nfos:
        print("Trying backup NFO source...")
        backup_html = fetch_html(BACKUP_NFO_URL)
        if backup_html:
            nfos = extract_from_backup(backup_html)
            print(f"Backup parsed count: {len(nfos)}")

    # 3. Save only if valid NFOs found (prevents overwriting with empty list)
    if nfos:
        with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
            json.dump({
                "updatedAt": datetime.now().strftime("%d %b %Y %I:%M %p"),
                "nfos": nfos
            }, f, indent=2, ensure_ascii=False)
        print(f"Successfully saved {len(nfos)} NFOs to {OUTPUT_FILE}")
    else:
        print("Warning: 0 NFOs fetched. Keeping existing nfos.json untouched if present.")
        if not os.path.exists(OUTPUT_FILE):
            with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
                json.dump({"updatedAt": "Pending", "nfos": []}, f, indent=2)
