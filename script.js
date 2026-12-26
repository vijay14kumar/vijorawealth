// ==================== 0. TAB SWITCHING (HOME / LIVE MF / NFO / NCD / CALC) ====================
function switchSection(tabName) {
  var allTabs = ["home", "mf", "nfo", "ncd", "calc"];
  for (var i = 0; i < allTabs.length; i++) {
    var sec = document.getElementById("section-" + allTabs[i]);
    var tab = document.getElementById("tab-" + allTabs[i]);
    if (sec) sec.style.display = "none";
    if (tab) tab.classList.remove("active");
  }

  var activeSection = document.getElementById("section-" + tabName);
  var activeTab = document.getElementById("tab-" + tabName);

  if (activeSection) activeSection.style.display = "block";
  if (activeTab) activeTab.classList.add("active");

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
  if (el) el.textContent = text;
}

// ==================== 2. INITIALIZE SEARCH (SUPPORTS SHORT KEYS c, n, v, d, a) ====================
async function initMutualFunds() {
  var statusEl =
    document.getElementById("search-status") ||
    Array.from(document.querySelectorAll("p, div, span")).find(function(el) {
      return (
        el.children.length === 0 &&
        (el.textContent.indexOf("Search Ready") !== -1 ||
          el.textContent.indexOf("Loading All India") !== -1)
      );
    });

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
    var saved = localStorage.getItem("vw_master_schemes_v5");
    if (saved) {
      var parsed = JSON.parse(saved);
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

  for (var i = 1; i <= 2; i++) {
    try {
      var res = await fetch(MF_HOST);
      if (!res.ok) throw new Error("Fetch failed");
      var data = await res.json();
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
      await new Promise(function(r) { setTimeout(r, 1000); });
    }
  }

  if (statusEl) {
    statusEl.textContent = "✓ Live Search Ready! Type the fund name.";
    statusEl.style.color = "#059669";
  }
}

async function loadLocalBackupJson() {
  try {
    var res = await fetch("./nav_data.json?v=" + new Date().toISOString().slice(0, 10));
    if (!res.ok) return;
    var json = await res.json();
    if (!json) return;

    var existingCodes = new Set(allSchemes.map(function(s) { return String(s.schemeCode); }));

    if (Array.isArray(json)) {
      json.forEach(function(item) {
        var code = String(item.c || item.schemeCode || item.code || item.scheme_code || "");
        var name = item.n || item.schemeName || item.scheme_name || (item.meta && item.meta.scheme_name);
        if (code) {
          localNavMap[code] = item;
          if (name && !existingCodes.has(code)) {
            existingCodes.add(code);
            allSchemes.push({ schemeCode: code, schemeName: name });
          }
        }
      });
    } else if (typeof json === "object") {
      var source = json.schemes || json.data || json;
      Object.keys(source).forEach(function(k) {
        var val = source[k];
        var code = String(val.c || val.schemeCode || val.code || k);
        var name = val.n || val.schemeName || val.scheme_name || (val.meta && val.meta.scheme_name);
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
  var existingCodes = new Set(allSchemes.map(function(s) { return String(s.schemeCode); }));
  for (var i = 0; i < apiList.length; i++) {
    var item = apiList[i];
    var code = String(item.c || item.schemeCode);
    var name = item.n || item.schemeName;
    if (!existingCodes.has(code) && name) {
      existingCodes.add(code);
      allSchemes.push({ schemeCode: code, schemeName: name });
    }
  }
}

// ==================== 3. SEARCH LOGIC ====================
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
      var matches = allSchemes
        .filter(function(s) {
          var lower = s.schemeName.toLowerCase();
          return words.every(function(w) { return lower.indexOf(w) !== -1; });
        })
        .slice(0, 60);
      renderSearchDropdown(matches);
      return;
    }

    dropdown.innerHTML = '<div class="search-item">🔍 Searching "' + query + '"...</div>';
    dropdown.style.display = "block";

    searchTimeout = setTimeout(async function() {
      try {
        var res = await fetch(MF_HOST + "/search?q=" + encodeURIComponent(query));
        var apiMatches = await res.json();
        if ((!apiMatches || apiMatches.length === 0) && words.length > 1) {
          var res2 = await fetch(MF_HOST + "/search?q=" + encodeURIComponent(words[0]));
          var broad = await res2.json();
          apiMatches = broad.filter(function(s) {
            var lower = s.schemeName.toLowerCase();
            return words.every(function(w) { return lower.indexOf(w) !== -1; });
          });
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
      .map(function(m) {
        return '<div class="search-item" onclick="selectScheme(\'' + m.schemeCode + '\')">' + m.schemeName + '</div>';
      })
      .join("");
  }
  dropdown.style.display = "block";
}

document.addEventListener("click", function(e) {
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

// ==================== 4. LOAD SCHEME DETAILS ====================
async function loadSchemeDetails(code) {
  code = String(code);

  var reportBox = document.getElementById("scheme-report-area");
  if (reportBox) reportBox.style.display = "block";

  if (schemeCache[code]) {
    applySchemeData(schemeCache[code]);
    return;
  }

  var matchedScheme = allSchemes.find(function(s) { return String(s.schemeCode) === code; });
  setElText("scheme-name", matchedScheme ? matchedScheme.schemeName : "Loading scheme data...");
  setElText("latest-nav", "Loading…");

  if (localNavMap[code] && Array.isArray(localNavMap[code].data) && localNavMap[code].data.length > 5) {
    schemeCache[code] = localNavMap[code];
    applySchemeData(localNavMap[code]);
    return;
  }

  var fallbackTimer = setTimeout(function() {
    if (localNavMap[code]) {
      var item = localNavMap[code];
      var navVal = parseFloat(item.v || item.nav || item.latest_nav || (item.data && item.data[0] && item.data[0].nav));
      var navDate = item.d || item.date || item.nav_date || (item.data && item.data[0] && item.data[0].date) || "Latest AMFI";
      var sCat = item.category || item.scheme_category || (item.meta && item.meta.scheme_category) || "Mutual Fund";
      var sAmc = item.amc || item.fund_house || (item.meta && item.meta.fund_house) || "AMFI Verified";

      if (!isNaN(navVal) && navVal > 0) {
        setElText("scheme-meta", sCat + " · " + sAmc);
        setElText("latest-nav", "₹" + navVal.toFixed(4));
        setElText("nav-date", "As on " + navDate + " (GitHub Cache)");
      }
    }
  }, 2500);

  for (var attempt = 1; attempt <= 3; attempt++) {
    try {
      var controller = new AbortController();
      var timer = setTimeout(function() { controller.abort(); }, 25000);
      var res = await fetch(MF_HOST + "/" + code, { signal: controller.signal });
      clearTimeout(timer);

      if (!res.ok) throw new Error("Server busy");
      var json = await res.json();
      clearTimeout(fallbackTimer);

      if (!json || !json.data || json.data.length === 0) return;

      schemeCache[code] = json;
      applySchemeData(json);
      return;
    } catch (e) {
      if (attempt < 3) {
        await new Promise(function(r) { setTimeout(r, 1500); });
      } else {
        clearTimeout(fallbackTimer);
        if (!localNavMap[code]) {
          setElText("latest-nav", "Slow API");
          setElText("nav-date", "Click fund again to retry");
        }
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
  if (defaultBtn) defaultBtn.classList.add("active");

  calculateMetrics();
  renderSvgGraph("1Y");
}

function getNavDaysAgo(days) {
  var latest = currentNavHistory[currentNavHistory.length - 1];
  var targetTime = latest.dateObj.getTime() - days * 24 * 60 * 60 * 1000;
  var closest = currentNavHistory[0];
  for (var i = 0; i < currentNavHistory.length; i++) {
    var item = currentNavHistory[i];
    if (item.dateObj.getTime() <= targetTime) closest = item;
    else break;
  }
  return closest;
}

function formatPct(val) {
  if (val === null || isNaN(val)) return "—";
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
    if (latest.dateObj.getTime() - old.dateObj.getTime() < days * 0.8 * 86400000) return null;
    return ((latest.nav - old.nav) / old.nav) * 100;
  }

  function calcCagr(years) {
    var days = years * 365.25;
    var old = getNavDaysAgo(days);
    var actualYears = (latest.dateObj - old.dateObj) / (365.25 * 86400000);
    if (actualYears < years * 0.85) return null;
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
    if (!el) return;
    if (ret === null) { el.textContent = "—"; return; }
    var val = isCagr ? 100000 * Math.pow(1 + ret / 100, yrs) : 100000 * (1 + ret / 100);
    el.textContent = "₹" + Math.round(val).toLocaleString("en-IN");
  }
  setLump("lump-1y", r1y, false, 1);
  setLump("lump-3y", r3y, true, 3);
  setLump("lump-5y", r5y, true, 5);
}

// ==================== 5. BUILT-IN INTERACTIVE SVG GRAPH ====================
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
  if (!container || currentNavHistory.length === 0) return;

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

  if (data.length < 2) data = currentNavHistory;

  if (data.length > 140) {
    var step = Math.ceil(data.length / 140);
    data = data.filter(function(_, idx) { return idx % step === 0 || idx === data.length - 1; });
  }

  var startItem = data[0];
  var endItem = data[data.length - 1];
  var periodChange = ((endItem.nav - startItem.nav) / startItem.nav) * 100;
  var sign = periodChange >= 0 ? "+" : "";
  var color = periodChange >= 0 ? "#059669" : "#dc2626";
  if (labelEl) {
    labelEl.innerHTML = titleText + ' &nbsp;•&nbsp; <span style="color:' + color + '">' + sign + periodChange.toFixed(2) + '%</span>';
  }

  var W = 900, H = 250;
  var padL = 58, padR = 18, padT = 18, padB = 32;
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

// ==================== 6. LOGO LOADER + JPG POSTER EXPORT & WHATSAPP SHARE ====================
function loadBrandLogo() {
  return new Promise(function(resolve) {
    var domLogo = document.querySelector('img[src*="logo" i], .logo img, nav img, header img');
    if (domLogo && domLogo.complete && domLogo.naturalWidth > 0) {
      resolve(domLogo);
      return;
    }
    var img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = function() { resolve(img); };
    img.onerror = function() { resolve(null); };
    img.src = "./logo.png";
  });
}

function drawLogoOnCanvas(ctx, logoImg, x, y, size) {
  if (logoImg) {
    ctx.drawImage(logoImg, x, y, size, size);
  } else {
    ctx.fillStyle = "#d4af37";
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0b192c";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("VW", x + size / 2, y + size / 2 + 8);
    ctx.textAlign = "left";
  }
}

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
  if (modal) modal.style.display = "none";
}

async function handlePosterExport(canvas, filename, captionText, isShare) {
  if (!canvas) return;
  if (!isShare) {
    triggerCanvasDownload(canvas, filename);
    return;
  }

  canvas.toBlob(async function(blob) {
    if (!blob) return;
    var file = new File([blob], filename, { type: "image/jpeg" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Vijora Wealth", text: captionText });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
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
    } else {
      window.open(WA_HOST + "/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(captionText), "_blank");
    }
  }, "image/jpeg", 0.95);
}

async function buildMfReportCanvas() {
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
  canvas.height = 520;
  var ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, 900, 520);
  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, 0, 900, 105);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, 105, 900, 5);

  var logoImg = await loadBrandLogo();
  drawLogoOnCanvas(ctx, logoImg, 40, 18, 68);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px sans-serif";
  ctx.fillText("VIJORA WEALTH", 122, 52);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("YOUR WEALTH, OUR COMMITMENT.  |  MUTUAL FUND FACT SHEET", 122, 80);

  ctx.fillStyle = "#0b192c";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(name.slice(0, 58), 40, 155);
  ctx.fillStyle = "#64748b";
  ctx.font = "16px sans-serif";
  ctx.fillText(meta, 40, 182);

  function drawBox(x, y, w, h, title, val) {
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
  }

  drawBox(40, 215, 260, 100, "Latest NAV (" + navDate + ")", nav);
  drawBox(320, 215, 260, 100, "1 Year Return", r1y);
  drawBox(600, 215, 260, 100, "Since Inception", rMax);
  drawBox(40, 335, 400, 95, "3 Years CAGR Return", r3y);
  drawBox(460, 335, 400, 95, "5 Years CAGR Return", r5y);

  ctx.fillStyle = "#0b192c";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("Contact Vijora Wealth (" + ARN_NUMBER + ") for SIP, Lumpsum, NFO & NCD Advisory  |  vijorawealth.com", 40, 480);

  return { canvas: canvas, name: name };
}

var downloadBtn = document.getElementById("download-jpg-btn");
if (downloadBtn) {
  downloadBtn.addEventListener("click", async function() {
    var res = await buildMfReportCanvas();
    handlePosterExport(res.canvas, res.name.replace(/[^a-z0-9]/gi, "_") + "_VijoraWealth.jpg", "", false);
  });
}

var waShareBtn = document.getElementById("whatsapp-share-btn");
if (waShareBtn) {
  waShareBtn.addEventListener("click", async function() {
    var res = await buildMfReportCanvas();
    handlePosterExport(
      res.canvas,
      res.name.replace(/[^a-z0-9]/gi, "_") + "_VijoraWealth.jpg",
      "Vijora Wealth (" + ARN_NUMBER + ") - " + res.name,
      true
    );
  });
}

// ==================== 7. NFO & NCD DATA + ALL-IN-ONE JPG POSTERS ====================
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
    if (!res.ok) return fallbackNCDs;

    var json = await res.json();
    var customList = Array.isArray(json) ? json : (json.ncds || json.data || []);
    if (customList.length === 0) return fallbackNCDs;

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

function injectPosterButtons(gridEl, type) {
  if (!gridEl || !gridEl.parentElement) return;
  var barId = "poster-bar-" + type;
  if (document.getElementById(barId)) return;

  var bar = document.createElement("div");
  bar.id = barId;
  bar.style.cssText = "display:flex; gap:10px; flex-wrap:wrap; margin:12px 0 18px 0;";

  var label = type === "nfo" ? "All NFOs (JPG)" : "All NCDs (JPG)";
  var fnName = type === "nfo" ? "downloadAllNfoPoster" : "downloadAllNcdPoster";

  bar.innerHTML =
    '<button type="button" onclick="' + fnName + '(false)" style="background:linear-gradient(135deg,#f3d97c,#d4af37);color:#0b192c;border:none;padding:10px 16px;border-radius:10px;font-weight:800;cursor:pointer;font-size:0.88rem;">⬇ Download ' + label + '</button>' +
    '<button type="button" onclick="' + fnName + '(true)" style="background:#16a34a;color:#ffffff;border:none;padding:10px 16px;border-radius:10px;font-weight:800;cursor:pointer;font-size:0.88rem;">📲 Share ' + label + ' on WhatsApp</button>';

  gridEl.parentElement.insertBefore(bar, gridEl);
}

async function renderOpportunities() {
  var nfoGrid = document.getElementById("nfo-grid");
  var ncdGrid = document.getElementById("ncd-grid");

  if (nfoGrid) {
    injectPosterButtons(nfoGrid, "nfo");

    var nfoSource = activeNFOs;
    try {
      var nfoRes = await fetch("./nfos.json?t=" + Date.now());
      if (nfoRes.ok) {
        var nfoJson = await nfoRes.json();
        var fetchedList = Array.isArray(nfoJson) ? nfoJson : (nfoJson.nfos || []);
        if (fetchedList.length > 0) nfoSource = fetchedList;
      }
    } catch (e) {}

    var today = new Date();
    today.setHours(0, 0, 0, 0);

    displayedNFOList = nfoSource
      .map(function(nfo) {
        var open = new Date(nfo.openDate);
        var close = new Date(nfo.closeDate);
        open.setHours(0, 0, 0, 0);
        close.setHours(23, 59, 59, 999);

        var dynamicStatus = nfo.status || "● Live NFO";
        if (!isNaN(open) && !isNaN(close)) {
          if (today < open) dynamicStatus = "● Upcoming NFO";
          else if (today.toDateString() === close.toDateString()) dynamicStatus = "● Closing Today";
          else if (today >= open && today <= close) dynamicStatus = "● Live NFO";
          else dynamicStatus = "CLOSED";
        }
        return Object.assign({}, nfo, { dynamicStatus: dynamicStatus });
      })
      .filter(function(nfo) { return nfo.dynamicStatus !== "CLOSED"; });

    setElText("home-nfo-count", displayedNFOList.length + " Active & Upcoming NFOs");

    nfoGrid.innerHTML = displayedNFOList.map(function(nfo) {
      var msg = encodeURIComponent("Hello Vijora Wealth, I would like details on investing in the *" + nfo.name + "* NFO.");
      return (
        '<div class="opp-card"><div>' +
        '<div class="opp-top"><span class="opp-tag">' + nfo.category + '</span><span class="opp-status">' + nfo.dynamicStatus + '</span></div>' +
        '<h3 class="opp-title">' + nfo.name + '</h3>' +
        '<div class="opp-metrics">' +
        '<div class="metric-item"><span>NFO Period</span><strong>' + nfo.openDate + ' - ' + nfo.closeDate + '</strong></div>' +
        '<div class="metric-item"><span>Allotment Date</span><strong>' + (nfo.allotmentDate || "—") + '</strong></div>' +
        '<div class="metric-item"><span>Min. Investment</span><strong>' + nfo.minInvest + '</strong></div>' +
        '<div class="metric-item"><span>Offer Price</span><strong>₹10 / Unit</strong></div>' +
        '<div class="metric-item" style="grid-column: span 2;"><span>Fund House</span><strong>' + nfo.amc + '</strong></div>' +
        '</div></div>' +
        '<a href="' + WA_HOST + '/' + WHATSAPP_NUMBER + '?text=' + msg + '" target="_blank" class="opp-cta">📲 Apply / Details on WhatsApp</a></div>'
      );
    }).join("");
  }

  if (ncdGrid) {
    injectPosterButtons(ncdGrid, "ncd");

    displayedNCDList = await fetchManualNCDs();
    ncdGrid.innerHTML = displayedNCDList.map(function(ncd) {
      var msg = encodeURIComponent(
        "Hello Vijora Wealth, I would like details on investing in the *" + ncd.name + "* NCD (Coupon: " + ncd.coupon + ", Maturity: " + ncd.maturityDate + ", Min. Investment: " + ncd.minInvest + ")."
      );
      return (
        '<div class="opp-card"><div>' +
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
        '<a href="' + WA_HOST + '/' + WHATSAPP_NUMBER + '?text=' + msg + '" target="_blank" class="opp-cta">📲 Request NCD Form on WhatsApp</a></div>'
      );
    }).join("");
  }
}

async function downloadAllNfoPoster(isShare) {
  var list = displayedNFOList.length > 0 ? displayedNFOList : activeNFOs;
  var W = 1080, headerH = 185, rowH = 126, footerH = 125;
  var H = headerH + (list.length * rowH) + footerH + 36;
  var canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  var ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#0b192c"; ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(0, headerH, W, 6);

  var logoImg = await loadBrandLogo();
  drawLogoOnCanvas(ctx, logoImg, 48, 32, 86);

  ctx.fillStyle = "#ffffff"; ctx.font = "bold 34px sans-serif"; ctx.fillText("VIJORA WEALTH", 152, 70);
  ctx.fillStyle = "#d4af37"; ctx.font = "bold 14px sans-serif"; ctx.fillText("YOUR WEALTH, OUR COMMITMENT.", 152, 96);

  ctx.fillStyle = "rgba(212, 175, 55, 0.18)"; ctx.fillRect(152, 114, 520, 34);
  ctx.strokeStyle = "#d4af37"; ctx.lineWidth = 1.5; ctx.strokeRect(152, 114, 520, 34);
  ctx.fillStyle = "#f7e488"; ctx.font = "bold 15px sans-serif"; ctx.fillText("LATEST NEW FUND OFFERS (NFO)  •  OFFER PRICE: ₹10/UNIT", 168, 136);

  var todayStr = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  ctx.fillStyle = "#cbd5e1"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "right";
  ctx.fillText("Updated: " + todayStr, W - 48, 56);
  ctx.fillStyle = "#f7e488"; ctx.fillText(ARN_NUMBER, W - 48, 82);
  ctx.textAlign = "left";

  list.forEach(function(nfo, idx) {
    var y = headerH + 22 + (idx * rowH);
    var cardW = W - 96, cardH = rowH - 16;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(48, y, cardW, cardH);
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.5; ctx.strokeRect(48, y, cardW, cardH);
    ctx.fillStyle = "#d4af37"; ctx.fillRect(48, y, 7, cardH);

    ctx.fillStyle = "#0b192c"; ctx.font = "bold 20px sans-serif"; ctx.fillText(nfo.name, 74, y + 36);
    ctx.fillStyle = "#64748b"; ctx.font = "15px sans-serif"; ctx.fillText(nfo.amc + "  •  " + nfo.category, 74, y + 62);
    ctx.fillStyle = "#1e293b"; ctx.font = "bold 15px sans-serif"; ctx.fillText("📅 Open: " + nfo.openDate + "   |   Close: " + nfo.closeDate + "   |   Min: " + nfo.minInvest, 74, y + 88);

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
  ctx.fillStyle = "#f7e488"; ctx.font = "bold 18px sans-serif"; ctx.fillText("Invest Now with VIJORA WEALTH (" + ARN_NUMBER + ")", 48, fy + 38);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 15px sans-serif"; ctx.fillText("📞 Call / WhatsApp: +91 96088 88804    |    ✉ " + CONTACT_EMAIL + "    |    🌐 vijorawealth.com", 48, fy + 68);
  ctx.fillStyle = "#94a3b8"; ctx.font = "13px sans-serif"; ctx.fillText("Disclaimer: Mutual Fund investments are subject to market risks. Please read all scheme related documents carefully.", 48, fy + 98);

  handlePosterExport(canvas, "Vijora_Wealth_Latest_NFOs_" + new Date().toISOString().slice(0, 10) + ".jpg", "VIJORA WEALTH (" + ARN_NUMBER + ") — Latest Active NFOs", !!isShare);
}

async function downloadAllNcdPoster(isShare) {
  var list = displayedNCDList.length > 0 ? displayedNCDList : fallbackNCDs;
  var W = 1080, headerH = 185, rowH = 126, footerH = 125;
  var H = headerH + (list.length * rowH) + footerH + 36;
  var canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  var ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#0b192c"; ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(0, headerH, W, 6);

  var logoImg = await loadBrandLogo();
  drawLogoOnCanvas(ctx, logoImg, 48, 32, 86);

  ctx.fillStyle = "#ffffff"; ctx.font = "bold 34px sans-serif"; ctx.fillText("VIJORA WEALTH", 152, 70);
  ctx.fillStyle = "#d4af37"; ctx.font = "bold 14px sans-serif"; ctx.fillText("YOUR WEALTH, OUR COMMITMENT.", 152, 96);

  ctx.fillStyle = "rgba(212, 175, 55, 0.18)"; ctx.fillRect(152, 114, 540, 34);
  ctx.strokeStyle = "#d4af37"; ctx.lineWidth = 1.5; ctx.strokeRect(152, 114, 540, 34);
  ctx.fillStyle = "#f7e488"; ctx.font = "bold 15px sans-serif"; ctx.fillText("HIGH-YIELD CORPORATE NCDs  •  FIXED INCOME BONDS", 168, 136);

  var todayStr = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  ctx.fillStyle = "#cbd5e1"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "right";
  ctx.fillText("Updated: " + todayStr, W - 48, 56);
  ctx.fillStyle = "#f7e488"; ctx.fillText(ARN_NUMBER, W - 48, 82);
  ctx.textAlign = "left";

  list.forEach(function(ncd, idx) {
    var y = headerH + 22 + (idx * rowH);
    var cardW = W - 96, cardH = rowH - 16;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(48, y, cardW, cardH);
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.5; ctx.strokeRect(48, y, cardW, cardH);
    ctx.fillStyle = "#d4af37"; ctx.fillRect(48, y, 7, cardH);

    ctx.fillStyle = "#0b192c"; ctx.font = "bold 20px sans-serif"; ctx.fillText(ncd.name, 74, y + 36);
    ctx.fillStyle = "#64748b"; ctx.font = "15px sans-serif"; ctx.fillText("Rating: " + ncd.rating + "  •  " + ncd.security + "  •  Payout: " + ncd.payout, 74, y + 62);
    ctx.fillStyle = "#1e293b"; ctx.font = "bold 15px sans-serif"; ctx.fillText("📅 Maturity: " + ncd.maturityDate + "   |   Min. Investment: " + ncd.minInvest + "   |   Face Value: " + (ncd.faceValue || "₹1,000"), 74, y + 88);

    ctx.fillStyle = "#dcfce7"; ctx.fillRect(W - 245, y + 20, 175, 42);
    ctx.fillStyle = "#166534"; ctx.font = "bold 18px sans-serif"; ctx.textAlign = "center"; ctx.fillText(ncd.coupon, W - 157, y + 47);
    ctx.textAlign = "left";
  });

  var fy = H - footerH;
  ctx.fillStyle = "#0b192c"; ctx.fillRect(0, fy, W, footerH);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(0, fy, W, 4);
  ctx.fillStyle = "#f7e488"; ctx.font = "bold 18px sans-serif"; ctx.fillText("Apply for NCDs with VIJORA WEALTH (" + ARN_NUMBER + ")", 48, fy + 38);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 15px sans-serif"; ctx.fillText("📞 Call / WhatsApp: +91 96088 88804    |    ✉ " + CONTACT_EMAIL + "    |    🌐 vijorawealth.com", 48, fy + 68);
  ctx.fillStyle = "#94a3b8"; ctx.font = "13px sans-serif"; ctx.fillText("Disclaimer: Corporate NCD investments are subject to credit and market risks. Read offer documents carefully.", 48, fy + 98);

  handlePosterExport(canvas, "Vijora_Wealth_High_Yield_NCDs_" + new Date().toISOString().slice(0, 10) + ".jpg", "VIJORA WEALTH (" + ARN_NUMBER + ") — High-Yield Corporate NCDs", !!isShare);
}

// ==================== 8. SIP & LUMPSUM CALCULATOR ====================
var calcMode = "sip";

function setCalcMode(mode) {
  calcMode = mode;
  var sipBtn = document.getElementById("mode-sip");
  var lumpBtn = document.getElementById("mode-lumpsum");
  if (sipBtn) sipBtn.classList.toggle("active", mode === "sip");
  if (lumpBtn) lumpBtn.classList.toggle("active", mode === "lumpsum");
  var label = document.getElementById("calc-amount-label");
  var slider = document.getElementById("calc-amount");
  if (label && slider) {
    if (mode === "sip") {
      label.textContent = "Monthly SIP Amount";
      slider.min = 500; slider.max = 200000; slider.step = 500; slider.value = 10000;
    } else {
      label.textContent = "One-Time Lumpsum Amount";
      slider.min = 5000; slider.max = 5000000; slider.step = 5000; slider.value = 100000;
    }
  }
  updateCalculator();
}

function updateCalculator() {
  var amtEl = document.getElementById("calc-amount");
  if (!amtEl) return;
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

async function exportCalcPoster(isShare) {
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

  ctx.fillStyle = "#f4f7fb"; ctx.fillRect(0, 
