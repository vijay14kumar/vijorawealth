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
    var res = await fetchJsonWithFallback(MF_HOST, 15000);
    if (Array.isArray(res) && res.length > 5000) {
      mergeSchemeLists(res);
      if (statusEl) {
        statusEl.textContent = "✓ Live Search Ready! (" + allSchemes.length.toLocaleString() + " Schemes) Type the fund name.";
        statusEl.style.color = "#059669";
      }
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
  } catch (e) {}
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
  var endpoints = [targetUrl, PROXY_1 + encodeURIComponent(targetUrl), PROXY_2 + encodeURIComponent(targetUrl)];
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
  throw new Error("Failed");
}

async function fetchFromAmfiLive(code) {
  try {
    if (!amfiLiveMap) {
      var endpoints = [PROXY_1 + encodeURIComponent(AMFI_TXT_URL), PROXY_2 + encodeURIComponent(AMFI_TXT_URL)];
      var rawTxt = "";
      for (var i = 0; i < endpoints.length; i++) {
        try {
          var res = await fetch(endpoints[i]);
          if (res.ok) {
            var txt = await res.text();
            if (txt && txt.length > 100000 && txt.indexOf(";") !== -1) { rawTxt = txt; break; }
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
            var navIdx = parts.length >= 8 ? 6 : 4;
            var dateIdx = parts.length >= 8 ? 7 : 5;
            var navVal = parseFloat(parts[navIdx].trim());
            if (!isNaN(navVal) && navVal > 0) {
              amfiLiveMap[parts[0].trim()] = { name: parts[3].trim(), nav: navVal, date: parts[dateIdx].trim(), amc: currentAmc };
            }
          }
        } else if (line.indexOf("Open Ended") !== 0 && line.indexOf("Close Ended") !== 0 && line.indexOf("Interval Fund") !== 0 && line.indexOf("Scheme Code") === -1) {
          currentAmc = line;
        }
      }
    }
    return amfiLiveMap[code] || null;
  } catch (e) { return null; }
}

var searchTimeout = null;

function bindSearchBox() {
  var searchInput = getSearchInput();
  var dropdown = getDropdownEl();
  if (!searchInput || !dropdown || searchInput.dataset.vwBound) return;
  searchInput.dataset.vwBound = "1";

  searchInput.addEventListener("input", function() {
    clearTimeout(searchTimeout);
    var query = searchInput.value.trim();
    if (query.length < 2) { dropdown.style.display = "none"; return; }
    var words = query.toLowerCase().split(/\s+/);

    if (allSchemes.length > 0) {
      var matches = allSchemes.filter(function(s) {
        var lower = s.schemeName.toLowerCase();
        return words.every(function(w) { return lower.indexOf(w) !== -1; });
      }).slice(0, 60);
      renderSearchDropdown(matches, dropdown);
      return;
    }

    dropdown.innerHTML = '<div style="padding:10px 14px;">🔍 Searching "' + query + '"...</div>';
    dropdown.style.display = "block";
    searchTimeout = setTimeout(async function() {
      try {
        var apiMatches = await fetchJsonWithFallback(MF_HOST + SL + "search?q=" + encodeURIComponent(query), 10000);
        renderSearchDropdown((apiMatches || []).slice(0, 60), dropdown);
      } catch (err) {
        dropdown.innerHTML = '<div style="padding:10px 14px;">⚠ Please try again</div>';
      }
    }, 250);
  });
}

function renderSearchDropdown(list, dropdown) {
  if (!dropdown) return;
  if (!list || list.length === 0) {
    dropdown.innerHTML = '<div style="padding:10px 14px;color:#64748b;">No scheme found</div>';
  } else {
    dropdown.innerHTML = list.map(function(m) {
      return '<div style="padding:10px 14px;border-bottom:1px solid #f1f5f9;cursor:pointer;color:#0b192c;font-size:13px;" onclick="selectScheme(\'' + m.schemeCode + '\')">' + m.schemeName + '</div>';
    }).join("");
  }
  dropdown.style.display = "block";
}

document.addEventListener("click", function(e) {
  var dropdown = getDropdownEl();
  var inp = getSearchInput();
  if (dropdown && e.target !== inp && !dropdown.contains(e.target)) dropdown.style.display = "none";
});

function selectScheme(code) {
  var dropdown = getDropdownEl();
  var inp = getSearchInput();
  if (dropdown) dropdown.style.display = "none";
  if (inp) inp.value = "";
  loadSchemeDetails(code);
}

function selectQuickFund(code) { loadSchemeDetails(code); }

// ***********************PART 1 END***********************************************************************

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
    syncLatestAmfiNav(code);
    return;
  }

  var localItem = localNavMap[code];
  var matchedScheme = allSchemes.find(function(s) { return String(s.schemeCode) === code; });
  var initialName = (localItem && localItem.n) || (matchedScheme && matchedScheme.schemeName) || "Loading scheme data...";
  var localNavVal = localItem && localItem.v ? parseFloat(localItem.v) : NaN;
  var initialDate = (localItem && localItem.d) ? "As on " + localItem.d : "Fetching live AMFI NAV…";

  setSchemeTitleText(initialName);
  setSchemeMetaText("Mutual Fund · AMFI Verified · Code: " + code);
  setAnyText(["latest-nav", "latestNav", "nav-value", "navValue"], !isNaN(localNavVal) && localNavVal > 0 ? "₹" + localNavVal.toFixed(2) : "Loading…");
  setAnyText(["nav-date", "navDate", "as-of-date"], initialDate);

  ["top-1y-return", "return-max", "ret-1m", "ret-3m", "ret-6m", "ret-1y", "ret-3y", "ret-5y", "lump-1y", "lump-3y", "lump-5y", "week-52-range", "inception-date"].forEach(function(id) {
    setAnyText([id], "—");
  });

  var chartBox = findEl(["svg-chart-box", "chart-box", "navChart", "chartContainer"]);
  if (chartBox) chartBox.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748b;font-weight:600;">⏳ Fetching Live AMFI NAV & Growth Chart...</div>';

  // AMFI Live NAV ko parallel mein fetch karein
  var amfiPromise = fetchFromAmfiLive(code);

  try {
    var fullJson = await fetchJsonWithFallback(MF_HOST + SL + code, 18000);
    if (fullJson && Array.isArray(fullJson.data) && fullJson.data.length > 0) {
      schemeCache[code] = fullJson;
      applySchemeData(fullJson, code);
      var amfiEntry = await amfiPromise;
      if (amfiEntry) patchWithAmfiLive(amfiEntry, code);
      return;
    }
  } catch (e) {}

  var amfiOnly = await amfiPromise;
  if (amfiOnly) {
    setSchemeTitleText(amfiOnly.name || initialName);
    setSchemeMetaText("Mutual Fund · " + amfiOnly.amc + " · Code: " + code);
    setAnyText(["latest-nav", "latestNav", "nav-value", "navValue"], "₹" + amfiOnly.nav.toFixed(2));
    setAnyText(["nav-date", "navDate", "as-of-date"], "As on " + amfiOnly.date + " (AMFI Live)");
    if (chartBox) chartBox.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748b;font-weight:600;">✓ Live AMFI NAV Loaded</div>';
  }
}

async function syncLatestAmfiNav(code) {
  var amfiEntry = await fetchFromAmfiLive(code);
  if (amfiEntry) patchWithAmfiLive(amfiEntry, code);
}

function patchWithAmfiLive(amfiEntry, code) {
  if (!amfiEntry || !amfiEntry.nav) return;
  setAnyText(["latest-nav", "latestNav", "nav-value", "navValue"], "₹" + amfiEntry.nav.toFixed(2));
  setAnyText(["nav-date", "navDate", "as-of-date"], "As on " + amfiEntry.date);

  if (currentNavHistory && currentNavHistory.length > 0) {
    var lastHist = currentNavHistory[currentNavHistory.length - 1];
    if (lastHist.dateStr !== amfiEntry.date) {
      var parts = amfiEntry.date.split("-");
      var months = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };
      var m = months[parts[1]] || parts[1];
      var dObj = new Date(parts[2] + "-" + m + "-" + parts[0]);
      if (!isNaN(dObj.getTime())) {
        currentNavHistory.push({ dateStr: amfiEntry.date, dateObj: dObj, nav: amfiEntry.nav });
        calculateMetrics();
        var activeRangeBtn = document.querySelector(".range-btn[data-range].active");
        renderSvgGraph(activeRangeBtn ? activeRangeBtn.dataset.range : "1Y");
      }
    }
  }
}

function applySchemeData(json, code) {
  var meta = json.meta || {};
  var schemeCode = meta.scheme_code || code || "";
  var localItem = localNavMap[String(code)];
  setSchemeTitleText(meta.scheme_name || (localItem && localItem.n) || json.schemeName || "Mutual Fund Scheme");
  setSchemeMetaText((meta.scheme_category || "Mutual Fund") + " · " + (meta.fund_house || "AMFI Verified") + (schemeCode ? " · Code: " + schemeCode : ""));

  currentNavHistory = json.data.map(function(d) {
    var parts = d.date.split("-");
    return { dateStr: d.date, dateObj: new Date(parts[2] + "-" + parts[1] + "-" + parts[0]), nav: parseFloat(d.nav) };
  }).filter(function(d) { return !isNaN(d.nav); }).reverse();

  // अपनी nav_data.json फ़ाइल के ताज़ा AMFI NAV से पुराने mfapi डेटा को अपडेट करें
  if (localItem && localItem.v && localItem.d && currentNavHistory.length > 0) {
    var parts = localItem.d.split("-");
    var months = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };
    var m = months[parts[1]] || parts[1];
    var localDateObj = new Date(parts[2] + "-" + m + "-" + parts[0]);
    var lastHist = currentNavHistory[currentNavHistory.length - 1];
    var localNav = parseFloat(localItem.v);

    if (!isNaN(localDateObj.getTime()) && !isNaN(localNav) && localDateObj > lastHist.dateObj) {
      currentNavHistory.push({
        dateStr: localItem.d,
        dateObj: localDateObj,
        nav: localNav
      });
    }
  }

  document.querySelectorAll(".range-btn[data-range]").forEach(function(b) { b.classList.remove("active"); });
  var defaultBtn = document.querySelector('.range-btn[data-range="1Y"]');
  if (defaultBtn) defaultBtn.classList.add("active");

  calculateMetrics();
  renderSvgGraph("1Y");
}


function getNavDaysAgo(days) {
  var latest = currentNavHistory[currentNavHistory.length - 1];
  var targetTime = latest.dateObj.getTime() - days * 86400000;
  var closest = currentNavHistory[0];
  for (var i = 0; i < currentNavHistory.length; i++) {
    if (currentNavHistory[i].dateObj.getTime() <= targetTime) closest = currentNavHistory[i];
    else break;
  }
  return closest;
}

function formatPct(val) {
  if (val === null || isNaN(val)) return "—";
  return (val >= 0 ? "+" : "") + val.toFixed(2) + "%";
}

function calculateMetrics() {
  if (!currentNavHistory || currentNavHistory.length === 0) return;
  var latest = currentNavHistory[currentNavHistory.length - 1];
  var first = currentNavHistory[0];

  setAnyText(["latest-nav", "latestNav", "nav-value", "navValue"], "₹" + latest.nav.toFixed(2));
  setAnyText(["nav-date", "navDate", "as-of-date"], "As on " + latest.dateStr);
  setAnyText(["inception-date", "inceptionDate"], "Since " + first.dateStr);

  var oneYearAgoTime = latest.dateObj.getTime() - 365 * 86400000;
  var last1YData = currentNavHistory.filter(function(d) { return d.dateObj.getTime() >= oneYearAgoTime; });
  var navs1Y = (last1YData.length > 0 ? last1YData : currentNavHistory).map(function(d) { return d.nav; });
  setAnyText(["week-52-range", "week52Range", "range52w"], "₹" + Math.min.apply(null, navs1Y).toFixed(2) + " / ₹" + Math.max.apply(null, navs1Y).toFixed(2));

  function calcAbs(days) {
    var old = getNavDaysAgo(days);
    if (latest.dateObj.getTime() - old.dateObj.getTime() < days * 0.8 * 86400000) return null;
    return ((latest.nav - old.nav) / old.nav) * 100;
  }
  function calcCagr(years) {
    var old = getNavDaysAgo(years * 365.25);
    var actualYears = (latest.dateObj - old.dateObj) / (365.25 * 86400000);
    if (actualYears < years * 0.85) return null;
    return (Math.pow(latest.nav / old.nav, 1 / actualYears) - 1) * 100;
  }

  var r1m = calcAbs(30), r3m = calcAbs(90), r6m = calcAbs(180), r1y = calcAbs(365), r3y = calcCagr(3), r5y = calcCagr(5);
  var totalYears = (latest.dateObj - first.dateObj) / (365.25 * 86400000);
  var rMax = totalYears >= 1 ? (Math.pow(latest.nav / first.nav, 1 / totalYears) - 1) * 100 : ((latest.nav - first.nav) / first.nav) * 100;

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

document.querySelectorAll(".range-btn[data-range]").forEach(function(btn) {
  btn.addEventListener("click", function() {
    document.querySelectorAll(".range-btn[data-range]").forEach(function(b) { b.classList.remove("active"); });
    btn.classList.add("active");
    renderSvgGraph(btn.dataset.range);
  });
});

function renderSvgGraph(range) {
  var container = findEl(["svg-chart-box", "chart-box", "navChart", "chartContainer"]);
  var labelEl = findEl(["chart-range-label", "chartRangeLabel"]);
  if (!container || !currentNavHistory.length) return;

  var latest = currentNavHistory[currentNavHistory.length - 1];
  var daysMap = { "1M": 30, "3M": 90, "6M": 180, "1Y": 365, "3Y": 1095, "5Y": 1825, "MAX": 21900 };
  var days = daysMap[range] || 365;
  var cutoff = latest.dateObj.getTime() - days * 86400000;
  var data = range === "MAX" ? currentNavHistory.slice() : currentNavHistory.filter(function(d) { return d.dateObj.getTime() >= cutoff; });
  if (data.length < 2) data = currentNavHistory.slice();
  if (data.length > 150) {
    var step = Math.ceil(data.length / 150);
    data = data.filter(function(_, idx) { return idx % step === 0 || idx === data.length - 1; });
  }

  var startItem = data[0];
  var endItem = data[data.length - 1];
  var periodChange = startItem.nav ? ((endItem.nav - startItem.nav) / startItem.nav) * 100 : 0;
  var lineColor = periodChange >= 0 ? "#059669" : "#dc2626";
  if (labelEl) {
    labelEl.innerHTML = "NAV Growth (" + range + ") &nbsp;•&nbsp; <span style='color:" + lineColor + ";font-weight:800;'>" + (periodChange >= 0 ? "+" : "") + periodChange.toFixed(2) + "%</span>";
  }

  var W = 900, H = 220, padL = 62, padR = 20, padT = 18, padB = 30;
  var chartW = W - padL - padR, chartH = H - padT - padB;
  var navs = data.map(function(d) { return d.nav; });
  var minNav = Math.min.apply(null, navs), maxNav = Math.max.apply(null, navs);
  var span = (maxNav - minNav) || 1, denom = Math.max(data.length - 1, 1);

  var points = data.map(function(d, i) {
    return {
      x: padL + (i / denom) * chartW,
      y: padT + chartH - ((d.nav - minNav) / span) * chartH,
      nav: d.nav,
      dateStr: d.dateStr
    };
  });

  var linePath = points.map(function(p, i) { return (i === 0 ? "M" : "L") + p.x.toFixed(1) + "," + p.y.toFixed(1); }).join(" ");
  var lastP = points[points.length - 1], firstP = points[0];
  var areaPath = linePath + " L" + lastP.x.toFixed(1) + "," + (padT + chartH) + " L" + firstP.x.toFixed(1) + "," + (padT + chartH) + " Z";
  var midNav = (minNav + maxNav) / 2;
  var midIdx = Math.floor(data.length / 2);

  container.style.position = "relative";
  container.innerHTML =
    '<div id="vw-chart-tip" style="display:none;position:absolute;top:4px;left:50%;transform:translateX(-50%);background:#0b192c;color:#ffffff;padding:5px 12px;border-radius:8px;font-size:12px;font-weight:700;border:1px solid #d4af37;box-shadow:0 4px 12px rgba(0,0,0,0.2);pointer-events:none;white-space:nowrap;z-index:20;"></div>' +
    '<svg id="vw-nav-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="width:100%;height:100%;display:block;overflow:visible;cursor:crosshair;">' +
    '<defs><linearGradient id="vwAreaGrad" x1="0" y1="0" x2="0" y2="1">' +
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
    '<path d="' + areaPath + '" fill="url(#vwAreaGrad)"/>' +
    '<path d="' + linePath + '" fill="none" stroke="' + lineColor + '" stroke-width="2.6" stroke-linejoin="round"/>' +
    '<line id="vw-hover-line" x1="' + lastP.x.toFixed(1) + '" y1="' + padT + '" x2="' + lastP.x.toFixed(1) + '" y2="' + (padT + chartH) + '" stroke="#0b192c" stroke-width="1.5" stroke-dasharray="3" style="display:none;"/>' +
    '<circle id="vw-hover-dot" cx="' + lastP.x.toFixed(1) + '" cy="' + lastP.y.toFixed(1) + '" r="5.5" fill="#d4af37" stroke="#0b192c" stroke-width="2"/>' +
    '<rect id="vw-hit-area" x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent" style="cursor:crosshair;"/>' +
    '</svg>';

  var hitEl = document.getElementById("vw-hit-area");
  var tipEl = document.getElementById("vw-chart-tip");
  var dotEl = document.getElementById("vw-hover-dot");
  var vLineEl = document.getElementById("vw-hover-line");

  function updateHover(clientX) {
    var rect = container.getBoundingClientRect();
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

    var pctPos = (pt.x / W) * 100;
    tipEl.style.left = Math.max(18, Math.min(82, pctPos)) + "%";
    tipEl.innerHTML = pt.dateStr + " &nbsp;•&nbsp; <span style='color:#f7e488;'>NAV: ₹" + pt.nav.toFixed(2) + "</span>";
    tipEl.style.display = "block";
  }

  if (hitEl) {
    hitEl.addEventListener("mousemove", function(e) { updateHover(e.clientX); });
    hitEl.addEventListener("touchmove", function(e) {
      if (e.touches && e.touches[0]) updateHover(e.touches[0].clientX);
    }, { passive: true });
    hitEl.addEventListener("mouseleave", function() {
      vLineEl.style.display = "none";
      tipEl.style.display = "none";
      dotEl.setAttribute("cx", lastP.x.toFixed(1));
      dotEl.setAttribute("cy", lastP.y.toFixed(1));
    });
  }
}

var calcMode = "sip";
function setCalcMode(mode) {
  calcMode = mode;
  var sipBtn = findEl(["mode-sip", "sipModeBtn"]), lumpBtn = findEl(["mode-lumpsum", "lumpsumModeBtn"]);
  if (sipBtn) sipBtn.classList.toggle("active", mode === "sip");
  if (lumpBtn) lumpBtn.classList.toggle("active", mode === "lumpsum");
  var slider = findEl(["calc-amount", "calcAmount"]), label = findEl(["calc-amount-label", "calcAmountLabel"]);
  if (label && slider) {
    if (mode === "sip") { label.textContent = "Monthly SIP Amount"; slider.min = 500; slider.max = 200000; slider.step = 500; slider.value = 10000; }
    else { label.textContent = "One-Time Lumpsum Amount"; slider.min = 5000; slider.max = 5000000; slider.step = 5000; slider.value = 100000; }
  }
  updateCalculator();
}

function updateCalculator() {
  var amtEl = findEl(["calc-amount", "calcAmount"]), rateEl = findEl(["calc-rate", "calcRate"]), yearsEl = findEl(["calc-years", "calcYears"]);
  if (!amtEl || !rateEl || !yearsEl) return;
  var amount = parseFloat(amtEl.value) || 0, rate = parseFloat(rateEl.value) || 0, years = parseInt(yearsEl.value, 10) || 1;
  setAnyText(["calc-amount-display", "calcAmountDisplay"], "₹" + amount.toLocaleString("en-IN"));
  setAnyText(["calc-rate-display", "calcRateDisplay"], rate + "%");
  setAnyText(["calc-years-display", "calcYearsDisplay"], years + " Years");
  var invested = calcMode === "sip" ? amount * years * 12 : amount;
  var r = rate / 12 / 100, m = years * 12;
  var totalValue = calcMode === "sip" ? (r > 0 ? amount * ((Math.pow(1 + r, m) - 1) / r) * (1 + r) : invested) : amount * Math.pow(1 + rate / 100, years);
  setAnyText(["calc-invested", "calcInvested"], "₹" + Math.round(invested).toLocaleString("en-IN"));
  setAnyText(["calc-gain", "calcGain"], "₹" + Math.round(Math.max(0, totalValue - invested)).toLocaleString("en-IN"));
  setAnyText(["calc-total", "calcTotal"], "₹" + Math.round(totalValue).toLocaleString("en-IN"));
}

async function bootApp() {
  bindSearchBox();
  updateCalculator();
  await initMutualFunds();
  loadSchemeDetails("151812");
}

if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", bootApp); }
else { bootApp(); }

// ==================== JPG REPORT DOWNLOAD & WHATSAPP SHARE ====================
function getBrandLogo() {
  return new Promise(function(resolve) {
    var img = new Image();
    img.onload = function() { resolve(img); };
    img.onerror = function() { resolve(null); };
    img.src = "./logo.jpg";
  });
}

async function createAndExportMfJpg(isShare) {
  var nameEl = findEl(["scheme-name", "schemeName", "schemeTitle", "fund-name"]) || getHeadingByText("Fund");
  var metaEl = findEl(["scheme-meta", "schemeMeta", "schemeCategory", "fund-meta"]);
  var navEl = findEl(["latest-nav", "latestNav", "nav-value", "navValue"]);
  var dateEl = findEl(["nav-date", "navDate", "as-of-date"]);
  var r1yEl = findEl(["ret-1y", "ret1y"]);
  var r3yEl = findEl(["ret-3y", "ret3y"]);
  var r5yEl = findEl(["ret-5y", "ret5y"]);
  var rMaxEl = findEl(["return-max", "returnMax", "since-inception-return"]);

  var name = nameEl ? nameEl.textContent.trim() : "Mutual Fund Scheme";
  var meta = metaEl ? metaEl.textContent.trim() : "AMFI Verified";
  var nav = navEl ? navEl.textContent.trim() : "—";
  var navDate = dateEl ? dateEl.textContent.trim() : "";
  var r1y = r1yEl ? r1yEl.textContent.trim() : "—";
  var r3y = r3yEl ? r3yEl.textContent.trim() : "—";
  var r5y = r5yEl ? r5yEl.textContent.trim() : "—";
  var rMax = rMaxEl ? rMaxEl.textContent.trim() : "—";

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

  var logo = await getBrandLogo();
  if (logo) {
    ctx.drawImage(logo, 40, 18, 68, 68);
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px sans-serif";
  ctx.fillText("VIJORA WEALTH", 122, 52);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("YOUR WEALTH, OUR COMMITMENT  |  MUTUAL FUND FACT SHEET", 122, 80);

  ctx.fillStyle = "#0b192c";
  ctx.font = "bold 23px sans-serif";
  ctx.fillText(name.slice(0, 58), 40, 155);
  ctx.fillStyle = "#64748b";
  ctx.font = "15px sans-serif";
  ctx.fillText(meta.slice(0, 85), 40, 182);

  function drawMetricBox(x, y, w, h, title, val) {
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

  drawMetricBox(40, 215, 260, 100, "Latest NAV (" + navDate + ")", nav);
  drawMetricBox(320, 215, 260, 100, "1 Year Return", r1y);
  drawMetricBox(600, 215, 260, 100, "Since Inception", rMax);
  drawMetricBox(40, 335, 400, 95, "3 Years CAGR Return", r3y);
  drawMetricBox(460, 335, 400, 95, "5 Years CAGR Return", r5y);

  ctx.fillStyle = "#0b192c";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("Contact Vijora Wealth (" + ARN_NUMBER + ") for SIP, Lumpsum, NFO & NCD Advisory  |  vijorawealth.com", 40, 480);

  var fileName = name.replace(/[^a-z0-9]/gi, "_") + "_VijoraWealth.jpg";
  var dataUrl = canvas.toDataURL("image/jpeg", 0.95);

  if (!isShare) {
    var link = document.createElement("a");
    link.download = fileName;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  var shareMsg = "Vijora Wealth (" + ARN_NUMBER + ") - " + name + " | Latest NAV: " + nav;
  canvas.toBlob(async function(blob) {
    if (blob && navigator.canShare) {
      var file = new File([blob], fileName, { type: "image/jpeg" });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Vijora Wealth", text: shareMsg });
          return;
        } catch (err) {
          if (err.name === "AbortError") return;
        }
      }
    }
    var link = document.createElement("a");
    link.download = fileName;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.open(WA_HOST + SL + "?text=" + encodeURIComponent(shareMsg), "_blank");
  }, "image/jpeg", 0.95);
}

// Button Click Binding (ID aur Text dono se auto-detect)
document.addEventListener("click", function(e) {
  var btn = e.target.closest("button, a");
  if (!btn) return;
  var id = btn.id || "";
  var txt = btn.textContent || "";
  if (id === "download-jpg-btn" || id === "downloadJpgBtn" || txt.indexOf("Download Report (JPG)") !== -1) {
    e.preventDefault();
    createAndExportMfJpg(false);
  } else if (id === "whatsapp-share-btn" || id === "whatsappShareBtn" || txt.indexOf("Share Report (JPG)") !== -1) {
    e.preventDefault();
    createAndExportMfJpg(true);
  }
});

// ==================== LATEST NFO SECTION (STRICTLY FROM nfos.json) ====================
var displayedNFOList = [];

async function loadLatestNFOs() {
  var nfoGrid = findEl(["nfo-grid", "nfoGrid", "nfo-list", "nfoContainer"]);
  if (!nfoGrid) return;

  var rawList = [];
  try {
    var res = await fetch("./nfos.json?t=" + Date.now());
    if (res.ok) {
      var json = await res.json();
      rawList = Array.isArray(json) ? json : (json.nfos || json.data || []);
    }
  } catch (e) {
    rawList = [];
  }

  var today = new Date();
  today.setHours(0, 0, 0, 0);

  displayedNFOList = rawList.map(function(item) {
    var openStr = item.openDate || item.open_date || "—";
    var closeStr = item.closeDate || item.close_date || "—";
    var openD = new Date(openStr);
    var closeD = new Date(closeStr);
    openD.setHours(0, 0, 0, 0);
    closeD.setHours(23, 59, 59, 999);

    var liveStatus = item.status || "● Live NFO";
    if (!isNaN(openD.getTime()) && !isNaN(closeD.getTime())) {
      if (today < openD) liveStatus = "● Upcoming NFO";
      else if (today.toDateString() === closeD.toDateString()) liveStatus = "● Closing Today";
      else if (today >= openD && today <= closeD) liveStatus = "● Live NFO";
      else liveStatus = "CLOSED";
    }

    return {
      amc: item.amc || item.fund_house || "Mutual Fund",
      name: item.name || item.scheme_name || "New Fund Offer",
      category: item.category || item.scheme_category || "Mutual Fund NFO",
      openDate: openStr,
      closeDate: closeStr,
      allotmentDate: item.allotmentDate || item.allotment_date || "—",
      minInvest: item.minInvest || item.min_investment || "₹500",
      dynamicStatus: liveStatus
    };
  }).filter(function(n) { return n.dynamicStatus !== "CLOSED"; });

  if (displayedNFOList.length === 0) {
    nfoGrid.innerHTML = '<div style="padding:20px;text-align:center;color:#64748b;">No active NFOs available in nfos.json right now.</div>';
    return;
  }

  nfoGrid.innerHTML = displayedNFOList.map(function(nfo) {
    var msg = encodeURIComponent("Hello Vijora Wealth, I would like details on investing in the *" + nfo.name + "* NFO.");
    return (
      '<div class="opp-card"><div>' +
      '<div class="opp-top"><span class="opp-tag">' + nfo.category + '</span><span class="opp-status">' + nfo.dynamicStatus + '</span></div>' +
      '<h3 class="opp-title">' + nfo.name + '</h3>' +
      '<div class="opp-metrics">' +
      '<div class="metric-item"><span>NFO Period</span><strong>' + nfo.openDate + ' - ' + nfo.closeDate + '</strong></div>' +
      '<div class="metric-item"><span>Allotment Date</span><strong>' + nfo.allotmentDate + '</strong></div>' +
      '<div class="metric-item"><span>Min. Investment</span><strong>' + nfo.minInvest + '</strong></div>' +
      '<div class="metric-item"><span>Offer Price</span><strong>₹10 / Unit</strong></div>' +
      '<div class="metric-item" style="grid-column: span 2;"><span>Fund House</span><strong>' + nfo.amc + '</strong></div>' +
      '</div></div>' +
      '<a href="' + WA_HOST + SL + WHATSAPP_NUMBER + '?text=' + msg + '" target="_blank" class="opp-cta">📲 Apply / Details on WhatsApp</a></div>'
    );
  }).join("");
}

async function downloadAllNfoPoster(isShare) {
  var list = displayedNFOList;
  if (!list || list.length === 0) {
    alert("No active NFOs available to download.");
    return;
  }

  var c = document.createElement("canvas");
  c.width = 1080;
  c.height = 340 + list.length * 125;
  var ctx = c.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, 0, c.width, 175);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, 175, c.width, 6);

  var logo = await getBrandLogo();
  if (logo) ctx.drawImage(logo, 48, 32, 86, 86);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px sans-serif";
  ctx.fillText("VIJORA WEALTH", 152, 72);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("LATEST NEW FUND OFFERS (NFO)  |  " + ARN_NUMBER, 152, 106);

  list.forEach(function(nfo, i) {
    var y = 200 + i * 125;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(48, y, 984, 108);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(48, y, 984, 108);
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(48, y, 7, 108);

    ctx.fillStyle = "#0b192c";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(nfo.name, 72, y + 36);
    ctx.fillStyle = "#64748b";
    ctx.font = "15px sans-serif";
    ctx.fillText(nfo.amc + " | " + nfo.category, 72, y + 62);
    ctx.fillStyle = "#059669";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("Open: " + nfo.openDate + " | Close: " + nfo.closeDate + " | Min: " + nfo.minInvest, 72, y + 88);
  });

  var fy = c.height - 115;
  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, fy, c.width, 115);
  ctx.fillStyle = "#f7e488";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText("Invest Now with VIJORA WEALTH (" + ARN_NUMBER + ") | +91 96088 88804 | vijorawealth.com", 48, fy + 48);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "13px sans-serif";
  ctx.fillText("Mutual Fund investments are subject to market risks. Read all scheme related documents carefully.", 48, fy + 82);

  var fileName = "Vijora_Wealth_Latest_NFOs.jpg";
  var dataUrl = c.toDataURL("image/jpeg", 0.95);
  if (!isShare) {
    var a = document.createElement("a");
    a.download = fileName;
    a.href = dataUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  var msg = "VIJORA WEALTH (" + ARN_NUMBER + ") - Latest Active Mutual Fund NFOs";
  c.toBlob(async function(blob) {
    if (blob && navigator.canShare) {
      var f = new File([blob], fileName, { type: "image/jpeg" });
      if (navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f], title: "Vijora Wealth NFOs", text: msg }); return; } catch (e) {}
      }
    }
    var a = document.createElement("a");
    a.download = fileName;
    a.href = dataUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.open(WA_HOST + SL + "?text=" + encodeURIComponent(msg), "_blank");
  }, "image/jpeg", 0.95);
}

loadLatestNFOs();

// ==================== HIGH-YIELD NCD SECTION (STRICTLY FROM ncds.json) ====================
var displayedNCDList = [];

async function loadHighYieldNCDs() {
  var ncdGrid = findEl(["ncd-grid", "ncdGrid", "ncd-list", "ncdContainer"]);
  if (!ncdGrid) return;

  var rawList = [];
  try {
    var res = await fetch("./ncds.json?t=" + Date.now());
    if (res.ok) {
      var json = await res.json();
      rawList = Array.isArray(json) ? json : (json.ncds || json.data || []);
    }
  } catch (e) {
    rawList = [];
  }

  displayedNCDList = rawList.map(function(item) {
    var st = item.status || "● Active";
    if (st.indexOf("●") !== 0) st = "● " + st;
    return {
      issuer: item.issuer || item.company || item.name || "Corporate Issuer",
      name: item.name || item.issuer || item.company || "Secured NCD Issue",
      rating: item.rating || "Rated NCD",
      coupon: item.coupon || item.coupon_rate || item.yield || "—",
      maturityDate: item.maturityDate || item.maturity_date || "—",
      security: item.security || item.type || "Secured",
      payout: item.payout || "Monthly / Annual",
      faceValue: item.faceValue || item.face_value || "₹1,000",
      minInvest: item.minInvest || item.min_investment || "₹10,000",
      status: st
    };
  });

  if (displayedNCDList.length === 0) {
    ncdGrid.innerHTML = '<div style="padding:20px;text-align:center;color:#64748b;">No active NCD issues available in ncds.json right now.</div>';
    return;
  }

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

async function downloadAllNcdPoster(isShare) {
  var list = displayedNCDList;
  if (!list || list.length === 0) {
    alert("No active NCDs available to download.");
    return;
  }

  var c = document.createElement("canvas");
  c.width = 1080;
  c.height = 340 + list.length * 125;
  var ctx = c.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, 0, c.width, 175);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, 175, c.width, 6);

  var logo = await getBrandLogo();
  if (logo) ctx.drawImage(logo, 48, 32, 86, 86);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px sans-serif";
  ctx.fillText("VIJORA WEALTH", 152, 72);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("HIGH-YIELD CORPORATE NCDs  |  " + ARN_NUMBER, 152, 106);

  list.forEach(function(ncd, i) {
    var y = 200 + i * 125;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(48, y, 984, 108);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(48, y, 984, 108);
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(48, y, 7, 108);

    ctx.fillStyle = "#0b192c";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(ncd.name, 72, y + 36);
    ctx.fillStyle = "#64748b";
    ctx.font = "15px sans-serif";
    ctx.fillText("Rating: " + ncd.rating + " | " + ncd.security + " | Payout: " + ncd.payout, 72, y + 62);
    ctx.fillStyle = "#059669";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("Coupon: " + ncd.coupon + " | Maturity: " + ncd.maturityDate + " | Min: " + ncd.minInvest, 72, y + 88);
  });

  var fy = c.height - 115;
  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, fy, c.width, 115);
  ctx.fillStyle = "#f7e488";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText("Apply for NCDs with VIJORA WEALTH (" + ARN_NUMBER + ") | +91 96088 88804 | vijorawealth.com", 48, fy + 48);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "13px sans-serif";
  ctx.fillText("Corporate NCD investments are subject to credit and market risks. Read offer documents carefully.", 48, fy + 82);

  var fileName = "Vijora_Wealth_High_Yield_NCDs.jpg";
  var dataUrl = c.toDataURL("image/jpeg", 0.95);
  if (!isShare) {
    var a = document.createElement("a");
    a.download = fileName;
    a.href = dataUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  var msg = "VIJORA WEALTH (" + ARN_NUMBER + ") - High-Yield Secured Corporate NCDs";
  c.toBlob(async function(blob) {
    if (blob && navigator.canShare) {
      var f = new File([blob], fileName, { type: "image/jpeg" });
      if (navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f], title: "Vijora Wealth NCDs", text: msg }); return; } catch (e) {}
      }
    }
    var a = document.createElement("a");
    a.download = fileName;
    a.href = dataUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.open(WA_HOST + SL + "?text=" + encodeURIComponent(msg), "_blank");
  }, "image/jpeg", 0.95);
}

loadHighYieldNCDs();

// ==================== CALCULATOR JPG POSTER DOWNLOAD & SHARE ====================
async function exportCalcPoster(isShare) {
  var amtEl = findEl(["calc-amount-display", "calcAmountDisplay"]);
  var rateEl = findEl(["calc-rate-display", "calcRateDisplay"]);
  var yrsEl = findEl(["calc-years-display", "calcYearsDisplay"]);
  var invEl = findEl(["calc-invested", "calcInvested"]);
  var gainEl = findEl(["calc-gain", "calcGain"]);
  var totEl = findEl(["calc-total", "calcTotal"]);

  var amt = amtEl ? amtEl.textContent.trim() : "₹10,000";
  var rate = rateEl ? rateEl.textContent.trim() : "12%";
  var yrs = yrsEl ? yrsEl.textContent.trim() : "15 Years";
  var inv = invEl ? invEl.textContent.trim() : "₹18,00,000";
  var gain = gainEl ? gainEl.textContent.trim() : "₹32,45,760";
  var tot = totEl ? totEl.textContent.trim() : "₹50,45,760";
  var planTitle = (typeof calcMode !== "undefined" && calcMode === "lumpsum")
    ? "One-Time Lumpsum Plan"
    : "Monthly SIP Plan";

  var c = document.createElement("canvas");
  c.width = 900;
  c.height = 520;
  var ctx = c.getContext("2d");

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, 900, 520);
  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, 0, 900, 108);
  ctx.fillStyle = "#d4af37";
  ctx.fillRect(0, 108, 900, 5);

  var logo = await getBrandLogo();
  if (logo) ctx.drawImage(logo, 36, 16, 74, 74);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText("VIJORA WEALTH", 124, 52);
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 13px sans-serif";
  ctx.fillText("YOUR WEALTH, OUR COMMITMENT  |  WEALTH PROJECTION PLAN", 124, 80);

  ctx.fillStyle = "#0b192c";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(planTitle + " (" + amt + " for " + yrs + " @ " + rate + " p.a.)", 40, 158);

  function drawPlanBox(x, y, w, h, label, value, valColor) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#64748b";
    ctx.font = "15px sans-serif";
    ctx.fillText(label, x + 20, y + 36);
    ctx.fillStyle = valColor;
    ctx.font = "bold 26px sans-serif";
    ctx.fillText(value, x + 20, y + 78);
  }

  drawPlanBox(40, 195, 400, 110, "Total Invested Amount", inv, "#0b192c");
  drawPlanBox(460, 195, 400, 110, "Estimated Wealth Gain", gain, "#059669");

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
  ctx.fillText("Vijora Wealth (" + ARN_NUMBER + ")  |  +91 96088 88804  |  " + CONTACT_EMAIL + "  |  vijorawealth.com", 40, 480);
  ctx.fillStyle = "#d4af37";
  ctx.font = "12px sans-serif";
  ctx.fillText("Note: Returns are illustrative based on assumed rate of return. Mutual Fund investments are subject to market risks.", 40, 502);

  var fileName = "Vijora_Wealth_Investment_Plan.jpg";
  var dataUrl = c.toDataURL("image/jpeg", 0.95);

  if (!isShare) {
    var a = document.createElement("a");
    a.download = fileName;
    a.href = dataUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  var msg = "Vijora Wealth (" + ARN_NUMBER + ") — " + planTitle + " (" + amt + " for " + yrs + " @ " + rate + "): Estimated Future Value " + tot;
  c.toBlob(async function(blob) {
    if (blob && navigator.canShare) {
      var f = new File([blob], fileName, { type: "image/jpeg" });
      if (navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f], title: "Vijora Wealth Plan", text: msg }); return; } catch (e) {}
      }
    }
    var a = document.createElement("a");
    a.download = fileName;
    a.href = dataUrl;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.open(WA_HOST + SL + "?text=" + encodeURIComponent(msg), "_blank");
  }, "image/jpeg", 0.95);
}

// PART 2 END
