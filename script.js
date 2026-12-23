let allFunds = [];
let currentHistory = [];
let navChartInstance = null;
let selectedFundInfo = {};

// Apna WhatsApp number yahan dalen (country code 91 ke saath, bina + ke)
const WHATSAPP_NUMBER = "919999999999";

// 1. Local nav_data.json load karein (Auto-updated AMFI NAV + Real AUM)
async function initApp() {
  const statusEl = document.getElementById("data-status");
  try {
    const cacheBuster = new Date().toISOString().slice(0, 10);
    const res = await fetch(`/nav_data.json?v=${cacheBuster}`);
    if (!res.ok) throw new Error("nav_data.json not found");
    allFunds = await res.json();
    statusEl.textContent = `Ready • ${allFunds.length.toLocaleString()} Mutual Fund Schemes Loaded`;
  } catch (err) {
    console.warn("Falling back to live MFapi search:", err);
    statusEl.textContent = "Live MFAPI Mode Active";
  }
}

// 2. Multi-word Instant Search
const searchInput = document.getElementById("fundSearchInput");
const searchDropdown = document.getElementById("searchResults");

searchInput.addEventListener("input", () => {
  const query = searchInput.value.trim().toLowerCase();
  if (query.length < 2) {
    searchDropdown.style.display = "none";
    return;
  }

  const words = query.split(/\s+/);
  const matches = allFunds
    .filter(f => words.every(w => f.n.toLowerCase().includes(w)))
    .slice(0, 18);

  if (matches.length === 0) {
    searchDropdown.innerHTML = `<div class="search-item"><span class="s-meta">No matching fund found. Try another keyword.</span></div>`;
  } else {
    searchDropdown.innerHTML = matches.map(f => `
      <div class="search-item" onclick="loadFundDetails('${f.c}')">
        <div>
          <div class="s-name">${f.n}</div>
          <div class="s-meta">Code: ${f.c} • AUM: ${f.a || 'As per Factsheet'}</div>
        </div>
        <div style="text-align:right">
          <strong style="color:#0f2942">₹${f.v}</strong>
          <div class="s-meta">${f.d}</div>
        </div>
      </div>
    `).join("");
  }
  searchDropdown.style.display = "block";
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrapper")) {
    searchDropdown.style.display = "none";
  }
});

// 3. Fund Select karne par Local AUM + Live Graph Load karein
async function loadFundDetails(schemeCode) {
  searchDropdown.style.display = "none";
  const dashboard = document.getElementById("fundDashboard");
  dashboard.classList.remove("hidden");

  const localFund = allFunds.find(f => String(f.c) === String(schemeCode)) || {};
  
  document.getElementById("fundName").textContent = localFund.n || "Loading...";
  document.getElementById("fundCode").textContent = schemeCode;
  document.getElementById("latestNav").textContent = localFund.v || "--";
  document.getElementById("navDate").textContent = localFund.d || "--";
  document.getElementById("fundAum").textContent = localFund.a || "As per Factsheet";
  document.getElementById("fundExpense").textContent = localFund.e ? `${localFund.e}%` : "As per SID";

  // Exit load smart detection
  const nameLower = (localFund.n || "").toLowerCase();
  let exitLoadText = "1% if redeemed within 365 days";
  if (nameLower.includes("liquid") || nameLower.includes("overnight")) {
    exitLoadText = "Nil / Graded up to 7 days";
  } else if (nameLower.includes("elss") || nameLower.includes("tax saver")) {
    exitLoadText = "Nil (3 Years Statutory Lock-in)";
  } else if (nameLower.includes("index") || nameLower.includes("nifty")) {
    exitLoadText = "Nil / 0.25% within 7-15 days";
  }
  document.getElementById("fundExitLoad").textContent = exitLoadText;

  // Fetch Historical Data for Chart & Returns from MFapi.in
  try {
    const res = await fetch(`https://mfapi.in{schemeCode}`);
    const json = await res.json();
    if (json && json.data && json.data.length > 0) {
      const meta = json.meta || {};
      document.getElementById("fundHouse").textContent = meta.fund_house || "AMFI Registered AMC";
      document.getElementById("fundCategory").textContent = meta.scheme_category || "Mutual Fund";

      // Latest NAV sync agar MFapi newer ho
      document.getElementById("latestNav").textContent = parseFloat(json.data[0].nav).toFixed(2);
      document.getElementById("navDate").textContent = json.data[0].date;

      // Chronological order (Oldest -> Newest)
      currentHistory = json.data.slice().reverse().map(item => ({
        date: item.date,
        nav: parseFloat(item.nav)
      }));

      calculateTrailingReturns(currentHistory);
      renderChart(1825); // Default 5Y chart

      selectedFundInfo = {
        name: localFund.n || meta.scheme_name,
        code: schemeCode,
        nav: json.data[0].nav,
        date: json.data[0].date,
        aum: localFund.a || "As per Factsheet"
      };
    }
  } catch (err) {
    console.error("Chart load error:", err);
  }
}

// 4. Trailing Returns Calculation (1Y, 3Y, 5Y CAGR)
function calculateTrailingReturns(history) {
  const latest = history[history.length - 1];
  const calcCagr = (years) => {
    const targetIdx = history.length - 1 - Math.round(years * 245); // ~245 trading days/yr
    if (targetIdx < 0) return "N/A";
    const oldNav = history[targetIdx].nav;
    const cagr = (Math.pow(latest.nav / oldNav, 1 / years) - 1) * 100;
    return `${cagr.toFixed(2)}%`;
  };

  setReturnText("ret1y", calcCagr(1));
  setReturnText("ret3y", calcCagr(3));
  setReturnText("ret5y", calcCagr(5));
}

function setReturnText(id, val) {
  const el = document.getElementById(id);
  el.textContent = val;
  el.className = val.startsWith("-") ? "text-red" : (val === "N/A" ? "" : "text-green");
}

// 5. Render Chart.js Graph
function renderChart(days) {
  if (!currentHistory.length) return;
  let filtered = currentHistory;
  if (days > 0) {
    const approxPoints = Math.round((days / 365) * 245);
    filtered = currentHistory.slice(-approxPoints);
  }

  const ctx = document.getElementById("navChart").getContext("2d");
  if (navChartInstance) navChartInstance.destroy();

  navChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: filtered.map(d => d.date),
      datasets: [{
        label: "NAV (₹)",
        data: filtered.map(d => d.nav),
        borderColor: "#0f2942",
        backgroundColor: "rgba(15, 41, 66, 0.08)",
        borderWidth: 2,
        pointRadius: 0,
        fill: true,
        tension: 0.15
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { maxTicksLimit: 8 } },
        y: { beginAtZero: false }
      }
    }
  });
}

document.querySelectorAll(".range-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".range-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderChart(parseInt(btn.dataset.days, 10));
  });
});

// 6. WhatsApp Report Share
document.getElementById("shareWhatsappBtn").addEventListener("click", () => {
  if (!selectedFundInfo.name) return;
  const text = `*VIJORA WEALTH - Fund Snapshot*%0A%0A*Fund:* ${selectedFundInfo.name}%0A*Latest NAV:* ₹${selectedFundInfo.nav} (${selectedFundInfo.date})%0A*Fund Size (AUM):* ${selectedFundInfo.aum}%0A*1Y Return:* ${document.getElementById("ret1y").textContent}%0A*3Y Return:* ${document.getElementById("ret3y").textContent}%0A*5Y Return:* ${document.getElementById("ret5y").textContent}%0A%0ACheck live charts on: https://vijorawealth.com`;
  window.open(`https://wa.me{text}`, "_blank");
});

// 7. SIP & Lumpsum Calculator
let calcMode = "sip";
const tabSip = document.getElementById("tabSip");
const tabLumpsum = document.getElementById("tabLumpsum");

tabSip.addEventListener("click", () => {
  calcMode = "sip";
  tabSip.classList.add("active");
  tabLumpsum.classList.remove("active");
  document.getElementById("amountLabel").textContent = "Monthly Investment (₹)";
  calculateWealth();
});

tabLumpsum.addEventListener("click", () => {
  calcMode = "lumpsum";
  tabLumpsum.classList.add("active");
  tabSip.classList.remove("active");
  document.getElementById("amountLabel").textContent = "One-Time Investment (₹)";
  calculateWealth();
});

["calcAmount", "calcRate", "calcYears"].forEach(id => {
  document.getElementById(id).addEventListener("input", calculateWealth);
});

function calculateWealth() {
  const P = parseFloat(document.getElementById("calcAmount").value) || 0;
  const r = parseFloat(document.getElementById("calcRate").value) || 0;
  const t = parseFloat(document.getElementById("calcYears").value) || 0;

  let invested = 0, total = 0;
  if (calcMode === "sip") {
    const i = r / 12 / 100;
    const n = t * 12;
    invested = P * n;
    total = i > 0 ? P * ((Math.pow(1 + i, n) - 1) / i) * (1 + i) : invested;
  } else {
    invested = P;
    total = P * Math.pow(1 + r / 100, t);
  }

  const gains = Math.max(0, total - invested);
  document.getElementById("resInvested").textContent = `₹${Math.round(invested).toLocaleString("en-IN")}`;
  document.getElementById("resGains").textContent = `₹${Math.round(gains).toLocaleString("en-IN")}`;
  document.getElementById("resTotal").textContent = `₹${Math.round(total).toLocaleString("en-IN")}`;
}

// 8. Contact Form -> WhatsApp Lead
document.getElementById("enquiryForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("clientName").value;
  const phone = document.getElementById("clientPhone").value;
  const interest = document.getElementById("clientInterest").value;
  const msg = document.getElementById("clientMsg").value;
  const waText = `Hello Vijora Wealth,%0AName: ${name}%0AMobile: ${phone}%0AInterested in: ${interest}%0AMessage: ${msg}`;
  window.open(`https://wa.me{WHATSAPP_NUMBER}?text=${waText}`, "_blank");
});

window.addEventListener("DOMContentLoaded", () => {
  initApp();
  calculateWealth();
});
