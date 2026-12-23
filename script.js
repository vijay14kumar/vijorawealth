const API_BASE = "https://api." + "mfapi.in/mf";
const CACHE_PREFIX = "vw_fund_";
const CACHE_TTL = 6 * 60 * 60 * 1000;

let localSchemes = [];
let searchTimer = null;

// 1. पहले अपनी 4.92 MB nav_data.json लोड करें (इंस्टेंट सर्च और Real AUM के लिए)
async function initNavExplorer() {
  const statusEl = document.getElementById("data-status");
  try {
    const res = await fetch("nav_data.json?v=" + new Date().toISOString().slice(0, 10));
    if (res.ok) {
      localSchemes = await res.json();
      if (statusEl) statusEl.innerText = `Live AMFI Database (${localSchemes.length.toLocaleString()} Schemes) • Instant Search`;
    }
  } catch (e) {
    if (statusEl) statusEl.innerText = "Live AMFI Search Ready • Instant NAV & Returns";
  }
  loadFundDetails("122639"); // Default: Parag Parikh Flexi Cap Fund
}

async function fetchWithRetry(url, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch (err) {
      if (i === retries) throw err;
      await new Promise(r => setTimeout(r, 400));
    }
  }
}

// 2. मल्टी-वर्ड इंस्टेंट सर्च (40,000+ स्कीम्स में से 0.01 सेकंड में सर्च)
const searchInput = document.getElementById("fundSearchInput");
const searchDropdown = document.getElementById("searchResults");

if (searchInput) {
  searchInput.addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    const rawQuery = e.target.value.trim();

    if (rawQuery.length < 2) {
      searchDropdown.innerHTML = "";
      return;
    }

    searchTimer = setTimeout(async () => {
      const keywords = rawQuery.toLowerCase().split(/\s+/);

      if (localSchemes.length > 0) {
        const matches = localSchemes.filter(s => {
          const name = s.n.toLowerCase();
          return keywords.every(kw => name.includes(kw));
        }).slice(0, 15);

        if (matches.length > 0) {
          searchDropdown.innerHTML = matches.map(s => `
            <div class="search-item" onclick="selectScheme('${s.c}')">
              <span>${s.n}</span>
              <small>${s.a && s.a !== "As per Factsheet" ? "AUM: " + s.a + " • " : ""}Code: ${s.c}</small>
            </div>
          `).join("");
          return;
        }
      }

      searchDropdown.innerHTML = `<div class="search-item"><span>Searching "${rawQuery}"...</span></div>`;
      try {
        const apiList = await fetchWithRetry(API_BASE + "/search?q=" + encodeURIComponent(rawQuery));
        if (!Array.isArray(apiList) || apiList.length === 0) {
          searchDropdown.innerHTML = `<div class="search-item"><span>No funds found for "${rawQuery}"</span></div>`;
          return;
        }
        searchDropdown.innerHTML = apiList.slice(0, 15).map(s => `
          <div class="search-item" onclick="selectScheme('${s.schemeCode}')">
            <span>${s.schemeName}</span>
            <small>Code: ${s.schemeCode}</small>
          </div>
        `).join("");
      } catch (err) {
        searchDropdown.innerHTML = `<div class="search-item"><span>Please try typing again...</span></div>`;
      }
    }, 150);
  });
}

document.addEventListener("click", (e) => {
  if (searchDropdown && !e.target.closest(".search-wrapper")) {
    searchDropdown.innerHTML = "";
  }
});

window.selectScheme = (code) => {
  if (searchDropdown) searchDropdown.innerHTML = "";
  loadFundDetails(code);
};

// 3. CAGR गणना (1Y, 3Y, 5Y और MAX)
function calculateCAGR(latest, past, years) {
  if (!past || past <= 0 || years <= 0) return "N/A";
  const cagr = (Math.pow(latest / past, 1 / years) - 1) * 100;
  return (cagr >= 0 ? "+" : "") + cagr.toFixed(2) + "%";
}

function getMaxYears(latestDateStr, oldestDateStr) {
  const parseDate = (str) => {
    const [d, m, y] = str.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  return (parseDate(latestDateStr) - parseDate(oldestDateStr)) / (1000 * 60 * 60 * 24 * 365.25);
}

// 4. फंड विवरण + Real AUM + 1Y/5Y/Max रिटर्न (बिना ग्राफ़ के)
async function loadFundDetails(code) {
  const dashboard = document.getElementById("fundDashboard");
  if (dashboard) dashboard.classList.remove("hidden");

  const localInfo = localSchemes.find(s => s.c === String(code));
  if (localInfo) {
    document.getElementById("fundName").innerText = localInfo.n;
    document.getElementById("fundCode").innerText = localInfo.c;
    document.getElementById("latestNav").innerText = localInfo.v ? "₹" + parseFloat(localInfo.v).toFixed(2) : "Fetching...";
    document.getElementById("navDate").innerText = localInfo.d || "Updating...";
    document.getElementById("fundAum").innerText = localInfo.a || "As per Factsheet";
  } else {
    document.getElementById("fundName").innerText = "Loading fund details...";
  }

  try {
    let json = null;
    const cachedRaw = localStorage.getItem(CACHE_PREFIX + code);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (Date.now() - cached.ts < CACHE_TTL) json = cached.payload;
    }

    if (!json) {
      json = await fetchWithRetry(API_BASE + "/" + code);
      try {
        localStorage.setItem(CACHE_PREFIX + code, JSON.stringify({ ts: Date.now(), payload: json }));
      } catch (e) {}
    }

    if (!json.data || json.data.length === 0) return;

    const history = json.data;
    const latest = parseFloat(history[0].nav);
    const meta = json.meta;

    document.getElementById("fundCategory").innerText = meta.scheme_category || "Mutual Fund";
    document.getElementById("fundName").innerText = meta.scheme_name;
    document.getElementById("fundCode").innerText = code;
    document.getElementById("fundHouse").innerText = meta.fund_house;
    document.getElementById("navDate").innerText = history[0].date;
    document.getElementById("latestNav").innerText = "₹" + latest.toFixed(2);
    if (!localInfo) document.getElementById("fundAum").innerText = "As per Factsheet";
    document.getElementById("fundExpense").innerText = meta.scheme_name?.toLowerCase().includes("direct")
      ? "Direct Plan (Low TER)"
      : "Regular Plan";

    document.getElementById("ret1y").innerText = calculateCAGR(latest, parseFloat(history[250]?.nav), 1);
    if (document.getElementById("ret3y")) {
      document.getElementById("ret3y").innerText = calculateCAGR(latest, parseFloat(history[750]?.nav), 3);
    }
    document.getElementById("ret5y").innerText = calculateCAGR(latest, parseFloat(history[1250]?.nav), 5);

    if (document.getElementById("retMax")) {
      const oldestEntry = history[history.length - 1];
      const totalYears = getMaxYears(history[0].date, oldestEntry.date);
      document.getElementById("retMax").innerText = calculateCAGR(latest, parseFloat(oldestEntry.nav), totalYears);
    }
  } catch (err) {
    if (!localInfo) document.getElementById("fundName").innerText = "Unable to load fund data. Please try again.";
  }
}

// 5. SIP और Lumpsum कैलकुलेटर
let calcMode = "sip";
function calculateWealth() {
  const amt = parseFloat(document.getElementById("calcAmount")?.value) || 0;
  const rate = (parseFloat(document.getElementById("calcRate")?.value) || 0) / 100;
  const yrs = parseFloat(document.getElementById("calcYears")?.value) || 0;

  let invested = 0, total = 0;
  if (calcMode === "sip") {
    const months = yrs * 12;
    const mRate = rate / 12;
    invested = amt * months;
    total = mRate > 0 ? amt * ((Math.pow(1 + mRate, months) - 1) / mRate) * (1 + mRate) : invested;
  } else {
    invested = amt;
    total = amt * Math.pow(1 + rate, yrs);
  }

  const fmt = (val) => "₹" + Math.round(val).toLocaleString("en-IN");
  if (document.getElementById("resInvested")) document.getElementById("resInvested").innerText = fmt(invested);
  if (document.getElementById("resGains")) document.getElementById("resGains").innerText = fmt(total - invested);
  if (document.getElementById("resTotal")) document.getElementById("resTotal").innerText = fmt(total);
}

const tabSip = document.getElementById("tabSip");
const tabLumpsum = document.getElementById("tabLumpsum");

if (tabSip && tabLumpsum) {
  tabSip.addEventListener("click", (e) => {
    calcMode = "sip";
    e.target.classList.add("active");
    tabLumpsum.classList.remove("active");
    document.getElementById("amountLabel").innerText = "Monthly Investment (₹)";
    calculateWealth();
  });

  tabLumpsum.addEventListener("click", (e) => {
    calcMode = "lumpsum";
    e.target.classList.add("active");
    tabSip.classList.remove("active");
    document.getElementById("amountLabel").innerText = "One-Time Lumpsum Amount (₹)";
    calculateWealth();
  });
}

["calcAmount", "calcRate", "calcYears"].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("input", calculateWealth);
});

initNavExplorer();
calculateWealth();
