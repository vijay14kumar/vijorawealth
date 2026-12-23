const API_BASE = "https://mfapi.in";

let localSchemes = [];
let currentHistory = [];
let navChartInstance = null;
let searchTimer = null;

// 1. शुरुआत: डिफ़ॉल्ट फंड लोड करें और बैकग्राउंड में nav_data.json भी लाएं
function initNavExplorer() {
  document.getElementById("data-status").innerText = "Live AMFI Search Ready • Type any fund name below";
  loadFundDetails("122639"); // Parag Parikh Flexi Cap Fund

  setTimeout(loadLocalDatabase, 1000);
}

async function loadLocalDatabase() {
  if (localSchemes.length > 0) return;
  try {
    const res = await fetch("nav_data.json");
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        localSchemes = data;
        document.getElementById("data-status").innerText = `Live Database Ready • ${localSchemes.length.toLocaleString("en-IN")} Schemes`;
        updateAumFromLocal("122639");
      }
    }
  } catch (e) {}
}

function updateAumFromLocal(code) {
  const match = localSchemes.find(s => String(s.c) === String(code));
  if (match && match.a) {
    document.getElementById("fundAum").innerText = match.a;
  }
}

// 2. फेल-प्रूफ फंड सर्च (API + लोकल JSON बैकअप)
const searchInput = document.getElementById("fundSearchInput");
const searchDropdown = document.getElementById("searchResults");

searchInput.addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  const rawQuery = e.target.value.trim();

  if (rawQuery.length < 2) {
    searchDropdown.innerHTML = "";
    return;
  }

  searchDropdown.innerHTML = `<div class="search-item"><span>Searching "${rawQuery}"...</span></div>`;

  searchTimer = setTimeout(async () => {
    const keywords = rawQuery.toLowerCase().split(/\s+/);
    let matches = [];

    // पहले लोकल nav_data.json में ढूंढें
    if (localSchemes.length > 0) {
      matches = localSchemes
        .filter(s => {
          const name = (s.n || "").toLowerCase();
          const code = String(s.c || "");
          return keywords.every(kw => name.includes(kw) || code.includes(kw));
        })
        .slice(0, 15)
        .map(s => ({
          code: String(s.c),
          name: s.n,
          aum: s.a || "As per Factsheet",
          nav: s.v || ""
        }));
    }

    // अगर लोकल में नहीं मिला, तो लाइव MFAPI से लाएं
    if (matches.length === 0) {
      try {
        const res = await fetch(`${API_BASE}/search?q=${encodeURIComponent(rawQuery)}`);
        if (!res.ok) throw new Error("API status " + res.status);
        const apiList = await res.json();

        matches = apiList.slice(0, 15).map(s => {
          const foundLocal = localSchemes.find(x => String(x.c) === String(s.schemeCode));
          return {
            code: String(s.schemeCode),
            name: s.schemeName,
            aum: foundLocal ? foundLocal.a : "Live AMFI Feed"
          };
        });
      } catch (err) {
        // अगर API फ़ेल हो, तो तुरंत लोकल JSON लोड करके दोबारा कोशिश करें
        await loadLocalDatabase();
        if (localSchemes.length > 0) {
          matches = localSchemes
            .filter(s => keywords.every(kw => (s.n || "").toLowerCase().includes(kw)))
            .slice(0, 15)
            .map(s => ({ code: String(s.c), name: s.n, aum: s.a || "As per Factsheet" }));
        }

        if (matches.length === 0) {
          searchDropdown.innerHTML = `<div class="search-item"><span>No funds found or API busy. Try typing AMC name (e.g. SBI, HDFC).</span></div>`;
          return;
        }
      }
    }

    if (matches.length === 0) {
      searchDropdown.innerHTML = `<div class="search-item"><span>No matching funds found for "${rawQuery}"</span></div>`;
      return;
    }

    searchDropdown.innerHTML = matches.map(m => `
      <div class="search-item" onclick="selectScheme('${m.code}')">
        <span>${m.name}</span>
        <small>${m.aum}</small>
      </div>
    `).join("");
  }, 200);
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrapper")) {
    searchDropdown.innerHTML = "";
  }
});

window.selectScheme = (code) => {
  searchDropdown.innerHTML = "";
  loadFundDetails(code);
};

// 3. फंड का पूरा NAV डेटा और 1Y/3Y/5Y रिटर्न लोड करना
function calculateCAGR(latest, past, years) {
  if (!past || past <= 0) return "N/A";
  const cagr = (Math.pow(latest / past, 1 / years) - 1) * 100;
  return (cagr >= 0 ? "+" : "") + cagr.toFixed(2) + "%";
}

async function loadFundDetails(code) {
  const dashboard = document.getElementById("fundDashboard");
  dashboard.classList.remove("hidden");

  const localMatch = localSchemes.find(s => String(s.c) === String(code));
  document.getElementById("fundAum").innerText = localMatch ? localMatch.a : "As per Factsheet";
  document.getElementById("fundName").innerText = localMatch ? localMatch.n : "Loading fund details...";

  try {
    const res = await fetch(`${API_BASE}/${code}`);
    const json = await res.json();

    if (!json.data || json.data.length === 0) return;

    currentHistory = json.data;
    const latest = parseFloat(currentHistory[0].nav);
    const meta = json.meta;

    document.getElementById("fundCategory").innerText = meta.scheme_category || "Mutual Fund";
    document.getElementById("fundName").innerText = meta.scheme_name;
    document.getElementById("fundCode").innerText = code;
    document.getElementById("fundHouse").innerText = meta.fund_house;
    document.getElementById("navDate").innerText = currentHistory[0].date;
    document.getElementById("latestNav").innerText = latest.toFixed(2);
    document.getElementById("fundExpense").innerText = meta.scheme_name?.toLowerCase().includes("direct")
      ? "Direct Plan (Low TER)"
      : "Regular Plan";

    document.getElementById("ret1y").innerText = calculateCAGR(latest, parseFloat(currentHistory[250]?.nav), 1);
    document.getElementById("ret3y").innerText = calculateCAGR(latest, parseFloat(currentHistory[750]?.nav), 3);
    document.getElementById("ret5y").innerText = calculateCAGR(latest, parseFloat(currentHistory[1250]?.nav), 5);

    renderNavChart(1825);
  } catch (err) {
    if (localMatch) {
      document.getElementById("fundCode").innerText = code;
      document.getElementById("navDate").innerText = localMatch.d || "--";
      document.getElementById("latestNav").innerText = localMatch.v || "0.00";
    } else {
      document.getElementById("fundName").innerText = "Error loading fund details";
    }
  }
}

// 4. हिस्टोरिकल NAV चार्ट (1Y, 3Y, 5Y, MAX)
function renderNavChart(days) {
  if (!currentHistory.length) return;
  if (typeof Chart === "undefined") {
    setTimeout(() => renderNavChart(days), 300);
    return;
  }

  const approxEntries = days === 0 ? currentHistory.length : Math.min(currentHistory.length, Math.round(days * 0.68));
  const sliced = currentHistory.slice(0, approxEntries).reverse();

  const ctx = document.getElementById("navChart").getContext("2d");
  if (navChartInstance) navChartInstance.destroy();

  navChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: sliced.map(d => d.date),
      datasets: [{
        label: "NAV (₹)",
        data: sliced.map(d => parseFloat(d.nav)),
        borderColor: "#eab308",
        backgroundColor: "rgba(234, 179, 8, 0.12)",
        fill: true,
        borderWidth: 2,
        pointRadius: 0,
        tension: 0.25
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#94a3b8", maxTicksLimit: 6 }, grid: { display: false } },
        y: { ticks: { color: "#94a3b8" }, grid: { color: "#1e293b" } }
      }
    }
  });
}

document.querySelectorAll(".range-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".range-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderNavChart(parseInt(btn.dataset.days));
  });
});

// 5. SIP और Lumpsum कैलकुलेटर
let calcMode = "sip";
function calculateWealth() {
  const amt = parseFloat(document.getElementById("calcAmount").value) || 0;
  const rate = (parseFloat(document.getElementById("calcRate").value) || 0) / 100;
  const yrs = parseFloat(document.getElementById("calcYears").value) || 0;

  let invested = 0, total = 0;
  if (calcMode === "sip") {
    const months = yrs * 12;
    const mRate = rate / 12;
    invested = amt * months;
    total = mRate > 0 ? amt * ((Math.pow(1 + mRate, months) - 1) / mRate) * (1 + mRate) : invested;
  } else {
    invested = amt;
    total = amt * Math.pow(1 + rate, yrs);
  }

  const fmt = (val) => "₹" + Math.round(val).toLocaleString("en-IN");
  document.getElementById("resInvested").innerText = fmt(invested);
  document.getElementById("resGains").innerText = fmt(total - invested);
  document.getElementById("resTotal").innerText = fmt(total);
}

document.getElementById("tabSip").addEventListener("click", (e) => {
  calcMode = "sip";
  e.target.classList.add("active");
  document.getElementById("tabLumpsum").classList.remove("active");
  document.getElementById("amountLabel").innerText = "Monthly Investment (₹)";
  calculateWealth();
});

document.getElementById("tabLumpsum").addEventListener("click", (e) => {
  calcMode = "lumpsum";
  e.target.classList.add("active");
  document.getElementById("tabSip").classList.remove("active");
  document.getElementById("amountLabel").innerText = "One-Time Lumpsum Amount (₹)";
  calculateWealth();
});

["calcAmount", "calcRate", "calcYears"].forEach(id => {
  document.getElementById(id).addEventListener("input", calculateWealth);
});

initNavExplorer();
calculateWealth();
