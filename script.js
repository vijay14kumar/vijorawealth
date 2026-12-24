// ==========================================
// VIJORA WEALTH - MUTUAL FUND LIVE EXPLORER
// Multi-Proxy Fallback + Local JSON Cache
// ==========================================

let allSchemes = [];
let navChartInstance = null;

// 1. तेज़ सर्च के लिए लोकल 4.8 MB JSON लोड करें
async function loadSchemeList() {
  try {
    const res = await fetch('./nav_data.json');
    if (res.ok) {
      allSchemes = await res.json();
      console.log(`Loaded ${allSchemes.length} schemes from local JSON.`);
    }
  } catch (err) {
    console.warn('Local JSON load failed, falling back to live API list.');
    const fallback = await fetchWithFallback('https://mfapi.in');
    if (Array.isArray(fallback)) allSchemes = fallback;
  }
}

// 2. बिना CORS एरर के हिस्टोरिकल NAV डेटा लाने वाला स्मार्ट फ़ंक्शन
async function fetchWithFallback(targetUrl) {
  const endpoints = [
    targetUrl, // 1. सीधा MFapi.in
    `https://allorigins.win{encodeURIComponent(targetUrl)}`, // 2. बैकअप प्रॉक्सी 1
    `https://codetabs.com{encodeURIComponent(targetUrl)}` // 3. बैकअप प्रॉक्सी 2
  ];

  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000); // 6 सेकंड टाइमआउट

      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!response.ok) continue;
      const data = await response.json();

      if (data && (Array.isArray(data) || (data.data && data.data.length > 0))) {
        return data;
      }
    } catch (error) {
      console.warn('Proxy attempt failed, trying next route...');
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
      const name = item.schemeName.toLowerCase();
      return words.every(word => name.includes(word));
    })
    .slice(0, 25);
}

// 4. फंड की पूरी हिस्ट्री, रिटर्न और चार्ट लोड करें
async function loadFundDetails(schemeCode, schemeName = '') {
  const statusEl = document.getElementById('loadingStatus') || document.getElementById('status');
  if (statusEl) statusEl.innerText = 'Loading full historical NAV graph & returns...';

  try {
    const result = await fetchWithFallback(`https://mfapi.in{schemeCode}`);
    const navList = result.data; // नवीनतम से पुराना डेटा
    const meta = result.meta || {};

    const latestNav = parseFloat(navList[0].nav);
    const latestDate = navList[0].date;

    // रिटर्न कैलकुलेशन (1Y, 3Y, 5Y CAGR)
    const returns = calculateTrailingReturns(navList);

    if (statusEl) statusEl.innerText = '';
    renderFundUI({
      schemeCode,
      schemeName: meta.scheme_name || schemeName,
      fundHouse: meta.fund_house || 'N/A',
      category: meta.scheme_category || 'Mutual Fund',
      latestNav,
      latestDate,
      returns,
      navList
    });
  } catch (err) {
    if (statusEl) {
      statusEl.innerText = 'Server thoda busy hai, kripya 5 second baad dobara try karein.';
    }
  }
}

// 5. CAGR और एब्सोल्यूट रिटर्न कैलकुलेटर
function calculateTrailingReturns(navList) {
  const latest = parseFloat(navList[0].nav);
  const getPastNav = (daysAgo) => {
    const idx = Math.min(Math.round(daysAgo * (250 / 365)), navList.length - 1);
    return parseFloat(navList[idx]?.nav || latest);
  };

  const nav1Y = getPastNav(365);
  const nav3Y = getPastNav(365 * 3);
  const nav5Y = getPastNav(365 * 5);

  return {
    oneYear: (((latest - nav1Y) / nav1Y) * 100).toFixed(2) + '%',
    threeYear: ((Math.pow(latest / nav3Y, 1 / 3) - 1) * 100).toFixed(2) + '%',
    fiveYear: ((Math.pow(latest / nav5Y, 1 / 5) - 1) * 100).toFixed(2) + '%'
  };
}

// 6. UI और Chart.js अपडेट करें
function renderFundUI(fund) {
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.innerText = val;
  };

  setTxt('fundTitle', fund.schemeName);
  setTxt('fundHouse', fund.fundHouse);
  setTxt('fundCategory', fund.category);
  setTxt('latestNav', `₹${fund.latestNav.toFixed(2)}`);
  setTxt('navDate', `As on ${fund.latestDate}`);
  setTxt('ret1Y', fund.returns.oneYear);
  setTxt('ret3Y', fund.returns.threeYear);
  setTxt('ret5Y', fund.returns.fiveYear);

  const canvas = document.getElementById('navChart');
  if (canvas && typeof Chart !== 'undefined') {
    const recent = fund.navList.slice(0, 250).reverse();
    if (navChartInstance) navChartInstance.destroy();

    navChartInstance = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: recent.map(d => d.date),
        datasets: [{
          label: 'NAV (₹)',
          data: recent.map(d => parseFloat(d.nav)),
          borderColor: '#0d6efd',
          backgroundColor: 'rgba(13, 110, 253, 0.1)',
          fill: true,
          tension: 0.2,
          pointRadius: 0
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  }
}

// पेज लोड होने पर इनिशियलाइज़ करें
document.addEventListener('DOMContentLoaded', () => {
  loadSchemeList();

  const searchInput = document.getElementById('fundSearch') || document.getElementById('searchInput');
  const resultsBox = document.getElementById('searchResults');

  if (searchInput && resultsBox) {
    searchInput.addEventListener('input', (e) => {
      const matches = searchFunds(e.target.value);
      resultsBox.innerHTML = matches.map(m => `
        <div class="search-item" style="padding:10px; cursor:pointer; border-bottom:1px solid #eee;"
             onclick="loadFundDetails(${m.schemeCode}, '${m.schemeName.replace(/'/g, "\\'")}')">
          <strong>${m.schemeName}</strong>
        </div>
      `).join('');
    });
  }
});
