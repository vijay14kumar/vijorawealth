// ==================== 0. UNIVERSAL ELEMENT HELPERS ====================
function findEl(ids) {
  for (var i = 0; i < ids.length; i++) {
    var el = document.getElementById(ids[i]);
    if (el) return el;
  }
  return null;
}

function setAnyText(ids, text) {
  var el = findEl(ids);
  if (el) el.textContent = text;
}

function switchSection(tabName) {
  var sections = ["home", "mf", "nfo", "ncd", "calc"];
  sections.forEach(function(sec) {
    var secEl = findEl(["section-" + sec, sec + "-section", sec + "Section"]);
    var tabEl = findEl(["tab-" + sec, sec + "-tab", sec + "Tab"]);
    if (secEl) secEl.style.display = (sec === tabName) ? "block" : "none";
    if (tabEl) tabEl.classList.toggle("active", sec === tabName);
  });
}

// ==================== 1. CONFIGURATION & STATE ====================
var WHATSAPP_NUMBER = "919608888804";
var ARN_NUMBER = "ARN-12345";
var CONTACT_EMAIL = "support@vijorawealth.com";

var SL = String.fromCharCode(47);
var DT = String.fromCharCode(46);
var MF_HOST = "https:" + SL + SL + "api" + DT + "mfapi" + DT + "in" + SL + "mf";
var AMFI_TXT_URL = "https:" + SL + SL + "www" + DT + "amfiindia" + DT + "com" + SL + "spages" + SL + "NAVAll" + DT + "txt";
var PROXY_1 = "https:" + SL + SL + "api" + DT + "allorigins" + DT + "win" + SL + "raw?url=";
var PROXY_2 = "https:" + SL + SL + "corsproxy" + DT + "io" + SL + "?";
var WA_HOST = "https:" + SL + SL + "wa" + DT + "me";

var allSchemes = [];
var localNavMap = {};
var schemeCache = {};
var currentNavHistory = [];
var displayedNFOList = [];
var displayedNCDList = [];
var amfiLiveMap = null;

function getStatusElement() {
  var byId = findEl(["search-status", "searchStatus", "mf-status", "status-text"]);
  if (byId) return byId;
  var allEls = document.querySelectorAll("p, div, span");
  for (var i = 0; i < allEls.length; i++) {
    var el = allEls[i];
    if (
      el.children.length === 0 &&
      (el.textContent.indexOf("Instant Search Ready") !== -1 ||
        el.textContent.indexOf("Live Search Ready") !== -1 ||
        el.textContent.indexOf("Loading Mutual Fund") !== -1)
    ) {
      return el;
    }
  }
  return null;
}

function getSearchInput() {
  return (
    findEl(["fund-search", "searchInput", "mf-search", "scheme-search", "search-box"]) ||
    document.querySelector('input[type="text"], input[type="search"]')
  );
}

function getDropdownEl() {
  var existing = findEl(["search-results", "searchResults", "dropdown", "suggestions", "search-dropdown"]);
  if (existing) return existing;
  var inp = getSearchInput();
  if (inp && inp.parentElement) {
    var div = document.createElement("div");
    div.id = "search-results";
    div.style.cssText = "position:absolute;top:100%;left:0;right:0;background:#fff;border:1px solid #cbd5e1;border-radius:10px;max-height:280px;overflow-y:auto;z-index:999;box-shadow:0 10px 25px rgba(0,0,0,0.12);display:none;";
    inp.parentElement.style.position = "relative";
    inp.parentElement.appendChild(div);
    return div;
  }
  return null;
}

function getHeadingByText(txt) {
  var hs = document.querySelectorAll("h1, h2, h3, h4, div, p, span");
  for (var i = 0; i < hs.length; i++) {
    if (hs[i].children.length === 0 && hs[i].textContent.trim().indexOf(txt) !== -1) {
      return hs[i];
    }
  }
  return null;
}

// ==================== 2. LOAD SCHEMES FROM GITHUB nav_data.json ====================
async function initMutualFunds() {
  var statusEl = getStatusElement();
  if (statusEl) {
    statusEl.textContent = "⏳ Loading Mutual Fund Schemes...";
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
    var saved = localStorage.getItem("vw_master_schemes_v12");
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

  try {
    var res = await fetchJsonWithFallback(MF_HOST, 15000);
    if (Array.isArray(res) && res.length > 5000) {
      mergeSchemeLists(res);
      if (statusEl) {
        statusEl.textContent = "✓ Live Search Ready! (" + allSchemes.length.toLocaleString() + " Schemes) Type the fund name.";
        statusEl.style.color = "#059669";
      }
      try {
        localStorage.setItem("vw_master_schemes_v12", JSON.stringify({ time: Date.now(), data: res }));
      } catch (e) {}
      return;
    }
  } catch (e) {}

  if (statusEl) {
    statusEl.textContent = "✓ Live Search Ready! Type the fund name.";
    statusEl.style.color = "#059669";
  }
}

async function loadLocalBackupJson() {
  try {
    var res = await fetch("./nav_data.json?t=" + Date.now());
    if (!res.ok) return;
    var json = await res.json();
    if (!Array.isArray(json)) return;

    var existingCodes = new Set(allSchemes.map(function(s) { return String(s.schemeCode); }));

    for (var i = 0; i < json.length; i++) {
      var item = json[i];
      var code = String(item.c || item.schemeCode || "");
      var name = item.n || item.schemeName || "";
      if (code) {
        localNavMap[code] = item;
        if (name && !existingCodes.has(code)) {
          existingCodes.add(code);
          allSchemes.push({ schemeCode: code, schemeName: name });
        }
      }
    }
  } catch (e) {
    console.warn("GitHub nav_data.json load error:", e);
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

async function fetchJsonWithFallback(targetUrl, timeoutMs) {
  var endpoints = [
    targetUrl,
    PROXY_1 + encodeURIComponent(targetUrl),
    PROXY_2 + encodeURIComponent(targetUrl)
  ];

  for (var i = 0; i < endpoints.length; i++) {
    try {
      var controller = new AbortController();
      var timer = setTimeout(function() { controller.abort(); }, timeoutMs || 15000);
      var res = await fetch(endpoints[i], { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      var data = await res.json();
      if (data) return data;
    } catch (e) {}
  }
  throw new Error("All endpoints failed for " + targetUrl);
}

async function fetchFromAmfiLive(code) {
  try {
    if (!amfiLiveMap) {
      var endpoints = [
        PROXY_1 + encodeURIComponent(AMFI_TXT_URL),
        PROXY_2 + encodeURIComponent(AMFI_TXT_URL)
      ];
      var rawTxt = "";
      for (var i = 0; i < endpoints.length; i++) {
        try {
          var res = await fetch(endpoints[i]);
          if (res.ok) {
            var txt = await res.text();
            if (txt && txt.length > 100000 && txt.indexOf(";") !== -1) {
              rawTxt = txt;
              break;
            }
          }
        } catch (err) {}
      }
      if (!rawTxt) return null;

      amfiLiveMap = {};
      var currentAmc = "AMFI Verified";
      var lines = rawTxt.split(/\r?\n/);
      for (var j = 0; j < lines.length; j++) {
        var line = lines[j].trim();
        if (!line) continue;
        if (line.indexOf(";") !== -1) {
          var parts = line.split(";");
          if (parts.length >= 6 && /^\d+$/.test(parts[0].trim())) {
            var sCode = parts[0].trim();
            var navVal = parseFloat(parts[4].trim());
            if (!isNaN(navVal) && navVal > 0) {
              amfiLiveMap[sCode] = {
                name: parts[3].trim(),
                nav: navVal,
                date: parts[5].trim(),
                amc: currentAmc
              };
            }
          }
        } else if (
          line.indexOf("Open Ended") !== 0 &&
          line.indexOf("Close Ended") !== 0 &&
          line.indexOf("Interval Fund") !== 0 &&
          line.indexOf("Scheme Code") === -1
        ) {
          currentAmc = line;
        }
      }
    }
    return amfiLiveMap[code] || null;
  } catch (e) {
    return null;
  }
}

// ==================== 3. SEARCH LOGIC ====================
var searchTimeout = null;

function bindSearchBox() {
  var searchInput = getSearchInput();
  var dropdown = getDropdownEl();
  if (!searchInput || !dropdown || searchInput.dataset.vwBound) return;
  searchInput.dataset.vwBound = "1";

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
      renderSearchDropdown(matches, dropdown);
      return;
    }

    dropdown.innerHTML = '<div class="search-item" style="padding:10px 14px;cursor:pointer;">🔍 Searching "' + query + '"...</div>';
    dropdown.style.display = "block";

    searchTimeout = setTimeout(async function() {
      try {
        var apiMatches = await fetchJsonWithFallback(MF_HOST + SL + "search?q=" + encodeURIComponent(query), 10000);
        if ((!apiMatches || apiMatches.length === 0) && words.length > 1) {
          var broad = await fetchJsonWithFallback(MF_HOST + SL + "search?q=" + encodeURIComponent(words[0]), 10000);
          apiMatches = broad.filter(function(s) {
            var lower = s.schemeName.toLowerCase();
            return words.every(function(w) { return lower.indexOf(w) !== -1; });
          });
        }
        renderSearchDropdown((apiMatches || []).slice(0, 60), dropdown);
      } catch (err) {
        dropdown.innerHTML = '<div class="search-item" style="padding:10px 14px;">⚠ Server is slightly slow, please try again</div>';
      }
    }, 250);
  });
}

function renderSearchDropdown(list, dropdown) {
  if (!dropdown) return;
  if (!list || list.length === 0) {
    dropdown.innerHTML = '<div class="search-item" style="padding:10px 14px;color:#64748b;">No scheme found — please check the spelling</div>';
  } else {
    dropdown.innerHTML = list
      .map(function(m) {
        return '<div class="search-item" style="padding:10px 14px;border-bottom:1px solid #f1f5f9;cursor:pointer;color:#0b192c;font-size:13px;" onclick="selectScheme(\'' + m.schemeCode + '\')">' + m.schemeName + '</div>';
      })
      .join("");
  }
  dropdown.style.display = "block";
}

document.addEventListener("click", function(e) {
  var dropdown = getDropdownEl();
  var inp = getSearchInput();
  if (dropdown && e.target !== inp && !dropdown.contains(e.target)) {
    dropdown.style.display = "none";
  }
});

function selectScheme(code) {
  var dropdown = getDropdownEl();
  var inp = getSearchInput();
  if (dropdown) dropdown.style.display = "none";
  if (inp) inp.value = "";
  loadSchemeDetails(code);
}

function selectQuickFund(code) {
  loadSchemeDetails(code);
}

// ==================== 4. LOAD SCHEME DETAILS ====================
function setSchemeTitleText(text) {
  var el = findEl(["scheme-name", "schemeName", "schemeTitle", "fund-name"]) || getHeadingByText("Loading scheme");
  if (el) el.textContent = text;
}

function setSchemeMetaText(text) {
  var el = findEl(["scheme-meta", "schemeMeta", "schemeCategory", "fund-meta"]) || getHeadingByText("Category · Fund House");
  if (el) el.textContent = text;
}

async function loadSchemeDetails(code) {
  code = String(code);

  var reportBox = findEl(["scheme-report-area", "schemeReport", "mf-report-card"]);
  if (reportBox) reportBox.style.display = "block";

  if (schemeCache[code]) {
    applySchemeData(schemeCache[code], code);
    return;
  }

  var localItem = localNavMap[code];
  var matchedScheme = allSchemes.find(function(s) { return String(s.schemeCode) === code; });
  var initialName = (localItem && localItem.n) || (matchedScheme && matchedScheme.schemeName) || "Loading scheme data...";
  var localNavVal = localItem && localItem.v ? parseFloat(localItem.v) : NaN;
  var initialDate = (localItem && localItem.d) ? "As on " + localItem.d : "Fetching live AMFI NAV…";

  setSchemeTitleText(initialName);
  setSchemeMetaText("Mutual Fund · AMFI Verified · Code: " + code);
  setAnyText(["latest-nav", "latestNav", "nav-value", "navValue"], !isNaN(localNavVal) && localNavVal > 0 ? "₹" + localNavVal.toFixed(4) : "Loading…");
  setAnyText(["nav-date", "navDate", "as-of-date"], initialDate);

  ["top-1y-return", "return-max", "ret-1m", "ret-3m", "ret-6m", "ret-1y", "ret-3y", "ret-5y", "lump-1y", "lump-3y", "lump-5y", "week-52-range", "inception-date"].forEach(function(id) {
    setAnyText([id], "—");
  });

  var chartBox = findEl(["svg-chart-box", "chart-box", "navChart", "chartContainer"]);
  if (chartBox) {
    chartBox.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748b;font-weight:600;">⏳ Fetching Live AMFI NAV & Growth Chart...</div>';
  }

  fetchJsonWithFallback(MF_HOST + SL + code + SL + "latest", 8000)
    .then(function(latestJson) {
      if (!schemeCache[code] && latestJson && Array.isArray(latestJson.data) && latestJson.data.length > 0) {
        var meta = latestJson.meta || {};
        var latestEntry = latestJson.data[0];
        var navNum = parseFloat(latestEntry.nav);
        if (meta.scheme_name) setSchemeTitleText(meta.scheme_name);
        setSchemeMetaText((meta.scheme_category || "Mutual Fund") + " · " + (meta.fund_house || "AMFI Verified") + " · Code: " + code);
        if (!isNaN(navNum)) {
          setAnyText(["latest-nav", "latestNav", "nav-value", "navValue"], "₹" + navNum.toFixed(4));
          setAnyText(["nav-date", "navDate", "as-of-date"], "As on " + latestEntry.date);
        }
      }
    })
    .catch(function() {});

  try {
    var fullJson = await fetchJsonWithFallback(MF_HOST + SL + code, 18000);
    if (fullJson && Array.isArray(fullJson.data) && fullJson.data.length > 0) {
      schemeCache[code] = fullJson;
      applySchemeData(fullJson, code);
      return;
    }
  } catch (e) {
    console.warn("Full history fetch error for " + code, e);
  }

  var amfiEntry = await fetchFromAmfiLive(code);
  if (amfiEntry && !schemeCache[code]) {
    setSchemeTitleText(amfiEntry.name || initialName);
    setSchemeMetaText("Mutual Fund · " + amfiEntry.amc + " · Code: " + code);
    setAnyText(["latest-nav", "latestNav", "nav-value", "navValue"], "₹" + amfiEntry.nav.toFixed(4));
    setAnyText(["nav-date", "navDate", "as-of-date"], "As on " + amfiEntry.date + " (AMFI Live)");
    if (chartBox) {
      chartBox.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748b;font-weight:600;">✓ Live AMFI NAV Loaded</div>';
    }
    return;
  }

  if (!schemeCache[code]) {
    setAnyText(["nav-date", "navDate", "as-of-date"], "Slow server — click fund again to retry");
  }
}

function applySchemeData(json, code) {
  var meta = json.meta || {};
  var schemeCode = meta.scheme_code || code || "";
  var localItem = localNavMap[code];
  setSchemeTitleText(meta.scheme_name || (localItem && localItem.n) || json.schemeName || "Mutual Fund Scheme");
  setSchemeMetaText(
    (meta.scheme_category || "Mutual Fund") +
    " · " +
    (meta.fund_house || "AMFI Verified") +
    (schemeCode ? " · Code: " + schemeCode : "")
  );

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
  if (!currentNavHistory || currentNavHistory.length === 0) return;

  var latest = currentNavHistory[currentNavHistory.length - 1];
  var first = currentNavHistory[0];

  setAnyText(["latest-nav", "latestNav", "nav-value", "navValue"], "₹" + latest.nav.toFixed(4));
  setAnyText(["nav-date", "navDate", "as-of-date"], "As on " + latest.dateStr);
  setAnyText(["inception-date", "inceptionDate"], "Since " + first.dateStr);

  var oneYearAgoTime = latest.dateObj.getTime() - 365 * 24 * 60 * 60 * 1000;
  var last1YData = currentNavHistory.filter(function(d) { return d.dateObj.getTime() >= oneYearAgoTime; });
  var navs1Y = (last1YData.length > 0 ? last1YData : currentNavHistory).map(function(d) { return d.nav; });
  setAnyText(["week-52-range", "week52Range", "range52w"], "₹" + Math.min.apply(null, navs1Y).toFixed(2) + " / ₹" + Math.max.apply(null, navs1Y).toFixed(2));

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

  setAnyText(["top-1y-return", "top1yReturn"], formatPct(r1y));
  setAnyText(["return-max", "returnMax", "since-inception-return"], formatPct(rMax) + (totalYears >= 1 ? " CAGR" : ""));

  setAnyText(["ret-1m", "ret1m"], formatPct(r1m));
  setAnyText(["ret-3m", "ret3m"], formatPct(r3m));
  setAnyText(["ret-6m", "ret6m"], formatPct(r6m));
  setAnyText(["ret-1y", "ret1y"], formatPct(r1y));
  setAnyText(["ret-3y", "ret3y"], formatPct(r3y));
  setAnyText(["ret-5y", "ret5y"], formatPct(r5y));

  function setLump(ids, ret, isCagr, yrs) {
    var el = findEl(ids);
    if (!el) return;
    if (ret === null) { el.textContent = "—"; return; }
    var val = isCagr ? 100000 * Math.pow(1 + ret / 100, yrs) : 100000 * (1 + ret / 100);
    el.textContent = "₹" + Math.round(val).toLocaleString("en-IN");
  }
  setLump(["lump-1y", "lump1y"], r1y, false, 1);
  setLump(["lump-3y", "lump3y"], r3y, true, 3);
  setLump(["lump-5y", "lump5y"], r5y, true, 5);
}

// ==================== 5. BUILT-IN INTERACTIVE SVG GRAPH ====================
document.querySelectorAll(".range-btn[data-range]").forEach(function(btn) {
  btn.addEventListener("click", function() {
    document.querySelectorAll(".range-btn[data-range]").forEach(function(b) {
      b.classList.remove("active");
    });
    btn.classList.add("active");
    renderSvgGraph(btn.dataset.range);
  });
});

function renderSvgGraph(range) {
  var container = findEl(["svg-chart-box", "chart-box", "navChart", "chartContainer"]);
  var labelEl = findEl(["chart-range-label", "chartRangeLabel"]);
  if (!container) return;

  if (!currentNavHistory || currentNavHistory.length === 0) {
    container.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748b;font-weight:600;">⏳ Loading NAV Graph...</div>';
    return;
  }

  var latest = currentNavHistory[currentNavHistory.length - 1];
  var days = 365;
  var titleText = "NAV Growth Graph (1 Year)";
  if (range === "1M") { days = 30; titleText = "NAV Growth Graph (1 Month)"; }
  else if (range === "3M") { days = 90; titleText = "NAV Growth Graph (3 Months)"; }
  else if (range === "6M") { days = 180; titleText = "NAV Growth Graph (6 Months)"; }
  else if (range === "1Y") { days = 365; titleText = "NAV Growth Graph (1 Year)"; }
  else if (range === "3Y") { days = 365 * 3; titleText = "NAV Growth Graph (3 Years)"; }
  else if (range === "5Y") { days = 365 * 5; titleText = "NAV Growth Graph (5 Years)"; }
  else if (range === "MAX") { days = 365 * 60; titleText = "NAV Growth Graph (Since Inception)"; }

  var cutoff = latest.dateObj.getTime() - days * 86400000;
  var data = range === "MAX"
    ? currentNavHistory.slice()
    : currentNavHistory.filter(function(d) { return d.dateObj.getTime() >= cutoff; });

  if (data.length < 2) data = currentNavHistory.slice();

  if (data.length > 140) {
    var step = Math.ceil(data.length / 140);
    data = data.filter(function(_, idx) { return idx % step === 0 || idx === data.length - 1; });
  }

  var startItem = data[0];
  var endItem = data[data.length - 1];
  var periodChange = startItem.nav ? ((endItem.nav - startItem.nav) / startItem.nav) * 100 : 0;
  var sign = periodChange >= 0 ? "+" : "";
  var lineColor = periodChange >= 0 ? "#059669" : "#dc2626";

  if (labelEl) {
    labelEl.innerHTML = titleText + ' &nbsp;•&nbsp; <span style="color:' + lineColor + ';font-weight:800;">' + sign + periodChange.toFixed(2) + '%</span>';
  }

  var W = 900, H = 220;
  var padL = 62, padR = 20, padT = 18, padB = 30;
  var chartW = W - padL - padR;
  var chartH = H - padT - padB;

  var navs = data.map(function(d) { return d.nav; });
  var minNav = Math.min.apply(null, navs);
  var maxNav = Math.max.apply(null, navs);
  var span = (maxNav - minNav) || 1;
  var denom = Math.max(data.length - 1, 1);

  var points = data.map(function(d, i) {
    var x = padL + (i / denom) * chartW;
    var y = padT + chartH - ((d.nav - minNav) / span) * chartH;
    return { x: x, y: y, nav: d.nav, dateStr: d.dateStr };
  });

  var linePath = points.map(function(p, i) {
    return (i === 0 ? "M" : "L") + p.x.toFixed(1) + "," + p.y.toFixed(1);
  }).join(" ");

  var lastP = points[points.length - 1];
  var firstP = points[0];
  var areaPath = linePath + " L" + lastP.x.toFixed(1) + "," + (padT + chartH) + " L" + firstP.x.toFixed(1) + "," + (padT + chartH) + " Z";
  var midNav = (minNav + maxNav) / 2;
  var midIdx = Math.floor(data.length / 2);

  container.style.position = "relative";
  container.innerHTML =
    '<div id="vw-chart-tip" style="display:none;position:absolute;top:6px;right:16px;background:#0b192c;color:#ffffff;padding:5px 11px;border-radius:8px;font-size:12px;font-weight:700;border:1px solid #d4af37;pointer-events:none;z-index:5;"></div>' +
    '<svg id="vw-nav-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="width:100%;height:100%;display:block;overflow:visible;cursor:crosshair;">' +
    '<defs><linearGradient id="vwGoldGrad" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="' + lineColor + '" stop-opacity="0.28"/>' +
    '<stop offset="100%" stop-color="' + lineColor + '" stop-opacity="0.01"/>' +
    '</linearGradient></defs>' +
    '<line x1="' + padL + '" y1="' + padT + '" x2="' + (W - padR) + '" y2="' + padT + '" stroke="#e2e8f0" stroke-dasharray="4"/>' +
    '<line x1="' + padL + '" y1="' + (padT + chartH / 2) + '" x2="' + (W - padR) + '" y2="' + (padT + chartH / 2) + '" stroke="#e2e8f0" stroke-dasharray="4"/>' +
    '<line x1="' + padL + '" y1="' + (padT + chartH) + '" x2="' + (W - padR) + '" y2="' + (padT + chartH) + '" stroke="#cbd5e1"/>' +
    '<text x="' + (padL - 8) + '" y="' + (padT + 4) + '" text-anchor="end" font-size="11" fill="#64748b">₹' + maxNav.toFixed(2) + '</text>' +
    '<text x="' + (padL - 8) + '" y="' + (padT + chartH / 2 + 4) + '" text-anchor="end" font-size="11" fill="#64748b">₹' + midNav.toFixed(2) + '</text>' +
    '<text x="' + (padL - 8) + '" y="' + (padT + chartH) + '" text-anchor="end" font-size="11" fill="#64748b">₹' + minNav.toFixed(2) + '</text>' +
    '<text x="' + padL + '" y="' + (H - 8) + '" text-anchor="start" font-size="11" fill="#64748b">' + startItem.dateStr + '</text>' +
    '<text x="' + (padL + chartW / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#64748b">' + data[midIdx].dateStr + '</text>' +
    '<text x="' + (W - padR) + '" y="' + (H - 8) + '" text-anchor="end" font-size="11" fill="#64748b">' + endItem.dateStr + '</text>' +
    '<path d="' + areaPath + '" fill="url(#vwGoldGrad)"/>' +
    '<path d="' + linePath + '" fill="none" stroke="' + lineColor + '" stroke-width="2.6" stroke-linejoin="round"/>' +
    '<line id="vw-hover-line" x1="' + lastP.x + '" y1="' + padT + '" x2="' + lastP.x + '" y2="' + (padT + chartH) + '" stroke="#94a3b8" stroke-dasharray="3" style="display:none;"/>' +
    '<circle id="vw-hover-dot" cx="' + lastP.x + '" cy="' + lastP.y + '" r="4.8" fill="#d4af37" stroke="#0b192c" stroke-width="2"/>' +
    '</svg>';

  var svgEl = document.getElementById("vw-nav-svg");
  var tipEl = document.getElementById("vw-chart-tip");
  var dotEl = document.getElementById("vw-hover-dot");
  var vLineEl = document.getElementById("vw-hover-line");

  if (svgEl && tipEl && dotEl && vLineEl) {
    function handleMove(clientX) {
      var rect = svgEl.getBoundingClientRect();
      if (!rect.width) return;
      var svgX = ((clientX - rect.left) / rect.width) * W;
      var ratio = Math.max(0, Math.min(1, (svgX - padL) / chartW));
      var idx = Math.round(ratio * (points.length - 1));
      var pt = points[idx];
      if (!pt) return;
      dotEl.setAttribute("cx", pt.x.toFixed(1));
      dotEl.setAttribute("cy", pt.y.toFixed(1));
      vLineEl.setAttribute("x1", pt.x.toFixed(1));
      vLineEl.setAttribute("x2", pt.x.toFixed(1));
      vLineEl.style.display = "block";
      tipEl.textContent = pt.dateStr + "  •  NAV: ₹" + pt.nav.toFixed(4);
      tipEl.style.display = "block";
    }

    svgEl.addEventListener("mousemove", function(e) { handleMove(e.clientX); });
    svgEl.addEventListener("touchmove", function(e) {
      if (e.touches && e.touches[0]) handleMove(e.touches[0].clientX);
    }, { passive: true });
    svgEl.addEventListener("mouseleave", function() {
      vLineEl.style.display = "none";
      tipEl.style.display = "none";
      dotEl.setAttribute("cx", lastP.x.toFixed(1));
      dotEl.setAttribute("cy", lastP.y.toFixed(1));
    });
  }
}

// ==================== 6. LOGO LOADER (logo.jpg) + JPG POSTER EXPORT ====================
function loadBrandLogo() {
  return new Promise(function(resolve) {
    var img = new Image();
    img.onload = function() { resolve(img); };
    img.onerror = function() { resolve(null); };
    img.src = "./logo.jpg";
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

    triggerCanvasDownload(canvas, filename);
    window.open(WA_HOST + SL + "?text=" + encodeURIComponent(captionText), "_blank");
  }, "image/jpeg", 0.95);
}

async function buildMfReportCanvas() {
  var nameEl = findEl(["scheme-name", "schemeName", "schemeTitle", "fund-name"]);
  var metaEl = findEl(["scheme-meta", "schemeMeta", "schemeCategory", "fund-meta"]);
  var navEl = findEl(["latest-nav", "latestNav", "nav-value", "navValue"]);
  var dateEl = findEl(["nav-date", "navDate", "as-of-date"]);
  var r1yEl = findEl(["ret-1y", "ret1y"]);
  var r3yEl = findEl(["ret-3y", "ret3y"]);
  var r5yEl = findEl(["ret-5y", "ret5y"]);
  var rMaxEl = findEl(["return-max", "returnMax", "since-inception-return"]);

  var name = nameEl ? nameEl.textContent : "Mutual Fund Scheme";
  var meta = metaEl ? metaEl.textContent : "AMFI Verified";
  var nav = navEl ? navEl.textContent : "—";
  var navDate = dateEl ? dateEl.textContent : "";
  var r1y = r1yEl ? r1yEl.textContent : "—";
  var r3y = r3yEl ? r3yEl.textContent : "—";
  var r5y = r5yEl ? r5yEl.textContent : "—";
  var rMax = rMaxEl ? rMaxEl.textContent : "—";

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
  ctx.fillText("YOUR WEALTH, OUR COMMITMENT  |  MUTUAL FUND FACT SHEET", 122, 80);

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

var downloadBtn = findEl(["download-jpg-btn", "downloadJpgBtn"]);
if (downloadBtn) {
  downloadBtn.addEventListener("click", async function() {
    var res = await buildMfReportCanvas();
    handlePosterExport(res.canvas, res.name.replace(/[^a-z0-9]/gi, "_") + "_VijoraWealth.jpg", "", false);
  });
}

var waShareBtn = findEl(["whatsapp-share-btn", "whatsappShareBtn"]);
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

// ==================== 7. GITHUB nfos.json & ncds.json LOADER ====================
var fallbackNFOs = [
  { amc: "HDFC Mutual Fund", name: "HDFC BSE Capital Markets ETF", category: "Sectoral / Capital Markets ETF", openDate: "24 Dec 2026", closeDate: "04 Jan 2027", allotmentDate: "11 Jan 2027", minInvest: "₹500", status: "● Live NFO" },
  { amc: "Motilal Oswal Mutual Fund", name: "Motilal Oswal Nifty Energy Index Fund", category: "Thematic Index Fund", openDate: "22 Dec 2026", closeDate: "31 Dec 2026", allotmentDate: "07 Jan 2027", minInvest: "₹500 (SIP/Lumpsum)", status: "● Live NFO" }
];

var fallbackNCDs = [
  { issuer: "Muthoot Finance Ltd", name: "Muthoot Finance Ltd Secured NCD", rating: "CRISIL AA+/Stable", coupon: "9.75% p.a.", maturityDate: "36 / 60 Months", security: "Secured", payout: "Monthly / Annual", faceValue: "₹1,000", minInvest: "₹10,000", status: "● Active" },
  { issuer: "Shriram Finance Ltd", name: "Shriram Finance Ltd Secured NCD", rating: "ICRA AA/Stable", coupon: "10.15% p.a.", maturityDate: "36 / 60 Months", security: "Secured", payout: "Monthly / Cumulative", faceValue: "₹1,000", minInvest: "₹10,000", status: "● Active" }
];

async function fetchGitHubNFOs() {
  try {
    var res = await fetch("./nfos.json?t=" + Date.now());
    if (!res.ok) return fallbackNFOs;
    var json = await res.json();
    var list = Array.isArray(json) ? json : (json.nfos || json.data || []);
    if (list.length === 0) return fallbackNFOs;

    return list.map(function(item) {
      return {
        amc: item.amc || item.fund_house || "Mutual Fund",
        name: item.name || item.scheme_name || "New Fund Offer",
        category: item.category || item.scheme_category || "Mutual Fund NFO",
        openDate: item.openDate || item.open_date || "—",
        closeDate: item.closeDate || item.close_date || "—",
        allotmentDate: item.allotmentDate || item.allotment_date || "—",
        minInvest: item.minInvest || item.min_investment || "₹500",
        status: item.status || "● Live NFO"
      };
    });
  } catch (e) {
    return fallbackNFOs;
  }
}

async function fetchGitHubNCDs() {
  try {
    var res = await fetch("./ncds.json?t=" + Date.now());
    if (!res.ok) return fallbackNCDs;
    var json = await res.json();
    var list = Array.isArray(json) ? json : (json.ncds || json.data || []);
    if (list.length === 0) return fallbackNCDs;

    return list.map(function(item) {
      return {
        issuer: item.issuer || item.company || item.name || "Corporate Issuer",
        name: item.name || item.issuer || item.company || "Secured NCD Issue",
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
  var nfoGrid = findEl(["nfo-grid", "nfoGrid", "nfo-list", "nfoContainer"]);
  var ncdGrid = findEl(["ncd-grid", "ncdGrid", "ncd-list", "ncdContainer"]);

  if (nfoGrid) {
    var nfoSource = await fetchGitHubNFOs();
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
        '<a href="' + WA_HOST + SL + WHATSAPP_NUMBER + '?text=' + msg + '" target="_blank" class="opp-cta">📲 Apply / Details on WhatsApp</a></div>'
      );
    }).join("");
  }

  if (ncdGrid) {
    displayedNCDList = await fetchGitHubNCDs();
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
        '<a href="' + WA_HOST + SL + WHATSAPP_NUMBER + '?text=' + msg + '" target="_blank" class="opp-cta">📲 Request NCD Form on WhatsApp</a></div>'
      );
    }).join("");
  }
}

// ==================== 8. SIP & LUMPSUM CALCULATOR ====================
var calcMode = "sip";

function setCalcMode(mode) {
  calcMode = mode;
  var sipBtn = findEl(["mode-sip", "sipModeBtn"]);
  var lumpBtn = findEl(["mode-lumpsum", "lumpsumModeBtn"]);
  if (sipBtn) sipBtn.classList.toggle("active", mode === "sip");
  if (lumpBtn) lumpBtn.classList.toggle("active", mode === "lumpsum");

  var label = findEl(["calc-amount-label", "calcAmountLabel"]);
  var slider = findEl(["calc-amount", "calcAmount"]);
  if (label && slider) {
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
  }
  updateCalculator();
}

function updateCalculator() {
  var amtEl = findEl(["calc-amount", "calcAmount"]);
  var rateEl = findEl(["calc-rate", "calcRate"]);
  var yearsEl = findEl(["calc-years", "calcYears"]);
  if (!amtEl || !rateEl || !yearsEl) return;

  var amount = parseFloat(amtEl.value) || 0;
  var rate = parseFloat(rateEl.value) || 0;
  var years = parseInt(yearsEl.value, 10) || 1;

  setAnyText(["calc-amount-display", "calcAmountDisplay"], "₹" + amount.toLocaleString("en-IN"));
  setAnyText(["calc-rate-display", "calcRateDisplay"], rate + "%");
  setAnyText(["calc-years-display", "calcYearsDisplay"], years + " Years");

  var invested = 0;
  var totalValue = 0;

  if (calcMode === "sip") {
    var months = years * 12;
    var monthlyRate = rate / 12 / 100;
    invested = amount * months;
    if (monthlyRate > 0) {
      totalValue = amount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
    } else {
      totalValue = invested;
    }
  } else {
    invested = amount;
    totalValue = amount * Math.pow(1 + rate / 100, years);
  }

  var gain = Math.max(0, totalValue - invested);
  setAnyText(["calc-invested", "calcInvested"], "₹" + Math.round(invested).toLocaleString("en-IN"));
  setAnyText(["calc-gain", "calcGain"], "₹" + Math.round(gain).toLocaleString("en-IN"));
  setAnyText(["calc-total", "calcTotal"], "₹" + Math.round(totalValue).toLocaleString("en-IN"));
}

async function exportCalcPoster(isShare) {
  var amtEl = findEl(["calc-amount-display", "calcAmountDisplay"]);
  var rateEl = findEl(["calc-rate-display", "calcRateDisplay"]);
  var yrsEl = findEl(["calc-years-display", "calcYearsDisplay"]);
  var invEl = findEl(["calc-invested", "calcInvested"]);
  var gainEl = findEl(["calc-gain", "calcGain"]);
  var totEl = findEl(["calc-total", "calcTotal"]);

  var amt = amtEl ? amtEl.textContent : "₹10,000";
  var rate = rateEl ? rateEl.textContent : "12%";
  var yrs = yrsEl ? yrsEl.textContent : "15 Years";
  var inv = invEl ? invEl.textContent : "₹18,00,000";
  var gain = gainEl ? gainEl.textContent : "₹32,45,760";
  var tot = totEl ? totEl.textContent : "₹50,45,760";
  var type = calcMode === "sip" ? "Monthly SIP Plan" : "One-Time Lumpsum Plan";

  var canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 520;
  var ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, 900, 520);
  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, 0, 900, 108);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, 108, 900, 5);

  var logoImg = await loadBrandLogo();
  drawLogoOnCanvas(ctx, logoImg, 36, 16, 74);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText("VIJORA WEALTH", 124, 52);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 13px sans-serif";
  ctx.fillText("YOUR WEALTH, OUR COMMITMENT  |  WEALTH PROJECTION PLAN", 124, 80);

  ctx.fillStyle = "#0b192c";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(type + " (" + amt + " for " + yrs + " @ " + rate + " p.a.)", 40, 158);

  function drawBox(x, y, w, h, title, val, color) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#64748b";
    ctx.font = "15px sans-serif";
    ctx.fillText(title, x + 20, y + 36);
    ctx.fillStyle = color;
    ctx.font = "bold 26px sans-serif";
    ctx.fillText(val, x + 20, y + 78);
  }

  drawBox(40, 195, 400, 110, "Total Invested Amount", inv, "#0b192c");
  drawBox(460, 195, 400, 110, "Estimated Wealth Gain", gain, "#059669");

  ctx.fillStyle = "#0b192c";
  ctx.fillRect(40, 325, 820, 95);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(40, 325, 8, 95);
  ctx.fillStyle = "#f7e488";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("ESTIMATED FUTURE VALUE", 70, 362);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 32px sans-serif";
  ctx.fillText(tot, 70, 402);

  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, 448, 900, 72);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("Vijora Wealth (" + ARN_NUMBER + ")  |  📞 +91 96088 88804  |  ✉ " + CONTACT_EMAIL + "  |  🌐 vijorawealth.com", 40, 480);
  ctx.fillStyle = "#d4af37";
  ctx.font = "12px sans-serif";
  ctx.fillText("Note: Returns are illustrative based on assumed rate of return. Mutual Fund investments are subject to market risks.", 40, 502);

  handlePosterExport(canvas, "Vijora_Wealth_Investment_Plan.jpg", "Vijora Wealth (" + ARN_NUMBER + ") — Your Wealth Projection Plan", !!isShare);
}

// ==================== 9. START EVERYTHING ====================
document.addEventListener("DOMContentLoaded", async function() {
  bindSearchBox();
  renderOpportunities();
  updateCalculator();
  await initMutual
