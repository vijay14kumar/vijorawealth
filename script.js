const WHATSAPP_NUMBER = "919608888804";
const ARN_NUMBER = "ARN-12345";
const CONTACT_EMAIL = "vijay14kumar@gmail.com";
const MF_HOST = "https://mfapi.in";
const WA_HOST = "https://wa.me";

let allSchemes = [];
let localNavMap = {};
let schemeCache = {};
let currentNavHistory = [];
let displayedNFOList = [];
let displayedNCDList = [];

function setElText(id, text) {
  const el = document.getElementById(id);
  if (el) { el.textContent = text; }
}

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
  if (modal) { modal.style.display = "none"; }
}

async function handlePosterExport(canvas, filename, captionText, isShare) {
  if (!canvas) { return; }
  if (!isShare) {
    triggerCanvasDownload(canvas, filename);
    return;
  }
  canvas.toBlob(async function(blob) {
    if (!blob) { return; }
    const file = new File([blob], filename, { type: "image/jpeg" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Vijora Wealth", text: captionText });
        return;
      } catch (err) {
        if (err.name === "AbortError") { return; }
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
        copyBtn.onclick = function() {
          canvas.toBlob(async function(pngBlob) {
            try {
              await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
              copyBtn.textContent = "✅ Image Copied! Paste in WhatsApp";
            } catch (e) {
              copyBtn.textContent = "✓ Attach Downloaded JPG in WhatsApp";
            }
          }, "image/png");
        };
      }
    }
  }, "image/jpeg", 0.95);
}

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
    const res = await fetch(MF_HOST);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 1000) {
        const existingCodes = new Set(allSchemes.map(function(s) { return String(s.schemeCode); }));
        for (let i = 0; i < data.length; i++) {
          const item = data[i];
          const code = String(item.c || item.schemeCode);
          const name = item.n || item.schemeName;
          if (!existingCodes.has(code) && name) {
            existingCodes.add(code);
            allSchemes.push({ schemeCode: code, schemeName: name });
          }
        }
      }
    }
  } catch (e) {}
  if (statusEl) {
    if (allSchemes.length > 0) {
      statusEl.textContent = "✓ Live Search Ready! (" + allSchemes.length.toLocaleString() + " Schemes) Type the fund name.";
    } else {
      statusEl.textContent = "✓ Live Search Ready! Type the fund name.";
    }
    statusEl.style.color = "#059669";
  }
}

async function loadLocalBackupJson() {
  try {
    const res = await fetch("./nav_data.json?v=" + new Date().toISOString().slice(0, 10));
    if (!res.ok) { return; }
    const json = await res.json();
    if (!json) { return; }
    const existingCodes = new Set(allSchemes.map(function(s) { return String(s.schemeCode); }));
    if (Array.isArray(json)) {
      json.forEach(function(item) {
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
      Object.keys(source).forEach(function(k) {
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
  } catch (e) {}
}

let searchTimeout = null;
const searchInput = document.getElementById("fund-search");
const dropdown = document.getElementById("search-results");

if (searchInput && dropdown) {
  searchInput.addEventListener("input", function() {
    clearTimeout(searchTimeout);
    const query = searchInput.value.trim();
    if (query.length < 2) {
      dropdown.style.display = "none";
      return;
    }
    const words = query.toLowerCase().split(/\s+/);
    if (allSchemes.length > 0) {
      const matches = allSchemes.filter(function(s) { return words.every(function(w) { return s.schemeName.toLowerCase().includes(w); }); }).slice(0, 60);
      renderSearchDropdown(matches);
      return;
    }
    dropdown.innerHTML = '<div class="search-item">🔍 Searching "' + query + '"...</div>';
    dropdown.style.display = "block";
    searchTimeout = setTimeout(async function() {
      try {
        const res = await fetch(MF_HOST + "/search?q=" + encodeURIComponent(query));
        const apiMatches = await res.json();
        renderSearchDropdown((apiMatches || []).slice(0, 60));
      } catch (err) {
        dropdown.innerHTML = '<div class="search-item">⚠ Server busy, please try again</div>';
      }
    }, 250);
  });
}

function renderSearchDropdown(list) {
  if (!dropdown) { return; }
  if (!list || list.length === 0) {
    dropdown.innerHTML = '<div class="search-item">No scheme found — please check spelling</div>';
  } else {
    dropdown.innerHTML = list.map(function(m) { return '<div class="search-item" onclick="selectScheme(\'' + m.schemeCode + '\')">' + m.schemeName + '</div>'; }).join("");
  }
  dropdown.style.display = "block";
}

document.addEventListener("click", function(e) {
  if (dropdown && !e.target.closest(".search-wrapper")) { dropdown.style.display = "none"; }
});

function selectScheme(code) {
  if (dropdown) { dropdown.style.display = "none"; }
  if (searchInput) { searchInput.value = ""; }
  loadSchemeDetails(code);
}

function selectQuickFund(code) {
  loadSchemeDetails(code);
}

function resetMetricsUI() {
  const fields = ["latest-nav", "return-max", "week-52-range", "ret-1m", "ret-3m", "ret-6m", "ret-1y", "ret-3y", "ret-5y", "lump-1y", "lump-3y", "lump-5y"];
  fields.forEach(function(id) { setElText(id, "—"); });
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

async function loadSchemeDetails(code) {
  code = String(code);
  const reportBox = document.getElementById("scheme-report-area");
  if (reportBox) { reportBox.style.display = "block"; }
  if (schemeCache[code]) {
    applySchemeData(schemeCache[code]);
    return;
  }
  resetMetricsUI();
  const matchedScheme = allSchemes.find(function(s) { return String(s.schemeCode) === code; });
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
      setElText("nav-date", "As of " + navDate + " (Loading chart...)");
    }
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(MF_HOST + "/" + code);
      if (!res.ok) { throw new Error("Server busy"); }
      const json = await res.json();
      if (!json || !Array.isArray(json.data) || json.data.length === 0) { throw new Error("Empty"); }
      schemeCache[code] = json;
      applySchemeData(json);
      return;
    } catch (e) {
      if (attempt < 3) { await new Promise(function(r) { setTimeout(r, 1000); }); }
    }
  }
}

function applySchemeData(json) {
  const meta = json.meta || {};
  const schemeCode = meta.scheme_code || json.schemeCode || json.c || "";
  const isin = meta.isin_growth || meta.isin_div_reinvestment || "";
  const metaParts = [meta.scheme_category || "Mutual Fund", meta.fund_house || "AMFI Verified", schemeCode ? "Scheme Code: " + schemeCode : "", isin ? "ISIN: " + isin : ""].filter(Boolean);
  setElText("scheme-name", meta.scheme_name || json.schemeName || json.n || "Mutual Fund Scheme");
  setElText("scheme-meta", metaParts.join("  |  "));

  currentNavHistory = json.data.map(function(d) {
    const parts = d.date.split("-");
    return { dateStr: d.date, dateObj: new Date(parts[2] + "-" + parts[1] + "-" + parts[0]), nav: parseFloat(d.nav) };
  }).filter(function(d) { return !isNaN(d.nav) && !isNaN(d.dateObj.getTime()); }).reverse();

  if (currentNavHistory.length === 0) { return; }
  document.querySelectorAll(".range-btn[data-range]").forEach(function(b) { b.classList.remove("active"); });
  const defaultBtn = document.querySelector('.range-btn[data-range="1Y"]');
  if (defaultBtn) { defaultBtn.classList.add("active"); }
  calculateMetrics();
  renderSvgGraph("1Y");
}

function getNavDaysAgo(days) {
  const latest = currentNavHistory[currentNavHistory.length - 1];
  const targetTime = latest.dateObj.getTime() - days * 86400000;
  let closest = currentNavHistory[0];
  for (let i = 0; i < currentNavHistory.length; i++) {
    if (currentNavHistory[i].dateObj.getTime() <= targetTime) { closest = currentNavHistory[i]; }
    else { break; }
  }
  return closest;
}

function formatPct(val) {
  if (val === null || isNaN(val)) { return "—"; }
  return (val >= 0 ? "+" : "") + val.toFixed(2) + "%";
}

function setPctWithColor(id, val) {
  const el = document.getElementById(id);
  if (!el) { return; }
  el.textContent = formatPct(val);
  el.style.color = (val === null || isNaN(val)) ? "#64748b" : (val >= 0 ? "#059669" : "#dc2626");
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

  const oneYearAgoTime = latest.dateObj.getTime() - 365 * 86400000;
  const last1YData = currentNavHistory.filter(function(d) { return d.dateObj.getTime() >= oneYearAgoTime; });
  const navs1Y = (last1YData.length > 0 ? last1YData : currentNavHistory).map(function(d) { return d.nav; });
  setElText("week-52-range", "₹" + Math.min.apply(null, navs1Y).toFixed(2) + " / ₹" + Math.max.apply(null, navs1Y).toFixed(2));

  function calcAbs(days) {
    const old = getNavDaysAgo(days);
    if (latest.dateObj.getTime() - old.dateObj.getTime() < days * 0.75 * 86400000) { return null; }
    return ((latest.nav - old.nav) / old.nav) * 100;
  }

  function calcCagr(years) {
    const days = years * 365.25;
    const old = getNavDaysAgo(days);
    const actualYears = (latest.dateObj - old.dateObj) / (365.25 * 86400000);
    if (actualYears < years * 0.85) { return null; }
    return (Math.pow(latest.nav / old.nav, 1 / actualYears) - 1) * 100;
  }

  const r1m = calcAbs(30);
  const r3m = calcAbs(90);
  const r6m = calcAbs(180);
  const r1y = calcAbs(365);
  const r3y = calcCagr(3);
  const r5y = calcCagr(5);

  const totalYears = (latest.dateObj - first.dateObj) / (365.25 * 86400000);
  const rMax = totalYears >= 1 ? (Math.pow(latest.nav / first.nav, 1 / totalYears) - 1) * 100 : ((latest.nav - first.nav) / first.nav) * 100;
  setElText("return-max", formatPct(rMax) + (totalYears >= 1 ? " CAGR" : ""));

  setPctWithColor("ret-1m", r1m);
  setPctWithColor("ret-3m", r3m);
  setPctWithColor("ret-6m", r6m);
  setPctWithColor("ret-1y", r1y);
  setPctWithColor("ret-3y", r3y);
  setPctWithColor("ret-5y", r5y);

  function setLump(id, ret, isCagr, yrs) {
    const el = document.getElementById(id);
    if (!el) { return; }
    if (ret === null || isNaN(ret)) { el.textContent = "—"; return; }
    const val = isCagr ? 100000 * Math.pow(1 + ret / 100, yrs) : 100000 * (1 + ret / 100);
    el.textContent = "₹" + Math.round(val).toLocaleString("en-IN");
  }
  setLump("lump-1y", r1y, false, 1);
  setLump("lump-3y", r3y, true, 3);
  setLump("lump-5y", r5y, true, 5);
}

document.querySelectorAll(".range-btn[data-range]").forEach(function(btn) {
  btn.addEventListener("click", function() {
    document.querySelectorAll(".range-btn[data-range]").forEach(function(b) { b.classList.remove("active"); });
    btn.classList.add("active");
    renderSvgGraph(btn.dataset.range);
  });
});

function renderSvgGraph(range) {
  const container = document.getElementById("svg-chart-box");
  const labelEl = document.getElementById("chart-range-label");
  if (!container || currentNavHistory.length === 0) { return; }

  const latest = currentNavHistory[currentNavHistory.length - 1];
  let days = 365;
  let titleText = "NAV Growth (1 Year)";
  if (range === "1M") { days = 30; titleText = "NAV Growth (1 Month)"; }
  if (range === "3M") { days = 90; titleText = "NAV Growth (3 Months)"; }
  if (range === "6M") { days = 180; titleText = "NAV Growth (6 Months)"; }
  if (range === "3Y") { days = 1095; titleText = "NAV Growth (3 Years)"; }
