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

const activeNFOs = [
  { amc: "HDFC Mutual Fund", name: "HDFC BSE Capital Markets ETF", category: "Sectoral / Capital Markets ETF", openDate: "24 Dec 2026", closeDate: "04 Jan 2027", allotmentDate: "11 Jan 2027", minInvest: "₹500", status: "● Live NFO" },
  { amc: "Motilal Oswal Mutual Fund", name: "Motilal Oswal Nifty Energy Index Fund", category: "Thematic Index Fund", openDate: "22 Dec 2026", closeDate: "31 Dec 2026", allotmentDate: "07 Jan 2027", minInvest: "₹500 (SIP/Lumpsum)", status: "● Live NFO" },
  { amc: "quant Mutual Fund", name: "quant Money Market Fund", category: "Debt - Money Market", openDate: "16 Dec 2026", closeDate: "30 Dec 2026", allotmentDate: "06 Jan 2027", minInvest: "₹5,000", status: "● Live NFO" },
  { amc: "Bandhan Mutual Fund", name: "Bandhan Nifty India Defence Index Fund", category: "Sectoral / Defence", openDate: "14 Dec 2026", closeDate: "28 Dec 2026", allotmentDate: "04 Jan 2027", minInvest: "₹1,000", status: "● Live NFO" },
  { amc: "Axis Mutual Fund", name: "Axis Nifty MidSmallcap 400 Index Fund", category: "Mid & Small Cap Index", openDate: "14 Dec 2026", closeDate: "28 Dec 2026", allotmentDate: "04 Jan 2027", minInvest: "₹100", status: "● Live NFO" },
  { amc: "Edelweiss Mutual Fund", name: "Edelweiss BSE Midcap 150 Momentum 30 ETF", category: "Smart Beta / Momentum ETF", openDate: "14 Dec 2026", closeDate: "28 Dec 2026", allotmentDate: "04 Jan 2027", minInvest: "₹5,000", status: "● Live NFO" },
  { amc: "Canara Robeco Mutual Fund", name: "Canara Robeco Innovation Fund", category: "Thematic Equity", openDate: "08 Jan 2027", closeDate: "22 Jan 2027", allotmentDate: "29 Jan 2027", minInvest: "₹5,000", status: "● Upcoming NFO" },
  { amc: "Carnelian Mutual Fund", name: "Carnelian Flexi Cap Fund", category: "Equity - Flexi Cap", openDate: "15 Jan 2027", closeDate: "22 Jan 2027", allotmentDate: "29 Jan 2027", minInvest: "₹5,000", status: "● Upcoming NFO" }
];

const fallbackNCDs = [
  { issuer: "Muthoot Finance Ltd", name: "Muthoot Finance Ltd Secured NCD", rating: "CRISIL AA+/Stable", coupon: "9.75% p.a.", maturityDate: "36 / 60 Months", security: "Secured", payout: "Monthly / Annual", faceValue: "₹1,000", minInvest: "₹10,000", status: "● Active" },
  { issuer: "Shriram Finance Ltd", name: "Shriram Finance Ltd Secured NCD", rating: "ICRA AA/Stable", coupon: "10.15% p.a.", maturityDate: "36 / 60 Months", security: "Secured", payout: "Monthly / Cumulative", faceValue: "₹1,000", minInvest: "₹10,000", status: "● Active" }
];

async function fetchManualNCDs() {
  try {
    const res = await fetch("./ncds.json?t=" + Date.now());
    if (!res.ok) { return fallbackNCDs; }
    const json = await res.json();
    const list = Array.isArray(json) ? json : (json.ncds || json.data || []);
    if (list.length === 0) { return fallbackNCDs; }
    return list.map(function(item) {
      return {
        issuer: item.issuer || item.company || item.name || "Corporate Issuer",
        name: item.issuer || item.company || item.name || "Secured NCD Issue",
        rating: item.rating || "Rated NCD",
        coupon: item.coupon || item.coupon_rate || item.yield || "—",
        maturityDate: item.maturity_date || item.maturityDate || "—",
        security: item.security || item.type || "Secured",
        payout: item.payout || "Monthly",
        faceValue: item.face_value || item.faceValue || "₹1,000",
        minInvest: item.min_investment || item.minInvest || "₹10,000",
        status: item.status ? "● " + item.status.replace("● ", "") : "● Active"
      };
    });
  } catch (err) {
    return fallbackNCDs;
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
        const fetched = Array.isArray(nfoJson) ? nfoJson : (nfoJson.nfos || []);
        if (fetched.length > 0) { nfoSource = fetched; }
      }
    } catch (e) {}

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    displayedNFOList = nfoSource.map(function(nfo) {
      const open = new Date(nfo.openDate);
      const close = new Date(nfo.closeDate);
      open.setHours(0, 0, 0, 0);
      close.setHours(23, 59, 59, 999);
      let dynamicStatus = nfo.status || "● Live NFO";
      if (!isNaN(open) && !isNaN(close)) {
        if (today < open) { dynamicStatus = "● Upcoming NFO"; }
        else if (today.toDateString() === close.toDateString()) { dynamicStatus = "● Closing Today"; }
        else if (today >= open && today <= close) { dynamicStatus = "● Live NFO"; }
        else { dynamicStatus = "CLOSED"; }
      }
      return Object.assign({}, nfo, { dynamicStatus: dynamicStatus });
    }).filter(function(nfo) { return nfo.dynamicStatus !== "CLOSED"; });

    setElText("home-nfo-count", displayedNFOList.length + " Active & Upcoming NFOs");

    nfoGrid.innerHTML = displayedNFOList.map(function(nfo) {
      const msg = encodeURIComponent("Hello Vijora Wealth, details on *" + nfo.name + "* NFO.");
      const waUrl = WA_HOST + "/" + WHATSAPP_NUMBER + "?text=" + msg;
      return '<div class="opp-card"><div><div class="opp-top"><span class="opp-tag">' + nfo.category + '</span><span class="opp-status">' + nfo.dynamicStatus + '</span></div><h3 class="opp-title">' + nfo.name + '</h3><div class="opp-metrics"><div class="metric-item"><span>NFO Period</span><strong>' + nfo.openDate + ' - ' + nfo.closeDate + '</strong></div><div class="metric-item"><span>Allotment Date</span><strong>' + (nfo.allotmentDate || "—") + '</strong></div><div class="metric-item"><span>Min. Investment</span><strong>' + nfo.minInvest + '</strong></div><div class="metric-item"><span>Offer Price</span><strong>₹10 / Unit</strong></div><div class="metric-item" style="grid-column:span 2;"><span>Fund House</span><strong>' + nfo.amc + '</strong></div></div></div><a href="' + waUrl + '" target="_blank" class="opp-cta">📲 Apply / Details on WhatsApp</a></div>';
    }).join("");
  }

  if (ncdGrid) {
    displayedNCDList = await fetchManualNCDs();
    ncdGrid.innerHTML = displayedNCDList.map(function(ncd) {
      const msg = encodeURIComponent("Hello Vijora Wealth, details on *" + ncd.name + "* NCD (" + ncd.coupon + ").");
      const waUrl = WA_HOST + "/" + WHATSAPP_NUMBER + "?text=" + msg;
      return '<div class="opp-card"><div><div class="opp-top"><span class="opp-tag">Rating: ' + ncd.rating + '</span><span class="opp-status">' + ncd.status + '</span></div><h3 class="opp-title">' + ncd.name + '</h3><div class="opp-metrics"><div class="metric-item"><span>Coupon Rate</span><strong style="color:#059669;">' + ncd.coupon + '</strong></div><div class="metric-item"><span>Maturity Date</span><strong>' + ncd.maturityDate + '</strong></div><div class="metric-item"><span>Security</span><strong>' + ncd.security + '</strong></div><div class="metric-item"><span>Payout</span><strong>' + ncd.payout + '</strong></div><div class="metric-item"><span>Face Value</span><strong>' + ncd.faceValue + '</strong></div><div class="metric-item"><span>Min. Investment</span><strong>' + ncd.minInvest + '</strong></div></div></div><a href="' + waUrl + '" target="_blank" class="opp-cta">📲 Request NCD Form on WhatsApp</a></div>';
    }).join("");
  }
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
    statusEl.textContent = "⏳ Loading Schemes from nav_data.json...";
    statusEl.style.color = "#d97706";
  }

  try {
    const res = await fetch("./nav_data.json?t=" + Date.now());
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json)) {
        const seen = new Set();
        for (let i = 0; i < json.length; i++) {
          const item = json[i];
          const code = String(item.c || item.schemeCode || "");
          const name = item.n || item.schemeName || "";
          if (code && name) {
            localNavMap[code] = item;
            if (!seen.has(code)) {
              seen.add(code);
              allSchemes.push({ schemeCode: code, schemeName: name });
            }
          }
        }
      }
    }
  } catch (e) {}

  if (allSchemes.length > 0) {
    if (statusEl) {
      statusEl.textContent = "✓ Ready! (" + allSchemes.length.toLocaleString() + " Schemes from nav_data.json)";
      statusEl.style.color = "#059669";
    }
    return;
  }

  try {
    const res = await fetch(MF_HOST);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        for (let i = 0; i < data.length; i++) {
          const item = data[i];
          const code = String(item.schemeCode || item.c || "");
          const name = item.schemeName || item.n || "";
          if (code && name) {
            allSchemes.push({ schemeCode: code, schemeName: name });
          }
        }
      }
    }
  } catch (e) {}

  if (statusEl) {
    if (allSchemes.length > 0) {
      statusEl.textContent = "✓ Live Search Ready! (" + allSchemes.length.toLocaleString() + " Schemes)";
    } else {
      statusEl.textContent = "✓ Live Search Ready! Type the fund name.";
    }
    statusEl.style.color = "#059669";
  }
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
      const matches = allSchemes.filter(function(s) {
        const lower = s.schemeName.toLowerCase();
        return words.every(function(w) { return lower.includes(w); });
      }).slice(0, 60);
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
        dropdown.innerHTML = '<div class="search-item">⚠ Unable to fetch right now</div>';
      }
    }, 250);
  });
}

function renderSearchDropdown(list) {
  if (!dropdown) { return; }
  if (!list || list.length === 0) {
    dropdown.innerHTML = '<div class="search-item">No scheme found — check spelling</div>';
  } else {
    dropdown.innerHTML = list.map(function(m) {
      return '<div class="search-item" onclick="selectScheme(\'' + m.schemeCode + '\')">' + m.schemeName + '</div>';
    }).join("");
  }
  dropdown.style.display = "block";
}

document.addEventListener("click", function(e) {
  if (dropdown && !e.target.closest(".search-wrapper")) {
    dropdown.style.display = "none";
  }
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
  setElText("nav-date", "Fetching NAV history...");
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

  const localItem = localNavMap[code];
  const matched = allSchemes.find(function(s) { return String(s.schemeCode) === code; });
  const displayName = (localItem && localItem.n) || (matched && matched.schemeName) || "Loading scheme...";
  const displayAmc = (localItem && localItem.a) || "AMFI Verified";
  setElText("scheme-name", displayName);
  setElText("scheme-meta", displayAmc + "  |  Scheme Code: " + code);

  if (localItem && localItem.v && !isNaN(parseFloat(localItem.v))) {
    const vNum = parseFloat(localItem.v);
    setElText("latest-nav", "₹" + vNum.toFixed(4));
    setElText("nav-date", "As of " + (localItem.d || "Latest AMFI"));
  } else {
    setElText("latest-nav", "Loading…");
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(MF_HOST + "/" + code);
      if (!res.ok) { throw new Error("Busy"); }
      const json = await res.json();
      if (!json || !Array.isArray(json.data) || json.data.length === 0) { throw new Error("Empty"); }
      schemeCache[code] = json;
      applySchemeData(json);
      return;
    } catch (e) {
      if (attempt < 3) {
        await new Promise(function(r) { setTimeout(r, 900); });
      }
    }
  }

  const chartBox = document.getElementById("svg-chart-box");
  if (chartBox) {
    chartBox.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748b;font-size:0.9rem;">Historical chart temporarily unavailable from AMFI server.</div>';
  }
}

function applySchemeData(json) {
  const meta = json.meta || {};
  const schemeCode = meta.scheme_code || "";
  const isin = meta.isin_growth || meta.isin_div_reinvestment || "";
  const metaParts = [meta.scheme_category || "Mutual Fund", meta.fund_house || "AMFI Verified", schemeCode ? "Scheme Code: " + schemeCode : "", isin ? "ISIN: " + isin : ""].filter(Boolean);

  setElText("scheme-name", meta.scheme_name || "Mutual Fund Scheme");
  setElText("scheme-meta", metaParts.
