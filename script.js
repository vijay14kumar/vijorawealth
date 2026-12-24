// ==========================================
// VIJORA WEALTH - FINAL WORKING SCRIPT.JS
// ==========================================

let allSchemes = [];
let navChartInstance = null;
let currentFundData = null;

// सुरक्षित URL बिल्डर (ताकि कोई भी लिंक न कटे)
function buildUrl(type, param = '') {
  const mfBase = ['https://', 'api.mfapi.in', '/mf'].join('');
  if (type === 'list') return mfBase;
  if (type === 'scheme') return mfBase + '/' + param;
  if (type === 'proxy1') {
    return ['https://', 'api.allorigins.win', '/raw?url='].join('') + encodeURIComponent(param);
  }
  if (type === 'proxy2') {
    return ['https://', 'codetabs.com', '/v1/proxy?quest='].join('') + encodeURIComponent(param);
  }
  return param;
}

// 1. लोकल 4.8 MB JSON लोड करें
async function loadSchemeList() {
  try {
    const res = await fetch('./nav_data.json');
    if (res.ok) {
      allSchemes = await res.json();
      return;
    }
  } catch (err) {
    console.warn('Local JSON fallback triggered');
  }
  try {
    const fallback = await fetchWithFallback(buildUrl('list'));
    if (Array.isArray(fallback)) allSchemes = fallback;
  } catch (e) {
    console.error('Could not load scheme list');
  }
}

// 2. बिना CORS एरर के डेटा लाने वाला स्मार्ट फ़ंक्शन
async function fetchWithFallback(targetUrl) {
  const endpoints = [
    buildUrl('proxy1', targetUrl),
    buildUrl('proxy2', targetUrl),
    targetUrl
  ];

  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!response.ok) continue;
      const data = await response.json();

      if (data && (Array.isArray(data) || (data.data && data.data.length > 0))) {
        return data;
      }
    } catch (error) {
      console.warn('Trying next proxy route...');
    }
  }
  throw new Error('All servers busy');
}

// 3. मल्टी-वर्ड सर्च फ़िल्टर
function searchFunds(query) {
  if (!query || query.trim().length < 2) return [];
  const words = query.toLowerCase().trim().split(/\s+/);
  return allSchemes
    .filter(item => {
      const name = (item.schemeName || '').toLowerCase();
      return words.every(word => name.includes(word));
    })
    .slice(0, 25);
}

// 4. फंड की पूरी हिस्ट्री, 52W High/Low, Lumpsum और चार्ट लोड करें
async function loadFundDetails(schemeCode, schemeName = '') {
  const statusEl = document.getElementById('loadingStatus') || document.getElementById('status');
  if (statusEl) statusEl.innerText = 'Loading full historical NAV graph & returns...';

  try {
    const result = await fetchWithFallback(buildUrl('scheme', schemeCode));
    const navList = result.data;
    const meta = result.meta || {};
    currentFundData = navList;

    const latestNav = parseFloat(navList[0].nav);
    const latestDate = navList[0].date;
    const inceptionNav = parseFloat(navList[navList.length - 1].nav);
    const inceptionDate = navList[navList.length - 1].date;

    const oneYearSlice = navList.slice(0, 250).map(d => parseFloat(d.nav));
    const high52W = Math.max(...oneYearSlice);
    const low52W = Math.min(...oneYearSlice);

    const stats = calculateAllMetrics(navList, latestNav, inceptionNav);

    if (statusEl) statusEl.innerText = '';

    updateAllUI({
      schemeName: meta.scheme_name || schemeName,
      fundHouse: meta.fund_house || 'Mutual Fund',
      category: meta.scheme_category || 'Equity / Debt',
      latestNav,
      latestDate,
      inceptionDate,
      high52W,
      low52W,
      stats,
      navList
    });
  } catch (err) {
    if (statusEl) {
      statusEl.innerText = 'Full history server busy hai. Kripya 5 second baad retry karein.';
    }
  }
}

// 5. Trailing Returns & ₹1,00,000 Lumpsum कैलकुलेशन
function calculateAllMetrics(navList, latest, inceptionNav) {
  const getNavAtDays = (days) => {
    const idx = Math.min(Math.round(days * (250 / 365)), navList.length - 1);
    return parseFloat(navList[idx]?.nav || latest);
  };

  const nav1M = getNavAtDays(30);
  const nav3M = getNavAtDays(90);
  const nav6M = getNavAtDays(180);
  const nav1Y = getNavAtDays(365);
  const nav3Y = getNavAtDays(365 * 3);
  const nav5Y = getNavAtDays(365 * 5);

  const absRet = (oldNav) => (((latest - oldNav) / oldNav) * 100).toFixed(2) + '%';
  const cagrRet = (oldNav, yrs) => ((Math.pow(latest / oldNav, 1 / yrs) - 1) * 100).toFixed(2) + '%';
  const lumpVal = (oldNav) => '₹' + Math.round((100000 / oldNav) * latest).toLocaleString('en-IN');

  return {
    ret1M: absRet(nav1M),
    ret3M: absRet(nav3M),
    ret6M: absRet(nav6M),
    ret1Y: absRet(nav1Y),
    ret3Y: cagrRet(nav3Y, 3),
    ret5Y: cagrRet(nav5Y, 5),
    retMax: absRet(inceptionNav),
    lump1Y: lumpVal(nav1Y),
    lump3Y: lumpVal(nav3Y),
    lump5Y: lumpVal(nav5Y)
  };
}

// 6. वेबपेज के सभी एलिमेंट्स को अपडेट करें
function updateAllUI(d) {
  const setByIds = (ids, val) => {
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerText = val;
    });
  };

  setByIds(['schemeName', 'fundTitle', 'selectedSchemeName'], d.schemeName);
  setByIds(['schemeMeta', 'fundCategory'], d.category + ' · ' + d.fundHouse);
  setByIds(['latestNav', 'navValue'], '₹' + d.latestNav.toFixed(2));
  setByIds(['navDate', 'latestDate'], 'As on ' + d.latestDate);
  setByIds(['ret1Y', 'return1Y', 'hero1Y'], d.stats.ret1Y);
  setByIds(['retMax', 'sinceInception'], d.stats.retMax);
  setByIds(['inceptionDate'], 'Since ' + d.inceptionDate);
  setByIds(['low52W', 'week52Low'], '₹' + d.low52W.toFixed(2));
  setByIds(['high52W', 'week52High'], '₹' + d.high52W.toFixed(2));

  setByIds(['tr1M', 'ret1M'], d.stats.ret1M);
  setByIds(['tr3M', 'ret3M'], d.stats.ret3M);
  setByIds(['tr6M', 'ret6M'], d.stats.ret6M);
  setByIds(['tr1Y'], d.stats.ret1Y);
  setByIds(['tr3Y', 'ret3Y'], d.stats.ret3Y);
  setByIds(['tr5Y', 'ret5Y'], d.stats.ret5Y);

  setByIds(['lump1Y', 'val1Y'], d.stats.lump1Y);
  setByIds(['lump3Y', 'val3Y'], d.stats.lump3Y);
  setByIds(['lump5Y', 'val5Y'], d.stats.lump5Y);

  renderChart(d.navList, 250);
}

// 7. चार्ट रेंडरिंग फ़ंक्शन
function renderChart(navList, daysCount) {
  const canvas = document.getElementById('navChart');
  if (!canvas || typeof Chart === 'undefined') return;

  const sliced = daysCount === 'MAX' ? [...navList].reverse() : navList.slice(0, daysCount).reverse();
  if (navChartInstance) navChartInstance.destroy();

  navChartInstance = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels: sliced.map(item => item.date),
      datasets: [{
        label: 'NAV (₹)',
        data: sliced.map(item => parseFloat(item.nav)),
        borderColor: '#0d6efd',
        backgroundColor: 'rgba(13, 110, 253, 0.1)',
        fill: true,
        tension: 0.2,
        pointRadius: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } }
    }
  });
}

// 8. पेज लोड होने पर इनिशियलाइज़ करें
document.addEventListener('DOMContentLoaded', async () => {
  await loadSchemeList();
  loadFundDetails(130502, 'HDFC Small Cap Fund - Regular Plan - Growth Option');

  const searchInput = document.getElementById('fundSearch') || document.getElementById('searchInput') || document.querySelector('input[type="text"]');
  const resultsBox = document.getElementById('searchResults');

  if (searchInput && resultsBox) {
    searchInput.addEventListener('input', (e) => {
      const matches = searchFunds(e.target.value);
      resultsBox.style.display = matches.length ? 'block' : 'none';
      resultsBox.innerHTML = matches.map(m => {
        const safeName = m.schemeName.replace(/'/g, "\\'");
        return `<div class="search-item" style="padding:10px; cursor:pointer; border-bottom:1px solid #eee; background:#fff;"
             onclick="loadFundDetails(${m.schemeCode}, '${safeName}'); document.getElementById('searchResults').style.display='none';">
          <strong>${m.schemeName}</strong>
        </div>`;
      }).join('');
    });
  }
});
