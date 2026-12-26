// ==================== 0. TAB SWITCHING ====================
function switchSection(tabName) {
  var sections = ["home", "mf", "nfo", "ncd", "calc"];
  for (var i = 0; i < sections.length; i++) {
    var sec = document.getElementById("section-" + sections[i]);
    var tab = document.getElementById("tab-" + sections[i]);
    if (sec) { sec.style.display = "none"; }
    if (tab) { tab.classList.remove("active"); }
  }
  var activeSection = document.getElementById("section-" + tabName);
  var activeTab = document.getElementById("tab-" + tabName);
  if (activeSection) { activeSection.style.display = "block"; }
  if (activeTab) { activeTab.classList.add("active"); }
  if (tabName === "mf" && currentNavHistory.length === 0) {
    loadSchemeDetails("151812");
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==================== 1. CONFIGURATION & STATE ====================
var WHATSAPP_NUMBER = "919608888804";
var ARN_NUMBER = "ARN-12345";
var CONTACT_EMAIL = "vijay14kumar@gmail.com";
var MF_HOST = ["https:/", "api.mfapi.in", "mf"].join("/");
var WA_HOST = ["https:/", "wa.me"].join("/");

var allSchemes = [];
var localNavMap = {};
var schemeCache = {};
var currentNavHistory = [];
var displayedNFOList = [];
var displayedNCDList = [];

function setElText(id, text) {
  var el = document.getElementById(id);
  if (el) { el.textContent = text; }
}

// ==================== 2. LOAD NAV_DATA.JSON FIRST ====================
async function initMutualFunds() {
  var statusEl = document.getElementById("search-status");
  if (statusEl) {
    statusEl.textContent = "⏳ Loading schemes from nav_data.json...";
    statusEl.style.color = "#d97706";
  }

  await loadLocalBackupJson();

  if (allSchemes.length > 0) {
    if (statusEl) {
      statusEl.textContent = "✓ Instant Search Ready! (" + allSchemes.length.toLocaleString() + " Schemes from nav_data.json)";
      statusEl.style.color = "#059669";
    }
    return;
  }

  try {
    var res = await fetch(MF_HOST);
    if (res.ok) {
      var data = await res.json();
      if (Array.isArray(data) && data.length > 1000) {
        mergeSchemeLists(data);
        if (statusEl) {
          statusEl.textContent = "✓ Live Search Ready! (" + allSchemes.length.toLocaleString() + " Schemes)";
          statusEl.style.color = "#059669";
        }
        return;
      }
    }
  } catch (e) {}

  if (statusEl) {
    statusEl.textContent = "✓ Live Search Ready! Type the fund name.";
    statusEl.style.color = "#059669";
  }
}

async function loadLocalBackupJson() {
  var paths = ["./nav_data.json", "nav_data.json"];
  for (var p = 0; p < paths.length; p++) {
    try {
      var res = await fetch(paths[p] + "?t=" + Date.now());
      if (!res.ok) { continue; }
      var json = await res.json();
      if (!json) { continue; }

      var existingCodes = new Set(allSchemes.map(function(s) { return String(s.schemeCode); }));

      if (Array.isArray(json)) {
        for (var i = 0; i < json.length; i++) {
          var item = json[i];
          var code = String(item.c || item.schemeCode || item.code || item.scheme_code || "");
          var name = item.n || item.schemeName || item.scheme_name || (item.meta && item.meta.scheme_name) || "";
          if (code) {
            localNavMap[code] = item;
            if (name && !existingCodes.has(code)) {
              existingCodes.add(code);
              allSchemes.push({ schemeCode: code, schemeName: name });
            }
          }
        }
      } else if (typeof json === "object") {
        var source = json.schemes || json.data || json;
        var keys = Object.keys(source);
        for (var k = 0; k < keys.length; k++) {
          var key = keys[k];
          var val = source[key];
          if (!val || typeof val !== "object") { continue; }
          var c = String(val.c || val.schemeCode || val.code || key);
          var n = val.n || val.schemeName || val.scheme_name || (val.meta && val.meta.scheme_name) || "";
          localNavMap[c] = val;
          if (n && !existingCodes.has(c)) {
            existingCodes.add(c);
            allSchemes.push({ schemeCode: c, schemeName: n });
          }
        }
      }
      if (allSchemes.length > 0) { return; }
    } catch (e) {}
  }
}

function mergeSchemeLists(apiList) {
  var existingCodes = new Set(allSchemes.map(function(s) { return String(s.schemeCode); }));
  for (var i = 0; i < apiList.length; i++) {
    var item = apiList[i];
    var code = String(item.c || item.schemeCode || "");
    var name = item.n || item.schemeName || "";
    if (code && name && !existingCodes.has(code)) {
      existingCodes.add(code);
      allSchemes.push({ schemeCode: code, schemeName: name });
    }
  }
}

// ==================== 3. INSTANT SEARCH FROM NAV_DATA.JSON ====================
var searchTimeout = null;
var searchInput = document.getElementById("fund-search");
var dropdown = document.getElementById("search-results");

if (searchInput && dropdown) {
  searchInput.addEventListener("input", function() {
    clearTimeout(searchTimeout);
    var query = searchInput.value.trim();

    if (query.length < 2) {
      dropdown.style.display = "none";
      return;
    }

    var words = query.toLowerCase().split(/\s+/);

    if (allSchemes.length > 0) {
      var matches = allSchemes.filter(function(s) {
        var lower = s.schemeName.toLowerCase();
        return words.every(function(w) { return lower.indexOf(w) !== -1; });
      }).slice(0, 60);
      renderSearchDropdown(matches);
      return;
    }

    dropdown.innerHTML = '<div class="search-item">🔍 Searching "' + query + '"...</div>';
    dropdown.style.display = "block";

    searchTimeout = setTimeout(async function() {
      try {
        var res = await fetch(MF_HOST + "/search?q=" + encodeURIComponent(query));
        var apiMatches = await res.json();
        renderSearchDropdown((apiMatches || []).slice(0, 60));
      } catch (err) {
        dropdown.innerHTML = '<div class="search-item">⚠ Server slow, please try again</div>';
      }
    }, 250);
  });
}

function renderSearchDropdown(list) {
  if (!dropdown) { return; }
  if (!list || list.length === 0) {
    dropdown.innerHTML = '<div class="search-item">No scheme found — please check spelling</div>';
  } else {
    var html = "";
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      html += '<div class="search-item" onclick="selectScheme(\'' + m.schemeCode + '\')">' + m.schemeName + '</div>';
    }
    dropdown.innerHTML = html;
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

// ==================== 4. LOAD SCHEME DETAILS (JSON FIRST + LIVE CHART) ====================
async function loadSchemeDetails(code) {
  code = String(code);

  var reportBox = document.getElementById("scheme-report-area");
  if (reportBox) { reportBox.style.display = "block"; }

  if (schemeCache[code]) {
    applySchemeData(schemeCache[code]);
    return;
  }

  var matchedScheme = allSchemes.find(function(s) { return String(s.schemeCode) === code; });
  var localItem = localNavMap[code];

  var initialName = (localItem && (localItem.n || localItem.schemeName)) || (matchedScheme && matchedScheme.schemeName) || "Loading scheme data...";
  var initialAmc = (localItem && (localItem.a || localItem.amc)) || "AMFI Verified";
  setElText("scheme-name", initialName);
  setElText("scheme-meta", initialAmc + " · Scheme Code: " + code);

  if (localItem) {
    var navVal = parseFloat(localItem.v || localItem.nav || localItem.latest_nav);
    var navDate = localItem.d || localItem.date || localItem.nav_date || "Latest AMFI";
    if (!isNaN(navVal) && navVal > 0) {
      setElText("latest-nav", "₹" + navVal.toFixed(4));
      setElText("nav-date", "As on " + navDate + " (nav_data.json)");
    } else {
      setElText("latest-nav", "Fetching NAV…");
      setElText("nav-date", "As on " + navDate);
    }
    if (Array.isArray(localItem.data) && localItem.data.length > 5) {
      schemeCache[code] = localItem;
      applySchemeData(localItem);
      return;
    }
  } else {
    setElText("latest-nav", "Loading…");
  }

  for (var attempt = 1; attempt <= 3; attempt++) {
    try {
      var controller = new AbortController();
      var timer = setTimeout(function() { controller.abort(); }, 20000);
      var res = await fetch(MF_HOST + "/" + code, { signal: controller.signal });
      clearTimeout(timer);

      if (!res.ok) { throw new Error("Server busy"); }
      var json = await res.json();
      if (!json || !json.data || json.data.length === 0) { return; }

      schemeCache[code] = json;
      applySchemeData(json);
      return;
    } catch (e) {
      if (attempt < 3) {
        await new Promise(function(r) { setTimeout(r, 1200); });
      }
    }
  }
}

function applySchemeData(json) {
  var meta = json.meta || {};
  setElText("scheme-name", meta.scheme_name || json.schemeName || json.n || "Mutual Fund Scheme");
  setElText("scheme-meta", (meta.scheme_category || "Mutual Fund") + " · " + (meta.fund_house || "AMFI Verified"));

  currentNavHistory = json.data
    .map(function(d) {
      var parts = d.date.split("-");
      return {
        dateStr: d.date,
        dateObj: new Date(parts[2] + "-" + parts[1] + "-" + parts[0]),
        nav: parseFloat(d.nav)
      };
    })
    .filter(function(d) { return !isNaN(d.nav); })
    .reverse();

  document.querySelectorAll(".range-btn[data-range]").forEach(function(b) { b.classList.remove("active"); });
  var defaultBtn = document.querySelector('.range-btn[data-range="1Y"]');
  if (defaultBtn) { defaultBtn.classList.add("active"); }

  calculateMetrics();
  renderSvgGraph("1Y");
}

function getNavDaysAgo(days) {
  var latest = currentNavHistory[currentNavHistory.length - 1];
  var targetTime = latest.dateObj.getTime() - days * 24 * 60 * 60 * 1000;
  var closest = currentNavHistory[0];
  for (var i = 0; i < currentNavHistory.length; i++) {
    if (currentNavHistory[i].dateObj.getTime() <= targetTime) {
      closest = currentNavHistory[i];
    } else {
      break;
    }
  }
  return closest;
}

function formatPct(val) {
  if (val === null || isNaN(val)) { return "—"; }
  var sign = val >= 0 ? "+" : "";
  return sign + val.toFixed(2) + "%";
}

function calculateMetrics() {
  var latest = currentNavHistory[currentNavHistory.length - 1];
  var first = currentNavHistory[0];

  setElText("latest-nav", "₹" + latest.nav.toFixed(4));
  setElText("nav-date", "As on " + latest.dateStr);
  setElText("inception-date", "Since " + first.dateStr);

  var prev = currentNavHistory.length > 1 ? currentNavHistory[currentNavHistory.length - 2] : latest;
  var diff = latest.nav - prev.nav;
  var diffPct = prev.nav ? (diff / prev.nav) * 100 : 0;
  var changePill = document.getElementById("daily-change-pill");
  if (changePill) {
    var sign = diff >= 0 ? "+" : "";
    changePill.textContent = (diff >= 0 ? "↗ " : "↘ ") + sign + "₹" + diff.toFixed(3) + " (" + sign + diffPct.toFixed(2) + "%)";
    changePill.classList.toggle("neg", diff < 0);
  }

  var oneYearAgoTime = latest.dateObj.getTime() - 365 * 24 * 60 * 60 * 1000;
  var last1YData = currentNavHistory.filter(function(d) { return d.dateObj.getTime() >= oneYearAgoTime; });
  var navs1Y = (last1YData.length > 0 ? last1YData : currentNavHistory).map(function(d) { return d.nav; });
  setElText("week-52-range", "₹" + Math.min.apply(null, navs1Y).toFixed(2) + " / ₹" + Math.max.apply(null, navs1Y).toFixed(2));

  function calcAbs(days) {
    var old = getNavDaysAgo(days);
    if (latest.dateObj.getTime() - old.dateObj.getTime() < days * 0.8 * 86400000) { return null; }
    return ((latest.nav - old.nav) / old.nav) * 100;
  }

  function calcCagr(years) {
    var days = years * 365.25;
    var old = getNavDaysAgo(days);
    var actualYears = (latest.dateObj - old.dateObj) / (365.25 * 86400000);
    if (actualYears < years * 0.85) { return null; }
    return (Math.pow(latest.nav / old.nav, 1 / actualYears) - 1) * 100;
  }

  var r1m = calcAbs(30), r3m = calcAbs(90), r6m = calcAbs(180), r1y = calcAbs(365);
  var r3y = calcCagr(3), r5y = calcCagr(5);

  var totalYears = (latest.dateObj - first.dateObj) / (365.25 * 86400000);
  var rMax = totalYears >= 1
    ? (Math.pow(latest.nav / first.nav, 1 / totalYears) - 1) * 100
    : ((latest.nav - first.nav) / first.nav) * 100;

  setElText("top-1y-return", formatPct(r1y));
  setElText("return-max", formatPct(rMax) + (totalYears >= 1 ? " CAGR" : ""));

  setElText("ret-1m", formatPct(r1m));
  setElText("ret-3m", formatPct(r3m));
  setElText("ret-6m", formatPct(r6m));
  setElText("ret-1y", formatPct(r1y));
  setElText("ret-3y", formatPct(r3y));
  setElText("ret-5y", formatPct(r5y));

  function setLump(id, ret, isCagr, yrs) {
    var el = document.getElementById(id);
    if (!el) { return; }
    if (ret === null) { el.textContent = "—"; return; }
    var val = isCagr ? 100000 * Math.pow(1 + ret / 100, yrs) : 100000 * (1 + ret / 100);
    el.textContent = "₹" + Math.round(val).toLocaleString("en-IN");
  }
  setLump("lump-1y", r1y, false, 1);
  setLump("lump-3y", r3y, true, 3);
  setLump("lump-5y", r5y, true, 5);
}

// ==================== 5. INTERACTIVE SVG GRAPH ====================
document.querySelectorAll(".range-btn[data-range]").forEach(function(btn) {
  btn.addEventListener("click", function() {
    document.querySelectorAll(".range-btn[data-range]").forEach(function(b) { b.classList.remove("active"); });
    btn.classList.add("active");
    renderSvgGraph(btn.dataset.range);
  });
});

function renderSvgGraph(range) {
  var container = document.getElementById("svg-chart-box");
  var labelEl = document.getElementById("chart-range-label");
  if (!container || currentNavHistory.length === 0) { return; }

  var latest = currentNavHistory[currentNavHistory.length - 1];
  var days = 365;
  var titleText = "NAV Growth Graph (1 Year)";
  if (range === "1M") { days = 30; titleText = "NAV Growth Graph (1 Month)"; }
  if (range === "3M") { days = 90; titleText = "NAV Growth Graph (3 Months)"; }
  if (range === "6M") { days = 180; titleText = "NAV Growth Graph (6 Months)"; }
  if (range === "3Y") { days = 365 * 3; titleText = "NAV Growth Graph (3 Years)"; }
  if (range === "5Y") { days = 365 * 5; titleText = "NAV Growth Graph (5 Years)"; }
  if (range === "MAX") { days = 365 * 50; titleText = "NAV Growth Graph (Since Inception)"; }

  var cutoff = latest.dateObj.getTime() - days * 86400000;
  var data = range === "MAX"
    ? currentNavHistory
    : currentNavHistory.filter(function(d) { return d.dateObj.getTime() >= cutoff; });

  if (data.length < 2) { data = currentNavHistory; }

  if (data.length > 140) {
    var step = Math.ceil(data.length / 140);
    data = data.filter(function(_, idx) { return idx % step === 0 || idx === data.length - 1; });
  }

  var startItem = data[0];
  var endItem = data[data.length - 1];
  var periodChange = ((endItem.nav - startItem.nav) / startItem.nav) * 100;
  var sign = periodChange >= 0 ? "+" : "";
  var pctColor = periodChange >= 0 ? "#059669" : "#dc2626";
  if (labelEl) {
    labelEl.innerHTML = titleText + ' &nbsp;•&nbsp; <span style="color:' + pctColor + '">' + sign + periodChange.toFixed(2) + '%</span>';
  }

  var W = 900, H = 220;
  var padL = 58, padR = 18, padT = 18, padB = 30;
  var chartW = W - padL - padR;
  var chartH = H - padT - padB;

  var navs = data.map(function(d) { return d.nav; });
  var minNav = Math.min.apply(null, navs);
  var maxNav = Math.max.apply(null, navs);
  var span = (maxNav - minNav) || 1;

  var points = data.map(function(d, i) {
    var x = padL + (i / (data.length - 1)) * chartW;
    var y = padT + chartH - ((d.nav - minNav) / span) * chartH;
    return { x: x, y: y };
  });

  var linePath = points.map(function(p, i) { return (i === 0 ? "M" : "L") + p.x.toFixed(1) + "," + p.y.toFixed(1); }).join(" ");
  var lastP = points[points.length - 1];
  var firstP = points[0];
  var areaPath = linePath + " L" + lastP.x.toFixed(1) + "," + (padT + chartH) + " L" + firstP.x.toFixed(1) + "," + (padT + chartH) + " Z";
  var midNav = (minNav + maxNav) / 2;
  var midIdx = Math.floor(data.length / 2);

  container.innerHTML =
    '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="width:100%; height:100%; display:block; overflow:visible;">' +
    '<defs><linearGradient id="vwGoldGrad" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#d4af37" stop-opacity="0.38"/>' +
    '<stop offset="100%" stop-color="#0b192c" stop-opacity="0.02"/>' +
    '</linearGradient></defs>' +
    '<line x1="' + padL + '" y1="' + padT + '" x2="' + (W - padR) + '" y2="' + padT + '" stroke="#e2e8f0" stroke-dasharray="4"/>' +
    '<line x1="' + padL + '" y1="' + (padT + chartH / 2) + '" x2="' + (W - padR) + '" y2="' + (padT + chartH / 2) + '" stroke="#e2e8f0" stroke-dasharray="4"/>' +
    '<line x1="' + padL + '" y1="' + (padT + chartH) + '" x2="' + (W - padR) + '" y2="' + (padT + chartH) + '" stroke="#cbd5e1"/>' +
    '<text x="' + (padL - 8) + '" y="' + (padT + 4) + '" text-anchor="end" font-size="11" fill="#64748b">₹' + maxNav.toFixed(1) + '</text>' +
    '<text x="' + (padL - 8) + '" y="' + (padT + chartH / 2 + 4) + '" text-anchor="end" font-size="11" fill="#64748b">₹' + midNav.toFixed(1) + '</text>' +
    '<text x="' + (padL - 8) + '" y="' + (padT + chartH) + '" text-anchor="end" font-size="11" fill="#64748b">₹' + minNav.toFixed(1) + '</text>' +
    '<text x="' + padL + '" y="' + (H - 8) + '" text-anchor="start" font-size="11" fill="#64748b">' + startItem.dateStr + '</text>' +
    '<text x="' + (padL + chartW / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#64748b">' + data[midIdx].dateStr + '</text>' +
    '<text x="' + (W - padR) + '" y="' + (H - 8) + '" text-anchor="end" font-size="11" fill="#64748b">' + endItem.dateStr + '</text>' +
    '<path d="' + areaPath + '" fill="url(#vwGoldGrad)"/>' +
    '<path d="' + linePath + '" fill="none" stroke="#0b192c" stroke-width="2.6" stroke-linejoin="round"/>' +
    '<circle cx="' + lastP.x + '" cy="' + lastP.y + '" r="4.5" fill="#d4af37" stroke="#0b192c" stroke-width="2"/>' +
    '</svg>';
}

// ==================== 6. JPG POSTER EXPORT & WHATSAPP SHARE ====================
function triggerCanvasDownload(canvas, filename) {
  var dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  var link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return dataUrl;
}

function closeWaModal() {
  var modal = document.getElementById("wa-jpg-modal");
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
    var file = new File([blob], filename, { type: "image/jpeg" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Vijora Wealth", text: captionText });
        return;
      } catch (err) {
        if (err.name === "AbortError") { return; }
      }
    }

    var dataUrl = triggerCanvasDownload(canvas, filename);
    var modal = document.getElementById("wa-jpg-modal");
    var previewImg = document.getElementById("wa-modal-preview");
    var openLink = document.getElementById("wa-open-link-btn");
    var copyBtn = document.getElementById("wa-copy-img-btn");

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

function drawBrandShieldOnCanvas(ctx, x, y, size) {
  var s = size / 88;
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
  ctx.moveTo(22, 31); ctx.lineTo(34, 62); ctx.lineTo(44, 35); ctx.lineTo(54, 62); ctx.lineTo(66, 31);
  ctx.lineWidth = 4.6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#D4AF37"; ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(29, 31); ctx.lineTo(39, 55); ctx.lineTo(44, 42); ctx.lineTo(49, 55); ctx.lineTo(59, 31);
  ctx.lineWidth = 1.5; ctx.strokeStyle = "#FFFFFF"; ctx.stroke();
  ctx.restore();
}

function buildMfReportCanvas() {
  var name = document.getElementById("scheme-name").textContent;
  var meta = document.getElementById("scheme-meta").textContent;
  var nav = document.getElementById("latest-nav").textContent;
  var navDate = document.getElementById("nav-date").textContent;
  var r1y = document.getElementById("ret-1y").textContent;
  var r3y = document.getElementById("ret-3y").textContent;
  var r5y = document.getElementById("ret-5y").textContent;
  var rMax = document.getElementById("return-max").textContent;

  var canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 540;
  var ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, 900, 540);
  ctx.fillStyle = "#0b192c";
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

  ctx.fillStyle = "#0b192c";
  ctx.font = "bold 23px sans-serif";
  ctx.fillText(name.slice(0, 58), 40, 156);
  ctx.fillStyle = "#64748b";
  ctx.font = "15px sans-serif";
  ctx.fillText(meta.slice(0, 82), 40, 182);

  function drawBox(x, y, w, h, title, val) {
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
  }

  drawBox(40, 212, 260, 100, "Latest NAV (" + navDate + ")", nav);
  drawBox(320, 212, 260, 100, "1 Year Return", r1y);
  drawBox(600, 212, 260, 100, "Since Inception", rMax);
  drawBox(40, 330, 400, 95, "3 Years CAGR Return", r3y);
  drawBox(460, 330, 400, 95, "5 Years CAGR Return", r5y);

  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, 465, 900, 75);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("Vijora Wealth (" + ARN_NUMBER + ")  |  📞 +91 96088 88804  |  ✉ " + CONTACT_EMAIL, 40, 496);
  ctx.fillStyle = "#d4af37";
  ctx.font = "12px sans-serif";
  ctx.fillText("Mutual Fund investments are subject to market risks. Read all scheme related documents carefully.", 40, 520);

  return { canvas: canvas, name: name };
}

var downloadBtn = document.getElementById("download-jpg-btn");
if (downloadBtn) {
  downloadBtn.addEventListener("click", function() {
    var res = buildMfReportCanvas();
    handlePosterExport(res.canvas, res.name.replace(/[^a-z0-9]/gi, "_") + "_VijoraWealth.jpg", "", false);
  });
}

var waShareBtn = document.getElementById("whatsapp-share-btn");
if (waShareBtn) {
  waShareBtn.addEventListener("click", function() {
    var res = buildMfReportCanvas();
    handlePosterExport(res.canvas, res.name.replace(/[^a-z0-9]/gi, "_") + "_VijoraWealth.jpg", "Vijora Wealth (" + ARN_NUMBER + ") - " + res.name, true);
  });
}

// ==================== 7. NFO & NCD DATA + RENDERING ====================
var activeNFOs = [
  { amc: "HDFC Mutual Fund", name: "HDFC BSE Capital Markets ETF", category: "Sectoral / Capital Markets ETF", openDate: "24 Dec 2026", closeDate: "04 Jan 2027", allotmentDate: "11 Jan 2027", minInvest: "₹500", status: "● Live NFO" },
  { amc: "Motilal Oswal Mutual Fund", name: "Motilal Oswal Nifty Energy Index Fund", category: "Thematic Index Fund", openDate: "22 Dec 2026", closeDate: "31 Dec 2026", allotmentDate: "07 Jan 2027", minInvest: "₹500 (SIP/Lumpsum)", status: "● Live NFO" },
  { amc: "quant Mutual Fund", name: "quant Money Market Fund", category: "Debt - Money Market", openDate: "16 Dec 2026", closeDate: "30 Dec 2026", allotmentDate: "06 Jan 2027", minInvest: "₹5,000", status: "● Live NFO" },
  { amc: "Bandhan Mutual Fund", name: "Bandhan Nifty India Defence Index Fund", category: "Sectoral / Defence", openDate: "14 Dec 2026", closeDate: "28 Dec 2026", allotmentDate: "04 Jan 2027", minInvest: "₹1,000", status: "● Live NFO" },
  { amc: "Axis Mutual Fund", name: "Axis Nifty MidSmallcap 400 Index Fund", category: "Mid & Small Cap Index", openDate: "14 Dec 2026", closeDate: "28 Dec 2026", allotmentDate: "04 Jan 2027", minInvest: "₹100", status: "● Live NFO" },
  { amc: "Edelweiss Mutual Fund", name: "Edelweiss BSE Midcap 150 Momentum 30 ETF", category: "Smart Beta / Momentum ETF", openDate: "14 Dec 2026", closeDate: "28 Dec 2026", allotmentDate: "04 Jan 2027", minInvest: "₹5,000", status: "● Live NFO" },
  { amc: "Canara Robeco Mutual Fund", name: "Canara Robeco Innovation Fund", category: "Thematic Equity", openDate: "08 Jan 2027", closeDate: "22 Jan 2027", allotmentDate: "29 Jan 2027", minInvest: "₹5,000", status: "● Upcoming NFO" },
  { amc: "Carnelian Mutual Fund", name: "Carnelian Flexi Cap Fund", category: "Equity - Flexi Cap", openDate: "15 Jan 2027", closeDate: "22 Jan 2027", allotmentDate: "29 Jan 2027", minInvest: "₹5,000", status: "● Upcoming NFO" }
];

var fallbackNCDs = [
  { issuer: "Muthoot Finance Ltd", name: "Muthoot Finance Ltd Secured NCD", rating: "CRISIL AA+/Stable", coupon: "9.75% p.a.", maturityDate: "36 / 60 Months", security: "Secured", payout: "Monthly / Annual", faceValue: "₹1,000", minInvest: "₹10,000", status: "● Active" },
  { issuer: "Shriram Finance Ltd", name: "Shriram Finance Ltd Secured NCD", rating: "ICRA AA/Stable", coupon: "10.15% p.a.", maturityDate: "36 / 60 Months", security: "Secured", payout: "Monthly / Cumulative", faceValue: "₹1,000", minInvest: "₹10,000", status: "● Active" }
];

async function fetchManualNCDs() {
  try {
    var res = await fetch("./ncds.json?t=" + Date.now());
    if (!res.ok) { return fallbackNCDs; }
    var json = await res.json();
    var customList = Array.isArray(json) ? json : (json.ncds || json.data || []);
    if (customList.length === 0) { return fallbackNCDs; }

    return customList.map(function(item) {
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
        status: item.status ? (item.status.indexOf("●") === 0 ? item.status : "● " + item.status) : "● Active"
      };
    });
  } catch (err) {
    return fallbackNCDs;
  }
}

async function renderOpportunities() {
  var nfoGrid = document.getElementById("nfo-grid");
  var ncdGrid = document.getElementById("ncd-grid");

  if (nfoGrid) {
    var nfoSource = activeNFOs;
    try {
      var nfoRes = await fetch("./nfos.json?t=" + Date.now());
      if (nfoRes.ok) {
        var nfoJson = await nfoRes.json();
        var fetchedList = Array.isArray(nfoJson) ? nfoJson : (nfoJson.nfos || []);
        if (fetchedList.length > 0) { nfoSource = fetchedList; }
      }
    } catch (e) {}

    var today = new Date();
    today.setHours(0, 0, 0, 0);

    displayedNFOList = nfoSource.map(function(nfo) {
      var open = new Date(nfo.openDate);
      var close = new Date(nfo.closeDate);
      open.setHours(0, 0, 0, 0);
      close.setHours(23, 59, 59, 999);

      var dynamicStatus = nfo.status || "● Live NFO";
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
      var msg = encodeURIComponent("Hello Vijora Wealth, I would like details on investing in the *" + nfo.name + "* NFO.");
      return '<div class="opp-card"><div>' +
        '<div class="opp-top"><span class="opp-tag">' + nfo.category + '</span><span class="opp-status">' + nfo.dynamicStatus + '</span></div>' +
        '<h3 class="opp-title">' + nfo.name + '</h3>' +
        '<div class="opp-metrics">' +
        '<div class="metric-item"><span>NFO Period</span><strong>' + nfo.openDate + ' - ' + nfo.closeDate + '</strong></div>' +
        '<div class="metric-item"><span>Allotment Date</span><strong>' + (nfo.allotmentDate || "—") + '</strong></div>' +
        '<div class="metric-item"><span>Min. Investment</span><strong>' + nfo.minInvest + '</strong></div>' +
        '<div class="metric-item"><span>Offer Price</span><strong>₹10 / Unit</strong></div>' +
        '<div class="metric-item" style="grid-column: span 2;"><span>Fund House</span><strong>' + nfo.amc + '</strong></div>' +
        '</div></div>' +
        '<a href="' + WA_HOST + '/' + WHATSAPP_NUMBER + '?text=' + msg + '" target="_blank" class="opp-cta">📲 Apply / Details on WhatsApp</a></div>';
    }).join("");
  }

  if (ncdGrid) {
    displayedNCDList = await fetchManualNCDs();
    ncdGrid.innerHTML = displayedNCDList.map(function(ncd) {
      var msg = encodeURIComponent("Hello Vijora Wealth, I would like details on investing in the *" + ncd.name + "* NCD (Coupon: " + ncd.coupon + ", Maturity: " + ncd.maturityDate + ", Min. Investment: " + ncd.minInvest + ").");
      return '<div class="opp-card"><div>' +
        '<div class="opp-top"><span class="opp-tag">Rating: ' + ncd.rating + '</span><span class="opp-status">' + ncd.status + '</span></div>' +
        '<h3 class="opp-title">' + ncd.name + '</h3>' +
        '<div class="opp-metrics">' +
        '<div class="metric-item"><span>Coupon Rate</span><strong style="color:#059669;">' + ncd.coupon + '</strong></div>' +
        '<div class="metric-item"><span>Maturity Date</span><strong>' + ncd.maturityDate + '</strong></div>' +
        '<div class="metric-item"><span>Security</span><strong>' + ncd.security + '</strong></div>' +
        '<div class="metric-item"><span>Payout</span><strong>' + ncd.payout + '</strong></div>' +
        '<div class="metric-item"><span>Face Value</span><strong>' + ncd.faceValue + '</strong></div>' +
        '<div class="metric-item"><span>Min. Investment</span><strong>' + ncd.minInvest + '</strong></div>' +
        '</div></div>' +
        '<a href="' + WA_HOST + '/' + WHATSAPP_NUMBER + '?text=' + msg + '" target="_blank" class="opp-cta">📲 Request NCD Form on WhatsApp</a></div>';
    }).join("");
  }
}

function buildAllNfoCanvas() {
  var list = displayedNFOList.length > 0 ? displayedNFOList : activeNFOs;
  var W = 1080, headerH = 190, rowH = 128, footerH = 135;
  var H = headerH + (list.length * rowH) + footerH + 40;
  var canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  var ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#0b192c"; ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(0, headerH, W, 6);
  drawBrandShieldOnCanvas(ctx, 48, 28, 92);

  ctx.fillStyle = "#ffffff"; ctx.font = "bold 36px Georgia, serif"; ctx.fillText("VIJORA WEALTH", 156, 68);
  ctx.fillStyle = "#d4af37"; ctx.font = "bold 14px sans-serif"; ctx.fillText("YOUR WEALTH, OUR COMMITMENT", 158, 96);

  ctx.fillStyle = "rgba(212, 175, 55, 0.18)"; ctx.fillRect(156, 114, 520, 36);
  ctx.strokeStyle = "#d4af37"; ctx.lineWidth = 1.5; ctx.strokeRect(156, 114, 520, 36);
  ctx.fillStyle = "#f7e488"; ctx.font = "bold 16px sans-serif"; ctx.fillText("LATEST NEW FUND OFFERS (NFO)  •  OFFER PRICE: ₹10/UNIT", 172, 138);

  var todayStr = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  ctx.fillStyle = "#cbd5e1"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "right";
  ctx.fillText("Updated: " + todayStr, W - 48, 56);
  ctx.fillStyle = "#f7e488"; ctx.fillText(ARN_NUMBER, W - 48, 82);
  ctx.textAlign = "left";

  list.forEach(function(nfo, idx) {
    var y = headerH + 24 + (idx * rowH);
    var cardW = W - 96, cardH = rowH - 16;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(48, y, cardW, cardH);
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.5; ctx.strokeRect(48, y, cardW, cardH);
    ctx.fillStyle = "#d4af37"; ctx.fillRect(48, y, 7, cardH);

    ctx.fillStyle = "#0b192c"; ctx.font = "bold 21px sans-serif"; ctx.fillText(nfo.name, 74, y + 36);
    ctx.fillStyle = "#64748b"; ctx.font = "15px sans-serif"; ctx.fillText(nfo.amc + "  •  " + nfo.category, 74, y + 62);
    ctx.fillStyle = "#1e293b"; ctx.font = "bold 15px sans-serif"; ctx.fillText("📅 Open: " + nfo.openDate + "   |   Close: " + nfo.closeDate + "   |   Min: " + nfo.minInvest, 74, y + 90);

    var statusText = (nfo.dynamicStatus || nfo.status || "Live NFO").replace("● ", "").toUpperCase();
    var isClosing = statusText.indexOf("CLOSING") !== -1;
    var isUpcoming = statusText.indexOf("UPCOMING") !== -1;
    ctx.fillStyle = isClosing ? "#fef3c7" : (isUpcoming ? "#e0e7ff" : "#dcfce7");
    ctx.fillRect(W - 235, y + 22, 165, 34);
    ctx.fillStyle = isClosing ? "#92400e" : (isUpcoming ? "#1e40af" : "#166534");
    ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center"; ctx.fillText(statusText, W - 152, y + 44);
    ctx.textAlign = "left";
  });

  var fy = H - footerH;
  ctx.fillStyle = "#0b192c"; ctx.fillRect(0, fy, W, footerH);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(0, fy, W, 4);
  ctx.fillStyle = "#f7e488"; ctx.font = "bold 19px sans-serif"; ctx.fillText("Invest Now with VIJORA WEALTH (" + ARN_NUMBER + ")", 48, fy + 40);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 16px sans-serif"; ctx.fillText("📞 Call / WhatsApp: +91 96088 88804    |    ✉ " + CONTACT_EMAIL + "    |    🌐 vijorawealth.com", 48, fy + 72);
  ctx.fillStyle = "#94a3b8"; ctx.font = "13px sans-serif"; ctx.fillText("Disclaimer: Mutual Fund investments are subject to market risks. Please read all scheme related documents carefully before investing.", 48, fy + 104);
  return canvas;
}

function downloadAllNfoPoster(isShare) {
  var canvas = buildAllNfoCanvas();
  handlePosterExport(canvas, "Vijora_Wealth_Latest_NFOs_" + new Date().toISOString().slice(0, 10) + ".jpg", "VIJORA WEALTH (" + ARN_NUMBER + ") — Latest Active NFOs", !!isShare);
}

function buildAllNcdCanvas() {
  var list = displayedNCDList.length > 0 ? displayedNCDList : fallbackNCDs;
  var W = 1080, headerH = 190, rowH = 128, footerH = 135;
  var H = headerH + (list.length * rowH) + footerH + 40;
  var canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  var ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#0b192c"; ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(0, headerH, W, 6);
  drawBrandShieldOnCanvas(ctx, 48, 28, 92);

  ctx.fillStyle = "#ffffff"; ctx.font = "bold 36px Georgia, serif"; ctx.fillText("VIJORA WEALTH", 156, 68);
  ctx.fillStyle = "#d4af37"; ctx.font = "bold 14px sans-serif"; ctx.fillText("YOUR WEALTH, OUR COMMITMENT", 158, 96);

  ctx.fillStyle = "rgba(212, 175, 55, 0.18)"; ctx.fillRect(156, 114, 540, 36);
  ctx.strokeStyle = "#d4af37"; ctx.lineWidth = 1.5; ctx.strokeRect(156, 114, 540, 36);
  ctx.fillStyle = "#f7e488"; ctx.font = "bold 16px sans-serif"; ctx.fillText("HIGH-YIELD CORPORATE NCDs  •  FIXED INCOME BONDS", 172, 138);

  var todayStr = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  ctx.fillStyle = "#cbd5e1"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "right";
  ctx.fillText("Updated: " + todayStr, W - 48, 56);
  ctx.fillStyle = "#f7e488"; ctx.fillText(ARN_NUMBER, W - 48, 82);
  ctx.textAlign = "left";

  list.forEach(function(ncd, idx) {
    var y = headerH + 24 + (idx * rowH);
    var cardW = W - 96, cardH = rowH - 16;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(48, y, cardW, cardH);
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.5; ctx.strokeRect(48, y, cardW, cardH);
    ctx.fillStyle = "#d4af37"; ctx.fillRect(48, y, 7, cardH);

    ctx.fillStyle = "#0b192c"; ctx.font = "bold 21px sans-serif"; ctx.fillText(ncd.name, 74, y + 36);
    ctx.fillStyle = "#64748b"; ctx.font = "15px sans-serif"; ctx.fillText("Rating: " + ncd.rating + "  •  " + ncd.security + "  •  Payout: " + ncd.payout, 74, y + 62);
    ctx.fillStyle = "#1e293b"; ctx.font = "bold 15px sans-serif"; ctx.fillText("📅 Maturity: " + ncd.maturityDate + "   |   Min. Investment: " + ncd.minInvest + "   |   Face Value: " + (ncd.faceValue || "₹1,000"), 74, y + 90);

    ctx.fillStyle = "#dcfce7"; ctx.fillRect(W - 245, y + 20, 175, 42);
    ctx.fillStyle = "#166534"; ctx.font = "bold 18px sans-serif"; ctx.textAlign = "center"; ctx.fillText(ncd.coupon, W - 157, y + 47);
    ctx.textAlign = "left";
  });

  var fy = H - footerH;
  ctx.fillStyle = "#0b192c"; ctx.fillRect(0, fy, W, footerH);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(0, fy, W, 4);
  ctx.fillStyle = "#f7e488"; ctx.font = "bold 19px sans-serif"; ctx.fillText("Apply for NCDs with VIJORA WEALTH (" + ARN_NUMBER + ")", 48, fy + 40);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 16px sans-serif"; ctx.fillText("📞 Call / WhatsApp: +91 96088 88804    |    ✉ " + CONTACT_EMAIL + "    |    🌐 vijorawealth.com", 48, fy + 72);
  ctx.fillStyle = "#94a3b8"; ctx.font = "13px sans-serif"; ctx.fillText("Disclaimer: Corporate NCD investments are subject to credit and market risks. Read offer documents carefully before investing.", 48, fy + 104);
  return canvas;
}

function downloadAllNcdPoster(isShare) {
  var canvas = buildAllNcdCanvas();
  handlePosterExport(canvas, "Vijora_Wealth_High_Yield_NCDs_" + new Date().toISOString().slice(0, 10) + ".jpg", "VIJORA WEALTH (" + ARN_NUMBER + ") — High-Yield Corporate NCDs", !!isShare);
}

// ==================== 8. SIP & LUMPSUM CALCULATOR ====================
var calcMode = "sip";

function setCalcMode(mode) {
  calcMode = mode;
  document.getElementById("mode-sip").classList.toggle("active", mode === "sip");
  document.getElementById("mode-lumpsum").classList.toggle("active", mode === "lumpsum");
  var label = document.getElementById("calc-amount-label");
  var slider = document.getElementById("calc-amount");
  if (mode === "sip") {
    label.textContent = "Monthly SIP Amount";
    slider.min = 500; slider.max = 200000; slider.step = 500; slider.value = 10000;
  } else {
    label.textContent = "One-Time Lumpsum Amount";
    slider.min = 5000; slider.max = 5000000; slider.step = 5000; slider.value = 100000;
  }
  updateCalculator();
}

function updateCalculator() {
  var amtEl = document.getElementById("calc-amount");
  if (!amtEl) { return; }
  var amount = parseFloat(amtEl.value);
  var rate = parseFloat(document.getElementById("calc-rate").value);
  var years = parseInt(document.getElementById("calc-years").value, 10);

  setElText("calc-amount-display", "₹" + amount.toLocaleString("en-IN"));
  setElText("calc-rate-display", rate + "%");
  setElText("calc-years-display", years + " Years");

  var invested = 0, totalValue = 0;
  if (calcMode === "sip") {
    var months = years * 12;
    var monthlyRate = rate / 12 / 100;
    invested = amount * months;
    totalValue = amount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
  } else {
    invested = amount;
    totalValue = amount * Math.pow(1 + rate / 100, years);
  }
  var gain = totalValue - invested;
  setElText("calc-invested", "₹" + Math.round(invested).toLocaleString("en-IN"));
  setElText("calc-gain", "₹" + Math.round(gain).toLocaleString("en-IN"));
  setElText("calc-total", "₹" + Math.round(totalValue).toLocaleString("en-IN"));
}

function buildCalcCanvas() {
  var amt = document.getElementById("calc-amount-display").textContent;
  var rate = document.getElementById("calc-rate-display").textContent;
  var yrs = document.getElementById("calc-years-display").textContent;
  var inv = document.getElementById("calc-invested").textContent;
  var gain = document.getElementById("calc-gain").textContent;
  var tot = document.getElementById("calc-total").textContent;
  var type = calcMode === "sip" ? "Monthly SIP Plan" : "One-Time Lumpsum Plan";

  var canvas = document.createElement("canvas");
  canvas.width = 900; canvas.height = 520;
  var ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb"; ctx.fillRect(0, 0, 900, 520);
  ctx.fillStyle = "#0b192c"; ctx.fillRect(0, 0, 900, 108);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(0, 108, 900, 5);
  drawBrandShieldOnCanvas(ctx, 36, 16, 74);

  ctx.fillStyle = "#ffffff"; ctx.font = "bold 30px Georgia, serif"; ctx.fillText("VIJORA WEALTH", 124, 52);
  ctx.fillStyle = "#d4af37"; ctx.font = "bold 13px sans-serif"; ctx.fillText("YOUR WEALTH, OUR COMMITMENT  |  WEALTH PROJECTION PLAN", 124, 80);

  ctx.fillStyle = "#0b192c"; ctx.font = "bold 24px sans-serif"; ctx.fillText(type + " (" + amt + " for " + yrs + " @ " + rate + " p.a.)", 40, 158);

  function drawBox(x, y, w, h, title, val, color) {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#cbd5e1"; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#64748b"; ctx.font = "15px sans-serif"; ctx.fillText(title, x + 20, y + 36);
    ctx.fillStyle = color; ctx.font = "bold 26px sans-serif"; ctx.fillText(val, x + 20, y + 78);
  }

  drawBox(40, 195, 400, 110, "Total Invested Amount", inv, "#0b192c");
  drawBox(460, 195, 400, 110, "Estimated Wealth Gain", gain, "#059669");

  ctx.fillStyle = "#0b192c"; ctx.fillRect(40, 325, 820, 95);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(40, 325, 8, 95);
  ctx.fillStyle =
