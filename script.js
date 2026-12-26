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

  if (tabName === "mf" && currentNavHistory.length === 0) {
    loadSchemeDetails("151812");
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==========================================
// 1. CONFIGURATION & STATE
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
let displayedNCDList = [];

function setElText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

// ==================== UNIVERSAL JPG DOWNLOAD & WHATSAPP SHARE ENGINE ====================
function triggerCanvasDownload(canvas, filename) {
  const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return dataUrl;
}

function closeWaModal() {
  const modal = document.getElementById("wa-jpg-modal");
  if (modal) modal.style.display = "none";
}

async function handlePosterExport(canvas, filename, captionText, isShare) {
  if (!canvas) return;

  if (!isShare) {
    triggerCanvasDownload(canvas, filename);
    return;
  }

  canvas.toBlob(async (blob) => {
    if (!blob) return;
    const file = new File([blob], filename, { type: "image/jpeg" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: "Vijora Wealth",
          text: captionText
        });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    const dataUrl = triggerCanvasDownload(canvas, filename);
    const modal = document.getElementById("wa-jpg-modal");
    const previewImg = document.getElementById("wa-modal-preview");
    const openLink = document.getElementById("wa-open-link-btn");
    const copyBtn = document.getElementById("wa-copy-img-btn");

    if (modal && previewImg && openLink) {
      previewImg.src = dataUrl;
      openLink.href = WA_HOST + "/?text=" + encodeURIComponent(captionText);
      modal.style.display = "flex";

      if (copyBtn) {
        copyBtn.textContent = "📋 Copy Image (Ctrl+V)";
        copyBtn.onclick = () => {
          canvas.toBlob(async (pngBlob) => {
            try {
              await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
              copyBtn.textContent = "✅ Image Copied! Paste in WhatsApp";
            } catch (e) {
              copyBtn.textContent = "✓ Attach Downloaded JPG in WhatsApp";
            }
          }, "image/png");
        };
      }
    } else {
      window.open(WA_HOST + "/?text=" + encodeURIComponent(captionText), "_blank");
    }
  }, "image/jpeg", 0.95);
}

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
      statusEl.textContent = "✓ Live Search Ready! (" + allSchemes.length.toLocaleString() + " Schemes) Type the fund name.";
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
          statusEl.textContent = "✓ Live Search Ready! (" + allSchemes.length.toLocaleString() + " Schemes) Type the fund name.";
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
          statusEl.textContent = "✓ Live Search Ready! (" + allSchemes.length.toLocaleString() + " Schemes) Type the fund name.";
          statusEl.style.color = "#059669";
        }
        try {
          localStorage.setItem("vw_master_schemes_v5", JSON.stringify({ time: Date.now(), data: data }));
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

    dropdown.innerHTML = '<div class="search-item">🔍 Searching "' + query + '"...</div>';
    dropdown.style.display = "block";

    searchTimeout = setTimeout(async () => {
      try {
        const res = await fetch(MF_HOST + "/search?q=" + encodeURIComponent(query));
        let apiMatches = await res.json();
        if ((!apiMatches || apiMatches.length === 0) && words.length > 1) {
          const res2 = await fetch(MF_HOST + "/search?q=" + encodeURIComponent(words[0]));
          const broad = await res2.json();
          apiMatches = broad.filter(s => words.every(w => s.schemeName.toLowerCase().includes(w)));
        }
        renderSearchDropdown((apiMatches || []).slice(0, 60));
      } catch (err) {
        dropdown.innerHTML = '<div class="search-item">⚠ Server is slightly slow, please try again in 2 seconds</div>';
      }
    }, 250);
  });
}

function renderSearchDropdown(list) {
  if (!dropdown) return;
  if (!list || list.length === 0) {
    dropdown.innerHTML = '<div class="search-item">No scheme found — please check the spelling</div>';
  } else {
    dropdown.innerHTML = list
      .map(m => '<div class="search-item" onclick="selectScheme(\'' + m.schemeCode + '\')">' + m.schemeName + '</div>')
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

function resetMetricsUI() {
  const fields = [
    "latest-nav", "return-max", "week-52-range",
    "ret-1m", "ret-3m", "ret-6m", "ret-1y", "ret-3y", "ret-5y",
    "lump-1y", "lump-3y", "lump-5y"
  ];
  fields.forEach(id => setElText(id, "—"));
  setElText("nav-date", "Fetching historical NAV...");
  setElText("inception-date", "—");
  const changePill = document.getElementById("daily-change-pill");
  if (changePill) {
    changePill.textContent = "Loading...";
    changePill.classList.remove("neg");
  }
  const chartBox = document.getElementById("svg-chart-box");
  if (chartBox) {
    chartBox.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748b;font-weight:600;">⏳ Loading NAV Growth Chart...</div>';
  }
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

  resetMetricsUI();

  const matchedScheme = allSchemes.find(s => String(s.schemeCode) === code);
  setElText("scheme-name", matchedScheme ? matchedScheme.schemeName : "Loading scheme data...");
  setElText("scheme-meta", "Scheme Code: " + code + " · Fetching AMFI history...");
  setElText("latest-nav", "Loading…");

  if (localNavMap[code]) {
    const item = localNavMap[code];
    if (Array.isArray(item.data) && item.data.length > 5) {
      schemeCache[code] = item;
      applySchemeData(item);
      return;
    }
    const navVal = parseFloat(item.v || item.nav || item.latest_nav);
    const navDate = item.d || item.date || item.nav_date || "Latest AMFI";
    if (!isNaN(navVal)) {
      setElText("latest-nav", "₹" + navVal.toFixed(4));
      setElText("nav-date", "As of " + navDate + " (Loading chart & returns...)");
    }
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      const res = await fetch(MF_HOST + "/" + code, { signal: controller.signal });
      clearTimeout(timer);

      if (!res.ok) throw new Error("Server busy");
      const json = await res.json();

      if (!json || !Array.isArray(json.data) || json.data.length === 0) {
        throw new Error("Empty history");
      }

      schemeCache[code] = json;
      applySchemeData(json);
      return;
    } catch (e) {
      if (attempt < 3) {
        await new Promise(r => setTimeout(r, 1200));
      } else {
        setElText("nav-date", "API busy — click fund again to load chart & returns");
        const chartBox = document.getElementById("svg-chart-box");
        if (chartBox) {
          chartBox.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#dc2626;font-weight:600;">⚠ Slow API response. Please click the fund button again to retry.</div>';
        }
      }
    }
  }
}

function applySchemeData(json) {
  const meta = json.meta || {};
  const schemeCode = meta.scheme_code || json.schemeCode || json.c || "";
  const isin = meta.isin_growth || meta.isin_div_reinvestment || "";
  const metaParts = [
    meta.scheme_category || "Mutual Fund",
    meta.fund_house || "AMFI Verified",
    schemeCode ? "Scheme Code: " + schemeCode : "",
    isin ? "ISIN: " + isin : ""
  ].filter(Boolean);

  setElText("scheme-name", meta.scheme_name || json.schemeName || json.n || "Mutual Fund Scheme");
  setElText("scheme-meta", metaParts.join("  |  "));

  currentNavHistory = json.data
    .map(d => {
      const parts = d.date.split("-");
      return {
        dateStr: d.date,
        dateObj: new Date(parts[2] + "-" + parts[1] + "-" + parts[0]),
        nav: parseFloat(d.nav)
      };
    })
    .filter(d => !isNaN(d.nav) && !isNaN(d.dateObj.getTime()))
    .reverse();

  if (currentNavHistory.length === 0) return;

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
  for (let i = 0; i < currentNavHistory.length; i++) {
    const item = currentNavHistory[i];
    if (item.dateObj.getTime() <= targetTime) closest = item;
    else break;
  }
  return closest;
}

function formatPct(val) {
  if (val === null || isNaN(val)) return "—";
  const sign = val >= 0 ? "+" : "";
  return sign + val.toFixed(2) + "%";
}

function setPctWithColor(id, val) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = formatPct(val);
  if (val === null || isNaN(val)) {
    el.style.color = "#64748b";
  } else {
    el.style.color = val >= 0 ? "#059669" : "#dc2626";
  }
}

function calculateMetrics() {
  const latest = currentNavHistory[currentNavHistory.length - 1];
  const first = currentNavHistory[0];

  setElText("latest-nav", "₹" + latest.nav.toFixed(4));
  setElText("nav-date", "As of " + latest.dateStr);
  setElText("inception-date", "Since " + first.dateStr);

  const prev = currentNavHistory.length > 1 ? currentNavHistory[currentNavHistory.length - 2] : latest;
  const diff = latest.nav - prev.nav;
  const diffPct = prev.nav ? (diff / prev.nav) * 100 : 0;
  const changePill = document.getElementById("daily-change-pill");
  if (changePill) {
    const sign = diff >= 0 ? "+" : "";
    changePill.textContent = (diff >= 0 ? "↗ " : "↘ ") + sign + "₹" + diff.toFixed(3) + " (" + sign + diffPct.toFixed(2) + "%)";
    changePill.classList.toggle("neg", diff < 0);
  }

  const oneYearAgoTime = latest.dateObj.getTime() - 365 * 24 * 60 * 60 * 1000;
  const last1YData = currentNavHistory.filter(d => d.dateObj.getTime() >= oneYearAgoTime);
  const navs1Y = (last1YData.length > 0 ? last1YData : currentNavHistory).map(d => d.nav);
  setElText("week-52-range", "₹" + Math.min(...navs1Y).toFixed(2) + " / ₹" + Math.max(...navs1Y).toFixed(2));

  const calcAbs = (days) => {
    const old = getNavDaysAgo(days);
    if (latest.dateObj.getTime() - old.dateObj.getTime() < days * 0.75 * 86400000) return null;
    return ((latest.nav - old.nav) / old.nav) * 100;
  };

  const calcCagr = (years) => {
    const days = years * 365.25;
    const old = getNavDaysAgo(days);
    const actualYears = (latest.dateObj - old.dateObj) / (365.25 * 86400000);
    if (actualYears < years * 0.85) return null;
    return (Math.pow(latest.nav / old.nav, 1 / actualYears) - 1) * 100;
  };

  const r1m = calcAbs(30);
  const r3m = calcAbs(90);
  const r6m = calcAbs(180);
  const r1y = calcAbs(365);
  const r3y = calcCagr(3);
  const r5y = calcCagr(5);

  const totalYears = (latest.dateObj - first.dateObj) / (365.25 * 86400000);
  const rMax = totalYears >= 1
    ? (Math.pow(latest.nav / first.nav, 1 / totalYears) - 1) * 100
    : ((latest.nav - first.nav) / first.nav) * 100;

  setElText("return-max", formatPct(rMax) + (totalYears >= 1 ? " CAGR" : ""));

  setPctWithColor("ret-1m", r1m);
  setPctWithColor("ret-3m", r3m);
  setPctWithColor("ret-6m", r6m);
  setPctWithColor("ret-1y", r1y);
  setPctWithColor("ret-3y", r3y);
  setPctWithColor("ret-5y", r5y);

  const setLump = (id, ret, isCagr, yrs) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (ret === null || isNaN(ret)) {
      el.textContent = "—";
      return;
    }
    const val = isCagr ? 100000 * Math.pow(1 + ret / 100, yrs) : 100000 * (1 + ret / 100);
    el.textContent = "₹" + Math.round(val).toLocaleString("en-IN");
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
  let titleText = "NAV Growth (1 Year)";
  if (range === "1M") { days = 30; titleText = "NAV Growth (1 Month)"; }
  if (range === "3M") { days = 90; titleText = "NAV Growth (3 Months)"; }
  if (range === "6M") { days = 180; titleText = "NAV Growth (6 Months)"; }
  if (range === "3Y") { days = 365 * 3; titleText = "NAV Growth (3 Years)"; }
  if (range === "5Y") { days = 365 * 5; titleText = "NAV Growth (5 Years)"; }
  if (range === "MAX") { days = 365 * 50; titleText = "NAV Growth (Since Inception)"; }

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
  const pctColor = periodChange >= 0 ? "#059669" : "#dc2626";
  if (labelEl) {
    labelEl.innerHTML = titleText + ' &nbsp;•&nbsp; <span style="color:' + pctColor + '">' + sign + periodChange.toFixed(2) + '%</span>';
  }

  const W = 900, H = 220;
  const padL = 58, padR = 18, padT = 18, padB = 30;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const navs = data.map(d => d.nav);
  const minNav = Math.min(...navs);
  const maxNav = Math.max(...navs);
  const span = (maxNav - minNav) || 1;

  const points = data.map((d, i) => {
    const x = padL + (i / (data.length - 1)) * chartW;
    const y = padT + chartH - ((d.nav - minNav) / span) * chartH;
    return { x: x, y: y, nav: d.nav, date: d.dateStr };
  });

  const linePath = points.map((p, i) => (i === 0 ? "M" : "L") + p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ");
  const areaPath = linePath + " L" + points[points.length - 1].x.toFixed(1) + "," + (padT + chartH) + " L" + points[0].x.toFixed(1) + "," + (padT + chartH) + " Z";

  const midNav = (minNav + maxNav) / 2;
  const midIdx = Math.floor(data.length / 2);
  const strokeColor = periodChange >= 0 ? "#059669" : "#dc2626";

  container.innerHTML =
    '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="width:100%; height:100%; display:block; overflow:visible;">' +
      '<defs>' +
        '<linearGradient id="vwChartGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="' + strokeColor + '" stop-opacity="0.28"/>' +
          '<stop offset="100%" stop-color="' + strokeColor + '" stop-opacity="0.01"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (W - padR) + '" y2="' + padT + '" stroke="#e2e8f0" stroke-dasharray="4"/>' +
      '<line x1="' + padL + '" y1="' + (padT + chartH / 2) + '" x2="' + (W - padR) + '" y2="' + (padT + chartH / 2) + '" stroke="#e2e8f0" stroke-dasharray="4"/>' +
      '<line x1="' + padL + '" y1="' + (padT + chartH) + '" x2="' + (W - padR) + '" y2="' + (padT + chartH) + '" stroke="#cbd5e1"/>' +
      '<text x="' + (padL - 8) + '" y="' + (padT + 4) + '" text-anchor="end" font-size="11" fill="#64748b">₹' + maxNav.toFixed(1) + '</text>' +
      '<text x="' + (padL - 8) + '" y="' + (padT + chartH / 2 + 4) + '" text-anchor="end" font-size="11" fill="#64748b">₹' + midNav.toFixed(1) + '</text>' +
      '<text x="' + (padL - 8) + '" y="' + (padT + chartH) + '" text-anchor="end" font-size="11" fill="#64748b">₹' + minNav.toFixed(1) + '</text>' +
      '<text x="' + padL + '" y="' + (H - 8) + '" text-anchor="start" font-size="11" fill="#64748b">' + startItem.dateStr + '</text>' +
      '<text x="' + (padL + chartW / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#64748b">' + data[midIdx].dateStr + '</text>' +
      '<text x="' + (W - padR) + '" y="' + (H - 8) + '" text-anchor="end" font-size="11" fill="#64748b">' + endItem.dateStr + '</text>' +
      '<path d="' + areaPath + '" fill="url(#vwChartGrad)"/>' +
      '<path d="' + linePath + '" fill="none" stroke="' + strokeColor + '" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<circle cx="' + points[points.length - 1].x + '" cy="' + points[points.length - 1].y + '" r="4.5" fill="#d4af37" stroke="#0a192f" stroke-width="2"/>' +
    '</svg>';
}

// Helper: Draw Brand Shield Crest Logo directly onto any Canvas
function drawBrandShieldOnCanvas(ctx, x, y, size) {
  const s = size / 88;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  ctx.beginPath();
  ctx.moveTo(12, 14);
  ctx.quadraticCurveTo(44, 6, 76, 14);
  ctx.lineTo(76, 46);
  ctx.bezierCurveTo(76, 66, 60, 79, 44, 87);
  ctx.bezierCurveTo(28, 79, 12, 66, 12, 46);
  ctx.closePath();
  ctx.fillStyle = "#0A192F";
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = "#D4AF37";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(22, 31);
  ctx.lineTo(34, 62);
  ctx.lineTo(44, 35);
  ctx.lineTo(54, 62);
  ctx.lineTo(66, 31);
  ctx.lineWidth = 4.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#D4AF37";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(29, 31);
  ctx.lineTo(39, 55);
  ctx.lineTo(44, 42);
  ctx.lineTo(49, 55);
  ctx.lineTo(59, 31);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  ctx.restore();
}

// ==================== 5. SINGLE MF FACT SHEET JPG DOWNLOAD & SHARE ====================
function buildMfReportCanvas() {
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
  canvas.height = 540;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, 900, 540);
  ctx.fillStyle = "#0a192f";
  ctx.fillRect(0, 0, 900, 108);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, 108, 900, 5);

  drawBrandShieldOnCanvas(ctx, 36, 16, 74);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText("VIJORA WEALTH", 124, 52);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 13px sans-serif";
  ctx.fillText("YOUR WEALTH, OUR COMMITMENT  |  MUTUAL FUND FACT SHEET", 124, 80);

  ctx.fillStyle = "#0a192f";
  ctx.font = "bold 23px sans-serif";
  ctx.fillText(name.slice(0, 58), 40, 156);
  ctx.fillStyle = "#64748b";
  ctx.font = "15px sans-serif";
  ctx.fillText(meta.slice(0, 82), 40, 182);

  const drawBox = (x, y, w, h, title, val) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#64748b";
    ctx.font = "14px sans-serif";
    ctx.fillText(title, x + 18, y + 32);
    ctx.fillStyle = "#059669";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(val, x + 18, y + 70);
  };

  drawBox(40, 212, 260, 100, "Latest NAV (" + navDate + ")", nav);
  drawBox(320, 212, 260, 100, "1 Year Return", r1y);
  drawBox(600, 212, 260, 100, "Since Inception", rMax);
  drawBox(40, 330, 400, 95, "3 Years CAGR Return", r3y);
  drawBox(460, 330, 400, 95, "5 Years CAGR Return", r5y);

  ctx.fillStyle = "#0a192f";
  ctx.fillRect(0, 465, 900, 75);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("Vijora Wealth (" + ARN_NUMBER + ")  |  📞 +91 96088 88804  |  ✉ " + CONTACT_EMAIL, 40, 496);
  ctx.fillStyle = "#d4af37";
  ctx.font = "12px sans-serif";
  ctx.fillText("Mutual Fund investments are subject to market risks. Read all scheme related documents carefully.", 40, 520);

  return { canvas, name };
}

const downloadBtn = document.getElementById("download-jpg-btn");
if (downloadBtn) {
  downloadBtn.addEventListener("click", () => {
    const { canvas, name } = buildMfReportCanvas();
    const filename = name.replace(/[^a-z0-9]/gi, "_") + "_VijoraWealth.jpg";
    handlePosterExport(canvas, filename, "", false);
  });
}

const waShareBtn = document.getElementById("whatsapp-share-btn");
if (waShareBtn) {
  waShareBtn.addEventListener("click", () => {
    const { canvas, name } = buildMfReportCanvas();
    const filename = name.replace(/[^a-z0-9]/gi, "_") + "_VijoraWealth.jpg";
    handlePosterExport(canvas, filename, "Vijora Wealth (" + ARN_NUMBER + ") - " + name, true);
  });
}

// ==================== 6. NFO & NCD DATA + RENDERING ====================
const activeNFOs = [
  {
    amc: "HDFC Mutual Fund",
    name: "HDFC BSE Capital Markets ETF",
    category: "Sectoral / Capital Markets ETF",
    openDate: "24 Dec 2026",
    closeDate: "04 Jan 2027",
    allotmentDate: "11 Jan 2027",
    minInvest: "₹500",
    status: "● Live NFO"
  },
  {
    amc: "Motilal Oswal Mutual Fund",
    name: "Motilal Oswal Nifty Energy Index Fund",
    category: "Thematic Index Fund",
    openDate: "22 Dec 2026",
    closeDate: "31 Dec 2026",
    allotmentDate: "07 Jan 2027",
    minInvest: "₹500 (SIP/Lumpsum)",
    status: "● Live NFO"
  },
  {
    amc: "quant Mutual Fund",
    name: "quant Money Market Fund",
    category: "Debt - Money Market",
    openDate: "16 Dec 2026",
    closeDate: "30 Dec 2026",
    allotmentDate: "06 Jan 2027",
    minInvest: "₹5,000",
    status: "● Live NFO"
  },
  {
    amc: "Bandhan Mutual Fund",
    name: "Bandhan Nifty India Defence Index Fund",
    category: "Sectoral / Defence",
    openDate: "14 Dec 2026",
    closeDate: "28 Dec 2026",
    allotmentDate: "04 Jan 2027",
    minInvest: "₹1,000",
    status: "● Live NFO"
  },
  {
    amc: "Axis Mutual Fund",
    name: "Axis Nifty MidSmallcap 400 Index Fund",
    category: "Mid & Small Cap Index",
    openDate: "14 Dec 2026",
    closeDate: "28 Dec 2026",
    allotmentDate: "04 Jan 2027",
    minInvest: "₹100",
    status: "● Live NFO"
  },
  {
    amc: "Edelweiss Mutual Fund",
    name: "Edelweiss BSE Midcap 150 Momentum 30 ETF",
    category: "Smart Beta / Momentum ETF",
    openDate: "14 Dec 2026",
    closeDate: "28 Dec 2026",
    allotmentDate: "04 Jan 2027",
    minInvest: "₹5,000",
    status: "● Live NFO"
  },
  {
    amc: "Canara Robeco Mutual Fund",
    name: "Canara Robeco Innovation Fund",
    category: "Thematic Equity",
    openDate: "08 Jan 2027",
    closeDate: "22 Jan 2027",
    allotmentDate: "29 Jan 2027",
    minInvest: "₹5,000",
    status: "● Upcoming NFO"
  },
  {
    amc: "Carnelian Mutual Fund",
    name: "Carnelian Flexi Cap Fund",
    category: "Equity - Flexi Cap",
    openDate: "15 Jan 2027",
    closeDate: "22 Jan 2027",
    allotmentDate: "29 Jan 2027",
    minInvest: "₹5,000",
    status: "● Upcoming NFO"
  }
];

async function fetchManualNCDs() {
  try {
    const res = await fetch("./ncds.json?t=" + Date.now());
    if (!res.ok) return [];

    const json = await res.json();
    const customList = Array.isArray(json) ? json : (json.ncds || json.data || []);

    return customList.map(item => ({
      issuer: item.issuer || item.company || item.name || "Corporate Issuer",
      name: item.issuer || item.company || item.name || "Secured NCD Issue",
      rating: item.rating || "Rated NCD",
      coupon: item.coupon || item.coupon_rate || item.yield || "—",
      maturityDate: item.maturity_date || item.maturityDate || "—",
      security: item.security || item.type || "Secured",
      payout: item.payout || "Monthly",
      faceValue: item.face_value || item.faceValue || "₹1,000",
      minInvest: item.min_investment || item.minInvest || "₹10,000",
      status: item.status
        ? (item.status.startsWith("●") ? item.status : "● " + item.status)
        : "● Active"
    }));
  } catch (err) {
    console.warn("ncds.json load error:", err);
    return [];
  }
}

async function renderOpportunities() {
  const nfoGrid = document.getElementById("nfo-grid");
  const ncdGrid = document.getElementById("ncd-grid");

  if (nfoGrid) {
    let nfoSource = activeNFOs;
    try {
      const nfoRes = await fetch("./nfos.json?t=" + Date.now());
      if (nfoRes.ok) {
        const nfoJson = await nfoRes.json();
        const fetchedList = Array.isArray(nfoJson) ? nfoJson : (nfoJson.nfos || []);
        if (fetchedList.length > 0) {
          nfoSource = fetchedList;
        }
      }
    } catch (e) {
      console.warn("Using fallback activeNFOs:", e);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    displayedNFOList = nfoSource
      .map(nfo => {
        const open = new Date(nfo.openDate);
        const close = new Date(nfo.closeDate);
        open.setHours(0, 0, 0, 0);
        close.setHours(23, 59, 59, 999);

        let dynamicStatus = nfo.status || "● Live NFO";
        if (!isNaN(open) && !isNaN(close)) {
          if (today < open) {
            dynamicStatus = "● Upcoming NFO";
          } else if (today.toDateString() === close.toDateString()) {
            dynamicStatus = "● Closing Today";
          } else if (today >= open && today <= close) {
            dynamicStatus = "● Live NFO";
          } else {
            dynamicStatus = "CLOSED";
          }
        }
        return Object.assign({}, nfo, { dynamicStatus: dynamicStatus });
      })
      .filter(nfo => nfo.dynamicStatus !== "CLOSED");

    setElText("home-nfo-count", displayedNFOList.length + " Active & Upcoming NFOs");

    nfoGrid.innerHTML = displayedNFOList.map(nfo => {
      const msg = encodeURIComponent("Hello Vijora Wealth, I would like details on investing in the *" + nfo.name + "* NFO.");
      return (
        '<div class="opp-card">' +
          '<div>' +
            '<div class="opp-top">' +
              '<span class="opp-tag">' + nfo.category + '</span>' +
              '<span class="opp-status">' + nfo.dynamicStatus + '</span>' +
            '</div>' +
            '<h3 class="opp-title">' + nfo.name + '</h3>' +
            '<div class="opp-metrics">' +
              '<div class="metric-item"><span>NFO Period</span><strong>' + nfo.openDate + ' - ' + nfo.closeDate + '</strong></div>' +
              '<div class="metric-item"><span>Allotment Date</span><strong>' + (nfo.allotmentDate || "—") + '</strong></div>' +
              '<div class="metric-item"><span>Min. Investment</span><strong>' + nfo.minInvest + '</strong></div>' +
              '<div class="metric-item"><span>Offer Price</span><strong>₹10 / Unit</strong></div>' +
              '<div class="metric-item" style="grid-column: span 2;"><span>Fund House</span><strong>' + nfo.amc + '</strong></div>' +
            '</div>' +
          '</div>' +
          '<a href="' + WA_HOST + '/' + WHATSAPP_NUMBER + '?text=' + msg + '" target="_blank" class="opp-cta">' +
            '📲 Apply / Details on WhatsApp' +
          '</a>' +
        '</div>'
      );
    }).join("");
  }

  if (ncdGrid) {
    displayedNCDList = await fetchManualNCDs();
    if (displayedNCDList.length === 0) {
      ncdGrid.innerHTML = '<p style="color:#64748b; padding:12px;">No active NCD issues are currently listed.</p>';
      return;
    }

    ncdGrid.innerHTML = displayedNCDList.map(ncd => {
      const msg = encodeURIComponent(
        "Hello Vijora Wealth, I would like details on investing in the *" + ncd.name + "* NCD (Coupon: " + ncd.coupon + ", Maturity: " + ncd.maturityDate + ", Min. Investment: " + ncd.minInvest + ")."
      );
      return (
        '<div class="opp-card">' +
          '<div>' +
            '<div class="opp-top">' +
              '<span class="opp-tag">Rating: ' + ncd.rating + '</span>' +
              '<span class="opp-status">' + ncd.status + '</span>' +
            '</div>' +
            '<h3 class="opp-title">' + ncd.name + '</h3>' +
            '<div class="opp-metrics">' +
              '<div class="metric-item"><span>Coupon Rate</span><strong style="color:#059669;">' + ncd.coupon + '</strong></div>' +
              '<div class="metric-item"><span>Maturity Date</span><strong>' + ncd.maturityDate + '</strong></div>' +
              '<div class="metric-item"><span>Security</span><strong>' + ncd.security + '</strong></div>' +
              '<div class="metric-item"><span>Payout</span><strong>' + ncd.payout + '</strong></div>' +
              '<div class="metric-item"><span>Face Value</span><strong>' + ncd.faceValue + '</strong></div>' +
              '<div class="metric-item"><span>Min. Investment</span><strong>' + ncd.minInvest + '</strong></div>' +
            '</div>' +
          '</div>' +
          '<a href="' + WA_HOST + '/' + WHATSAPP_NUMBER + '?text=' + msg + '" target="_blank" class="opp-cta">' +
            '📲 Request NCD Form on WhatsApp' +
          '</a>' +
        '</div>'
      );
    }).join("");
  }
}

// ==================== 7. ALL-IN-ONE LATEST NFO JPG POSTER DOWNLOAD & SHARE ====================
function buildAllNfoCanvas() {
  const list = displayedNFOList.length > 0 ? displayedNFOList : activeNFOs;
  const W = 1080;
  const headerH = 190;
  const rowH = 128;
  const footerH = 135;
  const H = headerH + (list.length * rowH) + footerH + 40;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#0a192f";
  ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, headerH, W, 6);

  drawBrandShieldOnCanvas(ctx, 48, 28, 92);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 36px Georgia, serif";
  ctx.fillText("VIJORA WEALTH", 156, 68);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("YOUR WEALTH, OUR COMMITMENT", 158, 96);

  ctx.fillStyle = "rgba(212, 175, 55, 0.18)";
  ctx.fillRect(156, 114, 520, 36);
  ctx.strokeStyle = "#d4af37";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(156, 114, 520, 36);
  ctx.fillStyle = "#f7e488";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("LATEST NEW FUND OFFERS (NFO)  •  OFFER PRICE: ₹10/UNIT", 172, 138);

  const todayStr = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("Updated: " + todayStr, W - 48, 56);
  ctx.fillStyle = "#f7e488";
  ctx.fillText(ARN_NUMBER, W - 48, 82);
  ctx.textAlign = "left";

  list.forEach((nfo, idx) => {
    const y = headerH + 24 + (idx * rowH);
    const cardW = W - 96;
    const cardH = rowH - 16;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(48, y, cardW, cardH);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(48, y, cardW, cardH);

    ctx.fillStyle = "#d4af37";
    ctx.fillRect(48, y, 7, cardH);

    ctx.fillStyle = "#0a192f";
    ctx.font = "bold 21px sans-serif";
    ctx.fillText(nfo.name, 74, y + 36);

    ctx.fillStyle = "#64748b";
    ctx.font = "15px sans-serif";
    ctx.fillText(nfo.amc + "  •  " + nfo.category, 74, y + 62);

    ctx.fillStyle = "#1e293b";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("📅 Open: " + nfo.openDate + "   |   Close: " + nfo.closeDate + "   |   Min: " + nfo.minInvest, 74, y + 90);

    const statusText = (nfo.dynamicStatus || nfo.status || "Live NFO").replace("● ", "").toUpperCase();
    const isClosing = statusText.includes("CLOSING");
    const isUpcoming = statusText.includes("UPCOMING");

    ctx.fillStyle = isClosing ? "#fef3c7" : (isUpcoming ? "#e0e7ff" : "#dcfce7");
    ctx.fillRect(W - 235, y + 22, 165, 34);
    ctx.fillStyle = isClosing ? "#92400e" : (isUpcoming ? "#1e40af" : "#166534");
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(statusText, W - 152, y + 44);
    ctx.textAlign = "left";
  });

  const fy = H - footerH;
  ctx.fillStyle = "#0a192f";
  ctx.fillRect(0, fy, W, footerH);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, fy, W, 4);

  ctx.fillStyle = "#f7e488";
  ctx.font = "bold 19px sans-serif";
  ctx.fillText("Invest Now with VIJORA WEALTH (" + ARN_NUMBER + ")", 48, fy + 40);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("📞 Call / WhatsApp: +91 96088 88804    |    ✉ " + CONTACT_EMAIL + "    |    🌐 vijorawealth.com", 48, fy + 72);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "13px sans-serif";
  ctx.fillText("Disclaimer: Mutual Fund investments are subject to market risks. Please read all scheme related documents carefully before investing.", 48, fy + 104);

  return canvas;
}

function downloadAllNfoPoster(isShare) {
  const canvas = buildAllNfoCanvas();
  const filename = "Vijora_Wealth_Latest_NFOs_" + new Date().toISOString().slice(0, 10) + ".jpg";
  handlePosterExport(canvas, filename, "VIJORA WEALTH (" + ARN_NUMBER + ") — Latest Active NFOs", !!isShare);
}

// ==================== 8. ALL-IN-ONE HIGH-YIELD NCD JPG POSTER DOWNLOAD & SHARE ====================
function buildAllNcdCanvas() {
  const list = displayedNCDList.length > 0 ? displayedNCDList : [
    { name: "No Active NCDs Listed", rating: "—", coupon: "—", maturityDate: "—", security: "Secured", payout: "Monthly", minInvest: "₹10,000", status: "Active" }
  ];
  const W = 1080;
  const headerH = 190;
  const rowH = 128;
  const footerH = 135;
  const H = headerH + (list.length * rowH) + footerH + 40;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#0a192f";
  ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, headerH, W, 6);

  drawBrandShieldOnCanvas(ctx, 48, 28, 92);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 36px Georgia, serif";
  ctx.fillText("VIJORA WEALTH", 156, 68);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("YOUR WEALTH, OUR COMMITMENT", 158, 96);

  ctx.fillStyle = "rgba(212, 175, 55, 0.18)";
  ctx.fillRect(156, 114, 540, 36);
  ctx.strokeStyle = "#d4af37";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(156, 114, 540, 36);
  ctx.fillStyle = "#f7e488";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("HIGH-YIELD CORPORATE NCDs  •  FIXED INCOME BONDS", 172, 138);

  const todayStr = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("Updated: " + todayStr, W - 48, 56);
  ctx.fillStyle = "#f7e488";
  ctx.fillText(ARN_NUMBER, W - 48, 82);
  ctx.textAlign = "left";

  list.forEach((ncd, idx) => {
    const y = headerH + 24 + (idx * rowH);
    const cardW = W - 96;
    const cardH = rowH - 16;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(48, y, cardW, cardH);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(48, y, cardW, cardH);

    ctx.fillStyle = "#d4af37";
    ctx.fillRect(48, y, 7, cardH);

    ctx.fillStyle = "#0a192f";
    ctx.font = "bold 21px sans-serif";
    ctx.fillText(ncd.name, 74, y + 36);

    ctx.fillStyle = "#64748b";
    ctx.font = "15px sans-serif";
    ctx.fillText("Rating: " + ncd.rating + "  •  " + ncd.security + "  •  Payout: " + ncd.payout, 74, y + 62);

    ctx.fillStyle = "#1e293b";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("📅 Maturity: " + ncd.maturityDate + "   |   Min. Investment: " + ncd.minInvest + "   |   Face Value: " + (ncd.faceValue || "₹1,000"), 74, y + 90);

    ctx.fillStyle = "#dcfce7";
    ctx.fillRect(W - 245, y + 20, 175, 42);
    ctx.fillStyle = "#166534";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(ncd.coupon, W - 157, y + 47);
    ctx.textAlign = "left";
  });

  const fy = H - footerH;
  ctx.fillStyle = "#0a192f";
  ctx.fillRect(0, fy, W, footerH);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, fy, W, 4);

  ctx.fillStyle = "#f7e488";
  ctx.font = "bold 19px sans-serif";
  ctx.fillText("Apply for NCDs with VIJORA WEALTH (" + ARN_NUMBER + ")", 48, fy + 40);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("📞 Call / WhatsApp: +91 96088 88804    |    ✉ " + CONTACT_EMAIL + "    |    🌐 vijorawealth.com", 48, fy + 72);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "13px sans-serif";
  ctx.fillText("Disclaimer: Corporate NCD investments are subject to credit and market risks. Read offer documents carefully before investing.", 48, fy + 104);

  return canvas;
}

function downloadAllNcdPoster(isShare) {
  const canvas = buildAllNcdCanvas();
  const filename = "Vijora_Wealth_High_Yield_NCDs_" + new Date().toISOString().slice(0, 10) + ".jpg";
  handlePosterExport(canvas, filename, "VIJORA WEALTH (" + ARN_NUMBER + ") — High-Yield Corporate NCDs", !!isShare);
}

// ==================== 9. SIP & LUMPSUM CALCULATOR (+ JPG POSTER) ====================
let calcMode = "sip";

function setCalcMode(mode) {
  calcMode = mode;
  document.getElementById("mode-sip").classList.toggle("active", mode === "sip");
  document.getElementById("mode-lumpsum").classList.toggle("active", mode === "lumpsum");

  const label = document.getElementById("calc-amount-label");
  const slider = document.getElementById("calc-amount");
  if (mode === "sip") {
    label.textContent = "Monthly SIP Amount";
    slider.min = 500;
    slider.max = 200000;
    slider.step = 500;
    slider.value = 10000;
  } else {
    label.textContent = "One-Time Lumpsum Amount";
    slider.min = 5000;
    slider.max = 5000000;
    slider.step = 5000;
    slider.value = 100000;
  }
  updateCalculator();
}

function updateCalculator() {
  const amtEl = document.getElementById("calc-amount");
  if (!amtEl) return;

  const amount = parseFloat(amtEl.value);
  const rate = parseFloat(document.getElementById("calc-rate").value);
  const years = parseInt(document.getElementById("calc-years").value, 10);

  setElText("calc-amount-display", "₹" + amount.toLocaleString("en-IN"));
  setElText("calc-rate-display", rate + "%");
  setElText("calc-years-display", years +
