// ==================== 0. TAB SWITCHING (HOME / LIVE MF / NFO / NCD / CALCULATORS) ====================
function switchSection(tabName) {
  const sections = ["home", "mf", "nfo", "ncd", "calc"];
  sections.forEach(sec => {
    const el = document.getElementById("section-" + sec);
    const tab = document.getElementById("tab-" + sec);
    if (el) el.style.display = "none";
    if (tab) tab.classList.remove("active");
  });

  const activeSection = document.getElementById("section-" + tabName);
  const activeTab = document.getElementById("tab-" + tabName);
  if (activeSection) activeSection.style.display = "block";
  if (activeTab) activeTab.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==========================================
// 1. CACHE & API CONFIGURATION
// ==========================================
const WHATSAPP_NUMBER = "919608888804";
const ARN_NUMBER = "ARN-12345";
const CONTACT_EMAIL = "vijay14kumar@gmail.com";
const MF_HOST = ["https:/", "api.mfapi.in", "mf"].join("/");
const WA_HOST = ["https:/", "wa.me"].join("/");

let allSchemes = [];
let localNavMap = {};
let schemeCache = {};
let currentNavHistory = [];
let displayedNFOList = [];

// ==================== 1. INITIALIZE SEARCH ====================
async function initMutualFunds() {
  const statusEl = document.getElementById("search-status");

  if (statusEl) {
    statusEl.textContent = "⏳ Loading All India Mutual Fund Schemes...";
    statusEl.style.color = "#d97706";
  }

  await loadLocalBackupJson();

  if (allSchemes.length > 0) {
    if (statusEl) {
      statusEl.textContent = `✓ Live Search Ready! (${allSchemes.length.toLocaleString()} Schemes) Type the fund name.`;
      statusEl.style.color = "#059669";
    }
    return;
  }

  try {
    const saved = localStorage.getItem("vw_master_schemes_v5");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Date.now() - parsed.time < 12 * 3600 * 1000 && parsed.data.length > 5000) {
        mergeSchemeLists(parsed.data);
        if (statusEl) {
          statusEl.textContent = `✓ Live Search Ready! (${allSchemes.length.toLocaleString()} Schemes) Type the fund name.`;
          statusEl.style.color = "#059669";
        }
        return;
      }
    }
  } catch (e) {}

  for (let i = 1; i <= 2; i++) {
    try {
      const res = await fetch(MF_HOST);
      if (!res.ok) throw new Error("Fetch failed");
      const data = await res.json();
      if (Array.isArray(data) && data.length > 5000) {
        mergeSchemeLists(data);
        if (statusEl) {
          statusEl.textContent = `✓ Live Search Ready! (${allSchemes.length.toLocaleString()} Schemes) Type the fund name.`;
          statusEl.style.color = "#059669";
        }
        try {
          localStorage.setItem("vw_master_schemes_v5", JSON.stringify({ time: Date.now(), data }));
        } catch (e) {}
        return;
      }
    } catch (e) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  if (statusEl) {
    statusEl.textContent = "✓ Live Search Ready! Type the fund name.";
    statusEl.style.color = "#059669";
  }
}

async function loadLocalBackupJson() {
  try {
    const res = await fetch("./nav_data.json?v=" + new Date().toISOString().slice(0, 10));
    if (!res.ok) return;
    const json = await res.json();
    if (!json) return;

    const existingCodes = new Set(allSchemes.map(s => String(s.schemeCode)));

    if (Array.isArray(json)) {
      json.forEach(item => {
        const code = String(item.c || item.schemeCode || item.code || item.scheme_code || "");
        const name = item.n || item.schemeName || item.scheme_name || (item.meta && item.meta.scheme_name);
        if (code) {
          localNavMap[code] = item;
          if (name && !existingCodes.has(code)) {
            existingCodes.add(code);
            allSchemes.push({ schemeCode: code, schemeName: name });
          }
        }
      });
    } else if (typeof json === "object") {
      const source = json.schemes || json.data || json;
      Object.keys(source).forEach(k => {
        const val = source[k];
        const code = String(val.c || val.schemeCode || val.code || k);
        const name = val.n || val.schemeName || val.scheme_name || (val.meta && val.meta.scheme_name);
        localNavMap[code] = val;
        if (name && !existingCodes.has(code)) {
          existingCodes.add(code);
          allSchemes.push({ schemeCode: code, schemeName: name });
        }
      });
    }
  } catch (e) {
    console.warn("Local nav_data.json load error:", e);
  }
}

function mergeSchemeLists(apiList) {
  const existingCodes = new Set(allSchemes.map(s => String(s.schemeCode)));
  for (const item of apiList) {
    const code = String(item.c || item.schemeCode);
    const name = item.n || item.schemeName;
    if (!existingCodes.has(code) && name) {
      existingCodes.add(code);
      allSchemes.push({ schemeCode: code, schemeName: name });
    }
  }
}

// ==================== 2. SEARCH LOGIC ====================
let searchTimeout = null;
const searchInput = document.getElementById("fund-search");
const dropdown = document.getElementById("search-results");

if (searchInput && dropdown) {
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimeout);
    const query = searchInput.value.trim();

    if (query.length < 2) {
      dropdown.style.display = "none";
      return;
    }

    const words = query.toLowerCase().split(/\s+/);

    if (allSchemes.length > 0) {
      const matches = allSchemes
        .filter(s => words.every(w => s.schemeName.toLowerCase().includes(w)))
        .slice(0, 60);
      renderSearchDropdown(matches);
      return;
    }

    dropdown.innerHTML = `<div class="search-item">🔍 Searching "${query}"...</div>`;
    dropdown.style.display = "block";

    searchTimeout = setTimeout(async () => {
      try {
        const res = await fetch(`${MF_HOST}/search?q=${encodeURIComponent(query)}`);
        let apiMatches = await res.json();
        if ((!apiMatches || apiMatches.length === 0) && words.length > 1) {
          const res2 = await fetch(`${MF_HOST}/search?q=${encodeURIComponent(words[0])}`);
          const broad = await res2.json();
          apiMatches = broad.filter(s => words.every(w => s.schemeName.toLowerCase().includes(w)));
        }
        renderSearchDropdown((apiMatches || []).slice(0, 60));
      } catch (err) {
        dropdown.innerHTML = `<div class="search-item">⚠ Server is slightly slow, please try again in 2 seconds</div>`;
      }
    }, 250);
  });
}

function renderSearchDropdown(list) {
  if (!dropdown) return;
  if (!list || list.length === 0) {
    dropdown.innerHTML = `<div class="search-item">No scheme found — please check the spelling</div>`;
  } else {
    dropdown.innerHTML = list
      .map(m => `<div class="search-item" onclick="selectScheme('${m.schemeCode}')">${m.schemeName}</div>`)
      .join("");
  }
  dropdown.style.display = "block";
}

document.addEventListener("click", (e) => {
  if (dropdown && !e.target.closest(".search-wrapper")) dropdown.style.display = "none";
});

function selectScheme(code) {
  if (dropdown) dropdown.style.display = "none";
  if (searchInput) searchInput.value = "";
  loadSchemeDetails(code);
}

function selectQuickFund(code) {
  loadSchemeDetails(code);
}

// ==================== 3. LOAD SCHEME DETAILS ====================
async function loadSchemeDetails(code) {
  code = String(code);

  const reportBox = document.getElementById("scheme-report-area");
  if (reportBox) reportBox.style.display = "block";

  if (schemeCache[code]) {
    applySchemeData(schemeCache[code]);
    return;
  }

  const matchedScheme = allSchemes.find(s => String(s.schemeCode) === code);
  document.getElementById("scheme-name").textContent = matchedScheme ? matchedScheme.schemeName : "Loading scheme data...";
  document.getElementById("latest-nav").textContent = "Loading…";

  if (localNavMap[code] && Array.isArray(localNavMap[code].data) && localNavMap[code].data.length > 5) {
    schemeCache[code] = localNavMap[code];
    applySchemeData(localNavMap[code]);
    return;
  }

  const fallbackTimer = setTimeout(() => {
    if (localNavMap[code]) {
      const item = localNavMap[code];
      const navVal = parseFloat(item.v || item.nav || item.latest_nav || (item.data && item.data[0] && item.data[0].nav));
      const navDate = item.d || item.date || item.nav_date || (item.data && item.data[0] && item.data[0].date) || "Latest AMFI";
      const sCat = item.category || item.scheme_category || (item.meta && item.meta.scheme_category) || "Mutual Fund";
      const sAmc = item.amc || item.fund_house || (item.meta && item.meta.fund_house) || "AMFI Verified";

      if (!isNaN(navVal)) {
        document.getElementById("scheme-meta").textContent = `${sCat} · ${sAmc}`;
        document.getElementById("latest-nav").textContent = `₹${navVal.toFixed(4)}`;
        document.getElementById("nav-date").textContent = `As on ${navDate}`;
      }
    }
  }, 3500);

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      const res = await fetch(`${MF_HOST}/${code}`, { signal: controller.signal });
      clearTimeout(timer);

      if (!res.ok) throw new Error("Server busy");
      const json = await res.json();
      clearTimeout(fallbackTimer);

      if (!json || !json.data || json.data.length === 0) return;

      schemeCache[code] = json;
      applySchemeData(json);
      return;
    } catch (e) {
      if (attempt < 3) {
        await new Promise(r => setTimeout(r, 1500));
      } else {
        clearTimeout(fallbackTimer);
        if (!localNavMap[code]) {
          document.getElementById("latest-nav").textContent = "Slow API";
          document.getElementById("nav-date").textContent = "Click fund again to retry";
        }
      }
    }
  }
}

function applySchemeData(json) {
  const meta = json.meta || {};
  document.getElementById("scheme-name").textContent = meta.scheme_name || json.schemeName || json.n || "Mutual Fund Scheme";
  document.getElementById("scheme-meta").textContent = `${meta.scheme_category || "Mutual Fund"} · ${meta.fund_house || "AMFI Verified"}`;

  currentNavHistory = json.data
    .map(d => {
      const [dd, mm, yyyy] = d.date.split("-");
      return {
        dateStr: d.date,
        dateObj: new Date(`${yyyy}-${mm}-${dd}`),
        nav: parseFloat(d.nav)
      };
    })
    .filter(d => !isNaN(d.nav))
    .reverse();

  document.querySelectorAll(".range-btn[data-range]").forEach(b => b.classList.remove("active"));
  const defaultBtn = document.querySelector('.range-btn[data-range="1Y"]');
  if (defaultBtn) defaultBtn.classList.add("active");

  calculateMetrics();
  renderSvgGraph("1Y");
}

function getNavDaysAgo(days) {
  const latest = currentNavHistory[currentNavHistory.length - 1];
  const targetTime = latest.dateObj.getTime() - days * 24 * 60 * 60 * 1000;
  let closest = currentNavHistory[0];
  for (let item of currentNavHistory) {
    if (item.dateObj.getTime() <= targetTime) closest = item;
    else break;
  }
  return closest;
}

function formatPct(val) {
  if (val === null || isNaN(val)) return "—";
  const sign = val >= 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

function calculateMetrics() {
  const latest = currentNavHistory[currentNavHistory.length - 1];
  const first = currentNavHistory[0];

  document.getElementById("latest-nav").textContent = `₹${latest.nav.toFixed(4)}`;
  document.getElementById("nav-date").textContent = `As on ${latest.dateStr}`;
  document.getElementById("inception-date").textContent = `Since ${first.dateStr}`;

  const oneYearAgoTime = latest.dateObj.getTime() - 365 * 24 * 60 * 60 * 1000;
  const last1YData = currentNavHistory.filter(d => d.dateObj.getTime() >= oneYearAgoTime);
  const navs1Y = last1YData.map(d => d.nav);
  document.getElementById("week-52-range").textContent = `₹${Math.min(...navs1Y).toFixed(2)} / ₹${Math.max(...navs1Y).toFixed(2)}`;

  const calcAbs = (days) => {
    const old = getNavDaysAgo(days);
    if (latest.dateObj.getTime() - old.dateObj.getTime() < days * 0.8 * 86400000) return null;
    return ((latest.nav - old.nav) / old.nav) * 100;
  };

  const calcCagr = (years) => {
    const days = years * 365.25;
    const old = getNavDaysAgo(days);
    const actualYears = (latest.dateObj - old.dateObj) / (365.25 * 86400000);
    if (actualYears < years * 0.85) return null;
    return (Math.pow(latest.nav / old.nav, 1 / actualYears) - 1) * 100;
  };

  const r1m = calcAbs(30), r3m = calcAbs(90), r6m = calcAbs(180), r1y = calcAbs(365);
  const r3y = calcCagr(3), r5y = calcCagr(5);

  const totalYears = (latest.dateObj - first.dateObj) / (365.25 * 86400000);
  const rMax = totalYears >= 1
    ? (Math.pow(latest.nav / first.nav, 1 / totalYears) - 1) * 100
    : ((latest.nav - first.nav) / first.nav) * 100;

  document.getElementById("top-1y-return").textContent = formatPct(r1y);
  document.getElementById("return-max").textContent = `${formatPct(rMax)} ${totalYears >= 1 ? "CAGR" : ""}`;

  document.getElementById("ret-1m").textContent = formatPct(r1m);
  document.getElementById("ret-3m").textContent = formatPct(r3m);
  document.getElementById("ret-6m").textContent = formatPct(r6m);
  document.getElementById("ret-1y").textContent = formatPct(r1y);
  document.getElementById("ret-3y").textContent = formatPct(r3y);
  document.getElementById("ret-5y").textContent = formatPct(r5y);

  const setLump = (id, ret, isCagr, yrs) => {
    const el = document.getElementById(id);
    if (ret === null) { el.textContent = "—"; return; }
    const val = isCagr ? 100000 * Math.pow(1 + ret / 100, yrs) : 100000 * (1 + ret / 100);
    el.textContent = `₹${Math.round(val).toLocaleString("en-IN")}`;
  };
  setLump("lump-1y", r1y, false, 1);
  setLump("lump-3y", r3y, true, 3);
  setLump("lump-5y", r5y, true, 5);
}

// ==================== 4. INTERACTIVE SVG GRAPH ====================
document.querySelectorAll(".range-btn[data-range]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".range-btn[data-range]").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderSvgGraph(btn.dataset.range);
  });
});

function renderSvgGraph(range) {
  const container = document.getElementById("svg-chart-box");
  const labelEl = document.getElementById("chart-range-label");
  if (!container || currentNavHistory.length === 0) return;

  const latest = currentNavHistory[currentNavHistory.length - 1];
  let days = 365;
  let titleText = "NAV Growth Graph (1 Year)";
  if (range === "3Y") { days = 365 * 3; titleText = "NAV Growth Graph (3 Years)"; }
  if (range === "5Y") { days = 365 * 5; titleText = "NAV Growth Graph (5 Years)"; }
  if (range === "MAX") { days = 365 * 50; titleText = "NAV Growth Graph (Since Inception)"; }

  const cutoff = latest.dateObj.getTime() - days * 86400000;
  let data = range === "MAX"
    ? currentNavHistory
    : currentNavHistory.filter(d => d.dateObj.getTime() >= cutoff);

  if (data.length < 2) data = currentNavHistory;

  if (data.length > 140) {
    const step = Math.ceil(data.length / 140);
    data = data.filter((_, idx) => idx % step === 0 || idx === data.length - 1);
  }

  const startItem = data[0];
  const endItem = data[data.length - 1];
  const periodChange = ((endItem.nav - startItem.nav) / startItem.nav) * 100;
  const sign = periodChange >= 0 ? "+" : "";
  labelEl.innerHTML = `${titleText} &nbsp;•&nbsp; <span style="color:${periodChange >= 0 ? '#059669' : '#dc2626'}">${sign}${periodChange.toFixed(2)}%</span>`;

  const W = 900, H = 250;
  const padL = 58, padR = 18, padT = 18, padB = 32;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const navs = data.map(d => d.nav);
  const minNav = Math.min(...navs);
  const maxNav = Math.max(...navs);
  const span = (maxNav - minNav) || 1;

  const points = data.map((d, i) => {
    const x = padL + (i / (data.length - 1)) * chartW;
    const y = padT + chartH - ((d.nav - minNav) / span) * chartH;
    return { x, y, nav: d.nav, date: d.dateStr };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${padT + chartH} L${points[0].x.toFixed(1)},${padT + chartH} Z`;

  const midNav = (minNav + maxNav) / 2;
  const midIdx = Math.floor(data.length / 2);

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%; height:100%; display:block; overflow:visible;">
      <defs>
        <linearGradient id="vwGoldGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#d4af37" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#0a192f" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="#e2e8f0" stroke-dasharray="4"/>
      <line x1="${padL}" y1="${padT + chartH / 2}" x2="${W - padR}" y2="${padT + chartH / 2}" stroke="#e2e8f0" stroke-dasharray="4"/>
      <line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="#cbd5e1"/>

      <text x="${padL - 8}" y="${padT + 4}" text-anchor="end" font-size="11" fill="#64748b">₹${maxNav.toFixed(1)}</text>
      <text x="${padL - 8}" y="${padT + chartH / 2 + 4}" text-anchor="end" font-size="11" fill="#64748b">₹${midNav.toFixed(1)}</text>
      <text x="${padL - 8}" y="${padT + chartH}" text-anchor="end" font-size="11" fill="#64748b">₹${minNav.toFixed(1)}</text>

      <text x="${padL}" y="${H - 8}" text-anchor="start" font-size="11" fill="#64748b">${startItem.dateStr}</text>
      <text x="${padL + chartW / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#64748b">${data[midIdx].dateStr}</text>
      <text x="${W - padR}" y="${H - 8}" text-anchor="end" font-size="11" fill="#64748b">${endItem.dateStr}</text>

      <path d="${areaPath}" fill="url(#vwGoldGrad)"/>
      <path d="${linePath}" fill="none" stroke="#0a192f" stroke-width="2.6" stroke-linejoin="round"/>
      <circle cx="${points[points.length - 1].x}" cy="${points[points.length - 1].y}" r="4.5" fill="#d4af37" stroke="#0a192f" stroke-width="2"/>
    </svg>
  `;
}

// Helper: Draw Brand Shield Crest Logo directly onto any Canvas (Never fails CORS)
function drawBrandShieldOnCanvas(ctx, x, y, size) {
  const s = size / 8
