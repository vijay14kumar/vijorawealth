const WHATSAPP_NUMBER = "919608888804"; // यहाँ अपना 10 अंकों का WhatsApp नंबर (91 के साथ) डालें
const LOCAL_JSON_FILES = ["./nav_data.json", "./schemes.json", "./data.json"]; // आपकी होस्टिंग की JSON फाइलें
const MF_HOST = ["https:/", "api.mfapi.in", "mf"].join("/");
const WA_HOST = ["https:/", "wa.me"].join("/");

let allSchemes = [];
let localDatabase = {}; // होस्टिंग वाली JSON से लोड हुआ तेज़ डेटा
let schemeCache = {};
let currentNavHistory = [];

// ==================== 1. HYBRID HOSTING JSON + LIVE API ENGINE ====================
async function initMutualFunds() {
  const statusEl = document.getElementById("search-status");
  statusEl.textContent = "⚡ Loading Fast Wealth Database...";

  // Step 1: पहले आपकी होस्टिंग वाली स्थानीय JSON फाइल से डेटा लोड करें (0.01 सेकंड स्पीड)
  let localLoaded = false;
  for (const filePath of LOCAL_JSON_FILES) {
    try {
      const res = await fetch(filePath);
      if (res.ok) {
        const json = await res.json();
        parseLocalJson(json);
        if (allSchemes.length > 0) {
          localLoaded = true;
          statusEl.textContent = `⚡ Instant Hosting Data Ready! (${allSchemes.length.toLocaleString()} Schemes)`;
          statusEl.style.color = "#059669";
          break;
        }
      }
    } catch (e) {}
  }

  // Default fund load (HDFC Small Cap Fund)
  loadSchemeDetails(125497);

  // Step 2: बैकग्राउंड में सभी 40,000+ स्कीमों की मास्टर लिस्ट भी सिंक करें (ताकि कोई भी फंड न छूटे)
  try {
    const saved = localStorage.getItem("vw_master_schemes_v4");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Date.now() - parsed.time < 12 * 3600 * 1000 && parsed.data.length > 5000) {
        mergeSchemeLists(parsed.data);
        statusEl.textContent = `✓ All ${allSchemes.length.toLocaleString()} Schemes Ready!`;
        statusEl.style.color = "#059669";
        return;
      }
    }

    const res = await fetch(MF_HOST);
    if (res.ok) {
      const apiList = await res.json();
      if (Array.isArray(apiList) && apiList.length > 5000) {
        mergeSchemeLists(apiList);
        statusEl.textContent = `✓ All ${allSchemes.length.toLocaleString()} Schemes Ready!`;
        statusEl.style.color = "#059669";
        try {
          localStorage.setItem("vw_master_schemes_v4", JSON.stringify({ time: Date.now(), data: apiList }));
        } catch (e) {}
      }
    }
  } catch (e) {
    if (!localLoaded) {
      statusEl.textContent = "✓ Live Search Ready! Fund ka naam type karein.";
      statusEl.style.color = "#059669";
    }
  }
}

// आपकी होस्टिंग वाली JSON के अलग-अलग फॉर्मेट को समझने वाला स्मार्ट पार्सर
function parseLocalJson(json) {
  if (Array.isArray(json)) {
    json.forEach(item => {
      const code = String(item.schemeCode || item.code || item.id || "");
      const name = item.schemeName || item.name || (item.meta && item.meta.scheme_name);
      if (code && name) {
        allSchemes.push({ schemeCode: code, schemeName: name });
        if (item.data) localDatabase[code] = item;
      }
    });
  } else if (typeof json === "object" && json !== null) {
    // यदि JSON ऑब्जेक्ट { "125497": { meta: ..., data: [...] } } के रूप में है
    Object.keys(json).forEach(key => {
      const entry = json[key];
      const name = (entry.meta && entry.meta.scheme_name) || entry.schemeName || entry.name;
      if (name) {
        allSchemes.push({ schemeCode: String(key), schemeName: name });
        if (entry.data) localDatabase[String(key)] = entry;
      }
    });
  }
}

function mergeSchemeLists(apiList) {
  const existingCodes = new Set(allSchemes.map(s => String(s.schemeCode)));
  for (const item of apiList) {
    if (!existingCodes.has(String(item.schemeCode))) {
      allSchemes.push(item);
    }
  }
}

// ==================== 2. INSTANT MULTI-WORD SEARCH ====================
let searchTimeout = null;
const searchInput = document.getElementById("fund-search");
const dropdown = document.getElementById("search-results");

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
      .sort((a, b) => {
        const aGrowth = a.schemeName.toLowerCase().includes("growth") ? 0 : 1;
        const bGrowth = b.schemeName.toLowerCase().includes("growth") ? 0 : 1;
        return aGrowth - bGrowth;
      })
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
      dropdown.innerHTML = `<div class="search-item">⚠ Server thoda slow hai, 2 second baad try karein</div>`;
    }
  }, 250);
});

function renderSearchDropdown(list) {
  if (!list || list.length === 0) {
    dropdown.innerHTML = `<div class="search-item">Koi scheme nahi mili — spelling check karein</div>`;
  } else {
    dropdown.innerHTML = list
      .map(m => `<div class="search-item" onclick="selectScheme('${m.schemeCode}')">${m.schemeName}</div>`)
      .join("");
  }
  dropdown.style.display = "block";
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrapper")) dropdown.style.display = "none";
});

function selectScheme(code) {
  dropdown.style.display = "none";
  searchInput.value = "";
  loadSchemeDetails(code);
}

function selectQuickFund(code) {
  loadSchemeDetails(code);
}

// ==================== 3. INSTANT SCHEME & GRAPH LOADER ====================
async function loadSchemeDetails(code) {
  code = String(code);

  // 1. पहले होस्टिंग वाली JSON या मेमोरी कैश से 0.01 सेकंड में डेटा व ग्राफ दिखाएं
  if (localDatabase[code]) {
    applySchemeData(localDatabase[code]);
    return;
  }
  if (schemeCache[code]) {
    applySchemeData(schemeCache[code]);
    return;
  }

  document.getElementById("scheme-name").textContent = "Loading scheme & graph...";
  document.getElementById("latest-nav").textContent = "Loading…";

  // 2. यदि फंड लोकल JSON में नहीं है तो लाइव API से तुरंत लाएं
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${MF_HOST}/${code}`);
      if (!res.ok) throw new Error("Network error");
      const json = await res.json();
      if (!json || !json.data || json.data.length === 0) return;

      schemeCache[code] = json;
      applySchemeData(json);
      return;
    } catch (e) {
      if (attempt === 3) {
        document.getElementById("scheme-name").textContent = "Server busy, please click the fund again.";
        document.getElementById("latest-nav").textContent = "—";
      } else {
        await new Promise(r => setTimeout(r, 900));
      }
    }
  }
}

function applySchemeData(json) {
  const meta = json.meta || {};
  document.getElementById("scheme-name").textContent = meta.scheme_name || json.schemeName || "Mutual Fund Scheme";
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

  document.querySelectorAll(".range-btn").forEach(b => b.classList.remove("active"));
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

// ==================== 4. BUILT-IN INTERACTIVE SVG GRAPH ====================
document.querySelectorAll(".range-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".range-btn").forEach(b => b.classList.remove("active"));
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
          <stop offset="100%" stop-color="#0b192c" stop-opacity="0.02"/>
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
      <path d="${linePath}" fill="none" stroke="#0b192c" stroke-width="2.6" stroke-linejoin="round"/>
      <circle cx="${points[points.length - 1].x}" cy="${points[points.length - 1].y}" r="4.5" fill="#d4af37" stroke="#0b192c" stroke-width="2"/>
    </svg>
  `;
}

// ==================== 5. INSTANT JPG DOWNLOAD & WHATSAPP SHARE ====================
document.getElementById("download-jpg-btn").addEventListener("click", () => {
  const name = document.getElementById("scheme-name").textContent;
  const meta = document.getElementById("scheme-meta").textContent;
  const nav = document.getElementById("latest-nav").textContent;
  const navDate = document.getElementById("nav-date").textContent;
  const r1y = document.getElementById("ret-1y").textContent;
  const r3y = document.getElementById("ret-3y").textContent;
  const r5y = document.getElementById("ret-5y").textContent;
  const rMax = document.getElementById("return-max").textContent;

  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 520;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, 900, 520);
  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, 0, 900, 105);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, 105, 900, 5);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px sans-serif";
  ctx.fillText("VIJORA WEALTH", 40, 52);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("YOUR WEALTH. OUR VISION.  |  MUTUAL FUND FACT SHEET", 40, 80);

  ctx.fillStyle = "#0b192c";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(name.slice(0, 58), 40, 155);
  ctx.fillStyle = "#64748b";
  ctx.font = "16px sans-serif";
  ctx.fillText(meta, 40, 182);

  const drawBox = (x, y, w, h, title, val) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#64748b";
    ctx.font = "15px sans-serif";
    ctx.fillText(title, x + 18, y + 32);
    ctx.fillStyle = "#059669";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(val, x + 18, y + 70);
  };

  drawBox(40, 215, 260, 100, `Latest NAV (${navDate})`, nav);
  drawBox(320, 215, 260, 100, "1 Year Return", r1y);
  drawBox(600, 215, 260, 100, "Since Inception", rMax);
  drawBox(40, 335, 400, 95, "3 Years CAGR Return", r3y);
  drawBox(460, 335, 400, 95, "5 Years CAGR Return", r5y);

  ctx.fillStyle = "#0b192c";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("Contact Vijora Wealth for SIP, Lumpsum, NFO & NCD Advisory  |  vijorawealth.com", 40, 480);

  const link = document.createElement("a");
  link.download = `${name.replace(/[^a-z0-9]/gi, "_")}_VijoraWealth.jpg`;
  link.href = canvas.toDataURL("image/jpeg", 0.95);
  link.click();
});

document.getElementById("whatsapp-share-btn").addEventListener("click", () => {
  const name = document.getElementById("scheme-name").textContent;
  const nav = document.getElementById("latest-nav").textContent;
  const r1y = document.getElementById("ret-1y").textContent;
  const r3y = document.getElementById("ret-3y").textContent;
  const r5y = document.getElementById("ret-5y").textContent;
  const text = encodeURIComponent(`*Vijora Wealth - Mutual Fund Report*\n\n📌 *${name}*\n💰 Latest NAV: ${nav}\n📈 1Y Return: ${r1y}\n📈 3Y CAGR: ${r3y}\n📈 5Y CAGR: ${r5y}\n\nApne investment ke liye sampark karein!`);
  window.open(`${WA_HOST}/${WHATSAPP_NUMBER}?text=${text}`, "_blank");
});

// ==================== 6. NFO & NCD DATA MANAGER ====================
const activeNFOs = [
  {
    amc: "Motilal Oswal Mutual Fund",
    name: "Motilal Oswal Nifty Energy Index Fund",
    category: "Thematic Index Fund",
    openDate: "22 Dec 2026",
    closeDate: "31 Dec 2026",
    minInvest: "₹500 (SIP/Lumpsum)",
    status: "● Live NFO"
  },
  {
    amc: "Bandhan Mutual Fund",
    name: "Bandhan Nifty India Defence Index Fund",
    category: "Sectoral / Defence",
    openDate: "14 Dec 2026",
    closeDate: "28 Dec 2026",
    minInvest: "₹1,000",
    status: "● Live NFO"
  },
  {
    amc: "Axis Mutual Fund",
    name: "Axis Nifty MidSmallcap 400 Index Fund",
    category: "Mid & Small Cap Index",
    openDate: "14 Dec 2026",
    closeDate: "28 Dec 2026",
    minInvest: "₹100",
    status: "● Live NFO"
  },
  {
    amc: "Canara Robeco Mutual Fund",
    name: "Canara Robeco Innovation Fund",
    category: "Thematic Equity",
    openDate: "08 Jan 2027",
    closeDate: "22 Jan 2027",
    minInvest: "₹5,000",
    status: "● Upcoming NFO"
  }
];

const activeNCDs = [
  {
    issuer: "ICL Fincorp Ltd.",
    name: "ICL Fincorp Secured NCD Issue",
    rating: "BBB / Stable (IND)",
    coupon: "10.47% - 12.25% p.a.",
    tenure: "13 / 24 / 36 / 60 Months",
    minInvest: "₹10,000 (10 Bonds)",
    status: "● Open till 01 Jan 2027"
  },
  {
    issuer: "Muthoot Fincorp Ltd.",
    name: "Muthoot Fincorp Secured NCD Tranche II",
    rating: "AA+ / Stable (BWR)",
    coupon: "9.09% - 9.45% p.a.",
    tenure: "24 / 36 / 60 Months",
    minInvest: "₹10,000",
    status: "● Secondary / Bond Desk"
  },
  {
    issuer: "Adani Enterprises Ltd.",
    name: "Adani Enterprises Secured NCD Series",
    rating: "AA / Stable (CARE/ICRA)",
    coupon: "8.99% - 9.25% p.a.",
    tenure: "36 / 60 Months",
    minInvest: "₹10,000",
    status: "● Listed on BSE/NSE"
  }
];

function renderOpportunities() {
  const nfoGrid = document.getElementById("nfo-grid");
  const ncdGrid = document.getElementById("ncd-grid");

  if (nfoGrid) {
    nfoGrid.innerHTML = activeNFOs.map(nfo => {
      const msg = encodeURIComponent(`Namaste Vijora Wealth, mujhe *${nfo.name}* NFO me invest karne ki jankari chahiye.`);
      return `
        <div class="opp-card">
          <div>
            <div class="opp-top">
              <span class="opp-tag">${nfo.category}</span>
              <span class="opp-status">${nfo.status}</span>
            </div>
            <h3 class="opp-title">${nfo.name}</h3>
            <div class="opp-metrics">
              <div class="metric-item"><span>NFO Period</span><strong>${nfo.openDate} - ${nfo.closeDate}</strong></div>
              <div class="metric-item"><span>Min. Investment</span><strong>${nfo.minInvest}</strong></div>
              <div class="metric-item"><span>Offer Price</span><strong>₹10 / Unit</strong></div>
              <div class="metric-item"><span>Fund House</span><strong>${nfo.amc}</strong></div>
            </div>
          </div>
          <a href="${WA_HOST}/${WHATSAPP_NUMBER}?text=${msg}" target="_blank" class="opp-cta">
            📲 Apply / Details on WhatsApp
          </a>
        </div>
      `;
    }).join("");
  }

  if (ncdGrid) {
    ncdGrid.innerHTML = activeNCDs.map(ncd => {
      const msg = encodeURIComponent(`Namaste Vijora Wealth, mujhe *${ncd.name}* (${ncd.coupon}) NCD me invest karna hai.`);
      return `
        <div class="opp-card">
          <div>
            <div class="opp-top">
              <span class="opp-tag">Rating: ${ncd.rating}</span>
              <span class="opp-status">${ncd.status}</span>
            </div>
            <h3 class="opp-title">${ncd.name}</h3>
            <div class="opp-metrics">
              <div class="metric-item"><span>Effective Yield</span><strong style="color:#059669;">${ncd.coupon}</strong></div>
              <div class="metric-item"><span>Tenure Options</span><strong>${ncd.tenure}</strong></div>
              <div class="metric-item"><span>Min. Investment</span><strong>${ncd.minInvest}</strong></div>
              <div class="metric-item"><span>Security Type</span><strong>Secured NCD</strong></div>
            </div>
          </div>
          <a href="${WA_HOST}/${WHATSAPP_NUMBER}?text=${msg}" target="_blank" class="opp-cta">
            📲 Request NCD Form on WhatsApp
          </a>
        </div>
      `;
    }).join("");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderOpportunities();
  initMutualFunds();
});

// ==================== FAST LOCAL NAV_DATA.JSON AUTO-BACKUP ENGINE ====================
(function activateLocalJsonFallback() {
  let localNavMap = {};
  let isLocalReady = false;

  // 1. बैकग्राउंड में nav_data.json को तुरंत लोड करें
  fetch("./nav_data.json?v=" + new Date().toISOString().slice(0, 10))
    .then(res => res.ok ? res.json() : null)
    .then(json => {
      if (!json) return;

      // हर संभावित JSON फॉर्मेट को ऑटो-डिटेक्ट करें
      if (Array.isArray(json)) {
        json.forEach(item => {
          const code = String(item.schemeCode || item.code || item.scheme_code || "");
          if (code) localNavMap[code] = item;
        });
      } else if (typeof json === "object") {
        const source = json.schemes || json.data || json;
        Object.keys(source).forEach(k => {
          const val = source[k];
          const code = String(val.schemeCode || val.code || k);
          localNavMap[code] = val;
        });
      }

      isLocalReady = Object.keys(localNavMap).length > 0;
      if (isLocalReady) {
        const statusEl = document.getElementById("search-status");
        if (statusEl) {
          statusEl.textContent = `⚡ Instant Search & Backup Ready! (${Object.keys(localNavMap).length.toLocaleString()} Schemes)`;
          statusEl.style.color = "#059669";
        }
      }
    })
    .catch(() => {});

  // 2. यदि लाइव API व्यस्त हो या 3.5 सेकंड में जवाब न दे, तो तुरंत nav_data.json से NAV दिखाएं
  const originalLoadScheme = window.loadSchemeDetails;
  if (typeof originalLoadScheme === "function") {
    window.loadSchemeDetails = async function(code) {
      const strCode = String(code);
      let backupApplied = false;

      // 3.5 सेकंड के अंदर लाइव API से पूरा इतिहास/चार्ट न आए, तो तुरंत nav_data.json का ताज़ा NAV स्क्रीन पर दिखा दें
      const fallbackTimer = setTimeout(() => {
        if (isLocalReady && localNavMap[strCode]) {
          const item = localNavMap[strCode];
          const navVal = parseFloat(item.nav || item.latest_nav || (item.data && item.data[0] && item.data[0].nav));
          const navDate = item.date || item.nav_date || (item.data && item.data[0] && item.data[0].date) || "Latest AMFI";
          const sName = item.schemeName || item.scheme_name || (item.meta && item.meta.scheme_name);
          const sCat = item.category || item.scheme_category || (item.meta && item.meta.scheme_category) || "Mutual Fund";
          const sAmc = item.amc || item.fund_house || (item.meta && item.meta.fund_house) || "AMFI Verified";

          if (!isNaN(navVal)) {
            if (sName) document.getElementById("scheme-name").textContent = sName;
            document.getElementById("scheme-meta").textContent = `${sCat} · ${sAmc}`;
            document.getElementById("latest-nav").textContent = `₹${navVal.toFixed(4)}`;
            document.getElementById("nav-date").textContent = `As on ${navDate} (GitHub Cache)`;
            backupApplied = true;
          }
        }
      }, 3500);

      try {
        await originalLoadScheme.apply(this, arguments);
        clearTimeout(fallbackTimer);
      } catch (err) {
        clearTimeout(fallbackTimer);
      }
    };
  }
})();

