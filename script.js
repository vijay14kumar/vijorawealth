// =========================================================
// VIJORA WEALTH - COMPLETE FINAL SCRIPT.JS
// 1. Fast MF NAV (/latest + Background History + Auto-Retry + Cache)
// 2. Strict Live NFOs (nfos.json) & Live NCDs (ncds.json)
// 3. SIP, Lumpsum & Goal Calculator + WhatsApp & JPG Share
// =========================================================

const CONFIG = {
  ARN_NUMBER: "ARN-315238",        // Apna ARN number yahan check karein
  WHATSAPP_NUMBER: "919876543210", // Apna WhatsApp number (91 ke saath) yahan daalein
  MFAPI_BASE: "https://mfapi.in",
  CACHE_TTL_MS: 24 * 60 * 60 * 1000 // 24 hours cache for scheme list
};

let allSchemesCache = [];
let currentSchemeData = null;
let currentSchemeCode = null;
let currentChartRange = "MAX";
let calcMode = "sip";

// 1. TAB NAVIGATION
function switchSection(sectionName) {
  const sections = ["mf", "nfo", "ncd", "calc"];
  sections.forEach((sec) => {
    const el = document.getElementById(`${sec}-section`);
    const btn = document.getElementById(`tab-${sec}`);
    if (el) el.style.display = sec === sectionName ? "block" : "none";
    if (btn) {
      btn.style.background = sec === sectionName ? "#facc15" : "#1e293b";
      btn.style.color = sec === sectionName ? "#0f172a" : "#f8fafc";
    }
  });
}

// 2. FETCH WITH AUTO-RETRY HELPER
async function fetchWithRetry(url, retries = 3, delayMs = 800) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, delayMs * attempt));
    }
  }
}

// 3. STRICT DATE & STATUS HELPERS FOR JSON FEEDS
function parseIssueDate(dateStr) {
  if (!dateStr || dateStr === "—" || dateStr === "-") return null;
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) return null;
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

function getDynamicIssueStatus(openStr, closeStr, defaultLabel = "● Live") {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const openDt = parseIssueDate(openStr);
  const closeDt = parseIssueDate(closeStr);

  if (closeDt && closeDt < today) {
    return { text: "Closed", color: "#ef4444", bg: "rgba(239, 68, 68, 0.15)", isExpired: true };
  }
  if (closeDt && closeDt.getTime() === today.getTime()) {
    return { text: "🔥 Closing Today", color: "#f97316", bg: "rgba(249, 115, 22, 0.15)", isExpired: false };
  }
  if (openDt && openDt > today) {
    return { text: "⏳ Upcoming", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.15)", isExpired: false };
  }
  return { text: defaultLabel, color: "#22c55e", bg: "rgba(34, 197, 94, 0.15)", isExpired: false };
}

function escapeJsString(str) {
  return String(str || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/"/g, "&quot;");
}

// 4. LOAD NFOs STRICTLY FROM nfos.json
async function loadNFOs() {
  const nfoGrid = document.getElementById("nfo-grid");
  const updatedBadge = document.getElementById("nfo-last-updated");
  if (!nfoGrid) return;

  try {
    const response = await fetch(`nfos.json?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    const rawList = Array.isArray(data) ? data : (Array.isArray(data.nfos) ? data.nfos : []);

    if (updatedBadge && data.updatedAt) {
      updatedBadge.textContent = `Last Updated: ${data.updatedAt}`;
    }

    const activeNFOs = rawList.filter((item) => {
      const openDate = item.openDate || item.open_date || item.launchDate;
      const closeDate = item.closeDate || item.close_date || item.closureDate;
      return !getDynamicIssueStatus(openDate, closeDate).isExpired;
    });

    if (activeNFOs.length === 0) {
      nfoGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 30px; background: rgba(255,255,255,0.04); border-radius: 12px; border: 1px solid rgba(255,255,255,0.1);">
          <p style="margin: 0; color: #cbd5e1; font-size: 1rem;">Abhi koi active NFO open nahi hai.</p>
          <p style="margin: 6px 0 0; color: #94a3b8; font-size: 0.85rem;">Naye AMFI NFO launch hote hi yahan automatically update ho jayenge.</p>
        </div>
      `;
      return;
    }

    nfoGrid.innerHTML = activeNFOs.map((nfo) => {
      const name = nfo.name || nfo.schemeName || "Mutual Fund NFO";
      const amc = nfo.amc || nfo.fundHouse || "Mutual Fund";
      const category = nfo.category || "Open-Ended Scheme";
      const openDate = nfo.openDate || nfo.open_date || "—";
      const closeDate = nfo.closeDate || nfo.close_date || "—";
      const allotmentDate = nfo.allotmentDate || nfo.allotment_date || "—";
      const minInvest = nfo.minInvest || nfo.minAmount || "₹500 / ₹5,000";

      const statusInfo = getDynamicIssueStatus(openDate, closeDate, "● Live NFO");
      const safeName = escapeJsString(name);

      return `
        <div style="background: #1e293b; border: 1px solid rgba(250, 204, 21, 0.25); border-radius: 14px; padding: 20px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px;">
          <div>
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px;">
              <span style="font-size: 0.78rem; font-weight: 600; color: #facc15; text-transform: uppercase; letter-spacing: 0.5px;">
                ${amc}
              </span>
              <span style="font-size: 0.78rem; font-weight: 700; color: ${statusInfo.color}; background: ${statusInfo.bg}; padding: 4px 10px; border-radius: 20px;">
                ${statusInfo.text}
              </span>
            </div>
            <h3 style="margin: 0 0 6px; font-size: 1.1rem; color: #f8fafc; line-height: 1.4;">${name}</h3>
            <p style="margin: 0; font-size: 0.85rem; color: #94a3b8;">${category}</p>
          </div>

          <div style="background: rgba(15, 23, 42, 0.6); border-radius: 10px; padding: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 0.85rem;">
            <div>
              <span style="color: #94a3b8; display: block; font-size: 0.75rem;">Open Date</span>
              <strong style="color: #f1f5f9;">${openDate}</strong>
            </div>
            <div>
              <span style="color: #94a3b8; display: block; font-size: 0.75rem;">Close Date</span>
              <strong style="color: #facc15;">${closeDate}</strong>
            </div>
            <div>
              <span style="color: #94a3b8; display: block; font-size: 0.75rem;">Allotment Date</span>
              <strong style="color: #f1f5f9;">${allotmentDate}</strong>
            </div>
            <div>
              <span style="color: #94a3b8; display: block; font-size: 0.75rem;">Min. Investment</span>
              <strong style="color: #22c55e;">${minInvest}</strong>
            </div>
          </div>

          <button onclick="inquireProduct('NFO: ${safeName}')" style="width: 100%; padding: 11px; border: none; border-radius: 8px; background: #facc15; color: #0f172a; font-weight: 700; cursor: pointer; font-size: 0.92rem;">
            Apply / Inquire Now
          </button>
        </div>
      `;
    }).join("");
  } catch (error) {
    console.error("Error loading nfos.json:", error);
    nfoGrid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 24px; color: #fca5a5;">Live NFO data load nahi ho paya. Kripya page refresh karein.</div>`;
  }
}

// 5. LOAD NCDs STRICTLY FROM ncds.json
async function loadNCDs() {
  const ncdGrid = document.getElementById("ncd-grid");
  const updatedBadge = document.getElementById("ncd-last-updated");
  if (!ncdGrid) return;

  try {
    const response = await fetch(`ncds.json?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    const rawList = Array.isArray(data) ? data : (Array.isArray(data.ncds) ? data.ncds : []);

    if (updatedBadge) {
      updatedBadge.textContent = data.updatedAt ? `Last Updated: ${data.updatedAt}` : "Live NCD Feed";
    }

    const activeNCDs = rawList.filter((item) => {
      const openDate = item.openDate || item.open_date;
      const closeDate = item.closeDate || item.close_date;
      return !getDynamicIssueStatus(openDate, closeDate).isExpired;
    });

    if (activeNCDs.length === 0) {
      ncdGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 30px; background: rgba(255,255,255,0.04); border-radius: 12px; border: 1px solid rgba(255,255,255,0.1);">
          <p style="margin: 0; color: #cbd5e1; font-size: 1rem;">Abhi koi active NCD issue open nahi hai.</p>
          <p style="margin: 6px 0 0; color: #94a3b8; font-size: 0.85rem;">Naye NCD issues aate hi yahan update kar diye jayenge.</p>
        </div>
      `;
      return;
    }

    ncdGrid.innerHTML = activeNCDs.map((ncd) => {
      const issuer = ncd.issuer || ncd.company || ncd.name || "Corporate NCD";
      const rating = ncd.rating || ncd.creditRating || "Rated Issue";
      const interestRate = ncd.interestRate || ncd.coupon || ncd.yield || "—";
      const tenure = ncd.tenure || ncd.duration || "—";
      const openDate = ncd.openDate || ncd.open_date || "—";
      const closeDate = ncd.closeDate || ncd.close_date || "—";
      const minInvest = ncd.minInvest || ncd.minAmount || "₹10,000";

      const statusInfo = getDynamicIssueStatus(openDate, closeDate, "● Live NCD");
      const safeName = escapeJsString(issuer);

      return `
        <div style="background: #1e293b; border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 14px; padding: 20px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px;">
          <div>
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px;">
              <span style="font-size: 0.78rem; font-weight: 700; color: #38bdf8; background: rgba(56, 189, 248, 0.12); padding: 4px 10px; border-radius: 6px;">
                ${rating}
              </span>
              <span style="font-size: 0.78rem; font-weight: 700; color: ${statusInfo.color}; background: ${statusInfo.bg}; padding: 4px 10px; border-radius: 20px;">
                ${statusInfo.text}
              </span>
            </div>
            <h3 style="margin: 0 0 6px; font-size: 1.1rem; color: #f8fafc; line-height: 1.4;">${issuer}</h3>
            <p style="margin: 0; font-size: 0.88rem; color: #22c55e; font-weight: 600;">Effective Yield / Coupon: ${interestRate}</p>
          </div>

          <div style="background: rgba(15, 23, 42, 0.6); border-radius: 10px; padding: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 0.85rem;">
            <div>
              <span style="color: #94a3b8; display: block; font-size: 0.75rem;">Open Date</span>
              <strong style="color: #f1f5f9;">${openDate}</strong>
            </div>
            <div>
              <span style="color: #94a3b8; display: block; font-size: 0.75rem;">Close Date</span>
              <strong style="color: #38bdf8;">${closeDate}</strong>
            </div>
            <div>
              <span style="color: #94a3b8; display: block; font-size: 0.75rem;">Tenure</span>
              <strong style="color: #f1f5f9;">${tenure}</strong>
            </div>
            <div>
              <span style="color: #94a3b8; display: block; font-size: 0.75rem;">Min. Investment</span>
              <strong style="color: #22c55e;">${minInvest}</strong>
            </div>
          </div>

          <button onclick="inquireProduct('NCD: ${safeName}')" style="width: 100%; padding: 11px; border: none; border-radius: 8px; background: #38bdf8; color: #0f172a; font-weight: 700; cursor: pointer; font-size: 0.92rem;">
            Apply / Inquire Now
          </button>
        </div>
      `;
    }).join("");
  } catch (error) {
    console.error("Error loading ncds.json:", error);
    ncdGrid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 24px; color: #fca5a5;">Live NCD data load nahi ho paya. Kripya page refresh karein.</div>`;
  }
}

// 6. MUTUAL FUND SCHEME CACHE & MULTI-WORD SEARCH
async function loadSchemesDirectory() {
  const statusBadge = document.getElementById("mf-status-badge");
  try {
    const cachedRaw = localStorage.getItem("vw_mf_schemes_v1");
    const cachedTime = localStorage.getItem("vw_mf_schemes_time_v1");

    if (cachedRaw && cachedTime && (Date.now() - parseInt(cachedTime, 10) < CONFIG.CACHE_TTL_MS)) {
      allSchemesCache = JSON.parse(cachedRaw);
      if (statusBadge) statusBadge.textContent = `● All ${allSchemesCache.length.toLocaleString("en-IN")} Schemes Ready! Fund ka naam type karein.`;
      return;
    }

    const data = await fetchWithRetry(CONFIG.MFAPI_BASE, 3, 700);
    if (Array.isArray(data) && data.length > 0) {
      allSchemesCache = data;
      try {
        localStorage.setItem("vw_mf_schemes_v1", JSON.stringify(data));
        localStorage.setItem("vw_mf_schemes_time_v1", String(Date.now()));
      } catch (storageErr) {
        console.warn("LocalStorage full, running in memory cache.");
      }
      if (statusBadge) statusBadge.textContent = `● All ${allSchemesCache.length.toLocaleString("en-IN")} Schemes Ready! Fund ka naam type karein.`;
    }
  } catch (err) {
    if (statusBadge) {
      statusBadge.style.color = "#f97316";
      statusBadge.textContent = "● Live Search Mode Ready";
    }
  }
}

let searchTimeout = null;
function handleMfSearch(event) {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => triggerMfSearch(), 250);
}

async function triggerMfSearch() {
  const query = document.getElementById("mf-search-input").value.trim().toLowerCase();
  const resultsBox = document.getElementById("mf-search-results");
  if (query.length < 3) {
    resultsBox.style.display = "none";
    return;
  }

  resultsBox.style.display = "block";
  resultsBox.innerHTML = `<div style="padding: 12px; color: #94a3b8;">Searching schemes...</div>`;

  try {
    if (allSchemesCache.length === 0) {
      allSchemesCache = await fetchWithRetry(CONFIG.MFAPI_BASE, 3, 700);
    }

    const words = query.split(/\s+/);
    const matches = allSchemesCache
      .filter((s) => words.every((w) => s.schemeName.toLowerCase().includes(w)))
      .slice(0, 25);

    if (matches.length === 0) {
      resultsBox.innerHTML = `<div style="padding: 12px; color: #fca5a5;">Koi matching scheme nahi mili.</div>`;
      return;
    }

    resultsBox.innerHTML = matches.map((m) => `
      <div onclick="selectScheme(${m.schemeCode})" style="padding: 10px 14px; border-bottom: 1px solid #1e293b; cursor: pointer; color: #f8fafc; font-size: 0.92rem;" onmouseover="this.style.background='#1e293b'" onmouseout="this.style.background='transparent'">
        ${m.schemeName}
      </div>
    `).join("");
  } catch (err) {
    resultsBox.innerHTML = `<div style="padding: 12px; color: #fca5a5;">API busy hai, kripya dubara search karein.</div>`;
  }
}

// 7. FAST LATEST NAV + BACKGROUND FULL HISTORY & CHART
async function selectScheme(schemeCode) {
  currentSchemeCode = schemeCode;
  const resultsBox = document.getElementById("mf-search-results");
  const detailsCard = document.getElementById("mf-details-card");
  const historyStatus = document.getElementById("history-load-status");

  resultsBox.style.display = "none";
  detailsCard.style.display = "block";

  document.getElementById("selected-fund-name").textContent = "Fetching latest NAV...";
  document.getElementById("selected-fund-nav").textContent = "₹0.00";
  document.getElementById("ret-1y").textContent = "—";
  document.getElementById("ret-3y").textContent = "—";
  document.getElementById("ret-5y").textContent = "—";
  document.getElementById("nav-chart-container").innerHTML = `<p style="color:#94a3b8; text-align:center; padding-top:60px;">Loading performance chart...</p>`;
  if (historyStatus) historyStatus.textContent = "Loading history...";

  try {
    // Step A: Fast /latest endpoint first
    const latestJson = await fetchWithRetry(`${CONFIG.MFAPI_BASE}/${schemeCode}/latest`, 3, 600);
    if (currentSchemeCode !== schemeCode) return;

    const meta = latestJson.meta || {};
    const latestEntry = (latestJson.data && latestJson.data[0]) ? latestJson.data[0] : { nav: "0", date: "—" };
    const formattedNav = parseFloat(latestEntry.nav || 0).toFixed(2);

    document.getElementById("fund-category-badge").textContent = meta.scheme_category || "Mutual Fund";
    document.getElementById("selected-fund-name").textContent = meta.scheme_name || "Mutual Fund Scheme";
    document.getElementById("selected-fund-amc").textContent = meta.fund_house || "";
    document.getElementById("selected-fund-isin").textContent = meta.isin_growth ? `ISIN: ${meta.isin_growth}` : "";
    document.getElementById("selected-fund-nav").textContent = `₹${formattedNav}`;
    document.getElementById("selected-fund-date").textContent = `As on ${latestEntry.date}`;
    document.getElementById("fund-type-val").textContent = meta.scheme_type || "Open Ended";

    // Step B: Background full history fetch for returns & chart
    const fullJson = await fetchWithRetry(`${CONFIG.MFAPI_BASE}/${schemeCode}`, 3, 900);
    if (currentSchemeCode !== schemeCode) return;

    currentSchemeData = fullJson;
    const navList = fullJson.data || [];
    if (historyStatus) historyStatus.textContent = `${navList.length} NAV data points`;

    calculateFundReturns(navList);
    updateChartRange(currentChartRange);
  } catch (e) {
    if (currentSchemeCode !== schemeCode) return;
    document.getElementById("selected-fund-name").innerHTML = `Slow API response. <span onclick="selectScheme(${schemeCode})" style="color:#facc15; text-decoration:underline; cursor:pointer;">Click here to retry</span>`;
    if (historyStatus) historyStatus.textContent = "";
  }
}

function calculateFundReturns(navList) {
  if (!navList || navList.length < 2) return;
  const latestNav = parseFloat(navList[0].nav);

  const getPastNav = (yearsAgo) => {
    const targetIdx = Math.min(navList.length - 1, Math.round(yearsAgo * 245));
    return parseFloat(navList[targetIdx]?.nav || 0);
  };

  const nav1y = getPastNav(1);
  const nav3y = getPastNav(3);
  const nav5y = getPastNav(5);

  const formatRet = (val) => isFinite(val) ? `<span style="color:${val >= 0 ? '#22c55e' : '#ef4444'}">${val.toFixed(2)}%</span>` : "—";

  document.getElementById("ret-1y").innerHTML = (nav1y > 0 && navList.length > 200) ? formatRet(((latestNav - nav1y) / nav1y) * 100) : "—";
  document.getElementById("ret-3y").innerHTML = (nav3y > 0 && navList.length > 650) ? formatRet((Math.pow(latestNav / nav3y, 1 / 3) - 1) * 100) : "—";
  document.getElementById("ret-5y").innerHTML = (nav5y > 0 && navList.length > 1150) ? formatRet((Math.pow(latestNav / nav5y, 1 / 5) - 1) * 100) : "—";
}

function updateChartRange(range) {
  currentChartRange = range;
  ["1Y", "3Y", "5Y", "MAX"].forEach((r) => {
    const btn = document.getElementById(`btn-range-${r}`);
    if (btn) {
      btn.style.background = r === range ? "#facc15" : "transparent";
      btn.style.color = r === range ? "#0f172a" : "#facc15";
      btn.style.fontWeight = r === range ? "700" : "400";
    }
  });
  if (currentSchemeData && currentSchemeData.data) {
    renderNavChart(currentSchemeData.data, range);
  }
}

function renderNavChart(navList, range) {
  const container = document.getElementById("nav-chart-container");
  let sliceCount = navList.length;
  if (range === "1Y") sliceCount = Math.min(250, navList.length);
  if (range === "3Y") sliceCount = Math.min(750, navList.length);
  if (range === "5Y") sliceCount = Math.min(1250, navList.length);

  const points = navList.slice(0, sliceCount).reverse();
  if (points.length < 2) {
    container.innerHTML = `<p style="color:#94a3b8; text-align:center;">Not enough data for chart</p>`;
    return;
  }

  const values = points.map((p) => parseFloat(p.nav));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal || 1;

  const width = 600;
  const height = 160;
  const svgPoints = values.map((v, idx) => {
    const x = (idx / (values.length - 1)) * width;
    const y = height - ((v - minVal) / span) * (height - 20) - 10;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" style="width: 100%; height: 160px; overflow: visible;">
      <polyline fill="none" stroke="#facc15" stroke-width="2.5" points="${svgPoints}" />
    </svg>
    <div style="display:flex; justify-content:space-between; font-size:0.75rem; color:#94a3b8; margin-top:6px;">
      <span>${points[0].date} (₹${minVal.toFixed(2)})</span>
      <span>${points[points.length - 1].date} (₹${maxVal.toFixed(2)})</span>
    </div>
  `;
}

// 8. WHATSAPP, INQUIRY & JPG DOWNLOAD
function inquireProduct(productTitle) {
  const msg = encodeURIComponent(`Hello Vijora Wealth, I want to inquire/invest in:\n*${productTitle}*\nPlease guide me.`);
  window.open(`https://wa.me{CONFIG.WHATSAPP_NUMBER}?text=${msg}`, "_blank");
}

function inquireCurrentFund() {
  const name = document.getElementById("selected-fund-name").textContent;
  const nav = document.getElementById("selected-fund-nav").textContent;
  inquireProduct(`${name} (Latest NAV: ${nav})`);
}

function shareFundWhatsApp() {
  const name = document.getElementById("selected-fund-name").textContent;
  const nav = document.getElementById("selected-fund-nav").textContent;
  const date = document.getElementById("selected-fund-date").textContent;
  const msg = encodeURIComponent(`*Vijora Wealth - Fund Update*\n\n*Scheme:* ${name}\n*Latest NAV:* ${nav} (${date})\n\nCheck live details at https://vijorawealth.com`);
  window.open(`https://wa.me{msg}`, "_blank");
}

function downloadFundJPG() {
  const target = document.getElementById("report-capture-area");
  if (!target || typeof html2canvas === "undefined") {
    alert("Report generator is loading, please try again in a second.");
    return;
  }
  html2canvas(target, { backgroundColor: "#1e293b", scale: 2 }).then((canvas) => {
    const link = document.createElement("a");
    link.download = "Vijora-Wealth-Fund-Report.jpg";
    link.href = canvas.toDataURL("image/jpeg", 0.92);
    link.click();
  });
}

// 9. SIP, LUMPSUM & GOAL CALCULATOR
function setCalcMode(mode) {
  calcMode = mode;
  const labels = {
    sip: "Monthly SIP Amount (₹)",
    lumpsum: "Lumpsum Investment Amount (₹)",
    goal: "Target Goal Amount (₹)"
  };
  document.getElementById("amount-label").textContent = labels[mode];

  if (mode === "goal" && parseFloat(document.getElementById("calc-amount").value) < 50000) {
    document.getElementById("calc-amount").value = "1000000";
  } else if (mode !== "goal" && parseFloat(document.getElementById("calc-amount").value) >= 500000) {
    document.getElementById("calc-amount").value = "5000";
  }

  ["sip", "lumpsum", "goal"].forEach((m) => {
    const btn = document.getElementById(`mode-${m}`);
    if (btn) {
      btn.style.background = m === mode ? "#facc15" : "#0f172a";
      btn.style.color = m === mode ? "#0f172a" : "#f8fafc";
    }
  });
  calculateWealth();
}

function calculateWealth() {
  const inputVal = parseFloat(document.getElementById("calc-amount").value) || 0;
  const annualRate = parseFloat(document.getElementById("calc-rate").value) || 0;
  const years = parseFloat(document.getElementById("calc-years").value) || 0;

  const months = years * 12;
  const r = annualRate / 12 / 100;

  let box1 = 0, box2 = 0, box3 = 0;

  if (calcMode === "sip") {
    document.getElementById("lbl-box1").textContent = "Invested";
    document.getElementById("lbl-box2").textContent = "Est. Returns";
    document.getElementById("lbl-box3").textContent = "Total Value";
    box1 = inputVal * months;
    box3 = r > 0 ? inputVal * ((Math.pow(1 + r, months) - 1) / r) * (1 + r) : box1;
    box2 = Math.max(0, box3 - box1);
  } else if (calcMode === "lumpsum") {
    document.getElementById("lbl-box1").textContent = "Invested";
    document.getElementById("lbl-box2").textContent = "Est. Returns";
    document.getElementById("lbl-box3").textContent = "Total Value";
    box1 = inputVal;
    box3 = inputVal * Math.pow(1 + annualRate / 100, years);
    box2 = Math.max(0, box3 - box1);
  } else {
    document.getElementById("lbl-box1").textContent = "Required SIP/Mo";
    document.getElementById("lbl-box2").textContent = "Total Invested";
    document.getElementById("lbl-box3").textContent = "Target Goal";
    const factor = r > 0 ? ((Math.pow(1 + r, months) - 1) / r) * (1 + r) : months;
    const reqSip = factor > 0 ? inputVal / factor : 0;
    box1 = reqSip;
    box2 = reqSip * months;
    box3 = inputVal;
  }

  document.getElementById("res-invested").textContent = `₹${Math.round(box1).toLocaleString("en-IN")}`;
  document.getElementById("res-returns").textContent = `₹${Math.round(box2).toLocaleString("en-IN")}`;
  document.getElementById("res-total").textContent = `₹${Math.round(box3).toLocaleString("en-IN")}`;
}

// 10. INITIALIZE ON PAGE LOAD
document.addEventListener("DOMContentLoaded", () => {
  const arnEl = document.getElementById("arn-display");
  if (arnEl && CONFIG.ARN_NUMBER) {
    arnEl.textContent = `AMFI Registered Distributor (${CONFIG.ARN_NUMBER})`;
  }
  loadSchemesDirectory();
  loadNFOs();
  loadNCDs();
  calculateWealth();
});
