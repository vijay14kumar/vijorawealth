const WA_NUMBER = "919999999999"; // यहाँ अपना 10 अंकों का WhatsApp नंबर (91 के साथ) डालें
let localSchemes = [];
let currentHistory = [];
let currentSchemeInfo = {};
let navChartInstance = null;
let calcMode = "sip";
let searchTimer = null;

// 1. लोकल nav_data.json लोड करना (अगर मौजूद हो)
async function initDatabase() {
  const statusEl = document.getElementById("data-status");
  try {
    const res = await fetch("nav_data.json");
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        localSchemes = data;
        statusEl.innerText = `Live Database Ready • ${localSchemes.length.toLocaleString("en-IN")} Schemes Loaded`;
      } else {
        statusEl.innerText = "Live AMFI Search Ready";
      }
    } else {
      statusEl.innerText = "Live AMFI Search Ready";
    }
  } catch (e) {
    statusEl.innerText = "Live AMFI Search Ready";
  }
  // पेज खुलते ही एक पॉपुलर फंड तुरंत लोड करें
  loadFundDetails("122639");
}

// 2. तेज़ और स्मार्ट सर्च (लोकल JSON + लाइव MFAPI बैकअप)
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

    // पहले लोकल nav_data.json में हर शब्द मैच करें
    if (localSchemes.length > 0) {
      matches = localSchemes
        .filter(s => {
          const name = (s.n || "").toLowerCase();
          const code = String(s.c || "");
          return keywords.every(kw => name.includes(kw) || code.includes(kw));
        })
        .slice(0, 12)
        .map(s => ({ code: String(s.c), name: s.n, aum: s.a || "As per Factsheet" }));
    }

    // अगर लोकल में परिणाम न मिले या फ़ाइल खाली हो, तो लाइव API से लाएं
    if (matches.length === 0) {
      try {
        const res = await fetch(`https://mfapi.in{encodeURIComponent(rawQuery)}`);
        const apiList = await res.json();
        matches = apiList.slice(0, 12).map(s => {
          const foundLocal = localSchemes.find(x => String(x.c) === String(s.schemeCode));
          return {
            code: String(s.schemeCode),
            name: s.schemeName,
            aum: foundLocal ? foundLocal.a : "As per Factsheet"
          };
        });
      } catch (err) {
        searchDropdown.innerHTML = `<div class="search-item"><span>Network error. Try again.</span></div>`;
        return;
      }
    }

    if (matches.length === 0) {
      searchDropdown.innerHTML = `<div class="search-item"><span>No matching funds found.</span></div>`;
      return;
    }

    searchDropdown.innerHTML = matches.map(m => `
      <div class="search-item" onclick="selectScheme('${m.code}')">
        <span>${m.name}</span>
        <small>AUM: ${m.aum}</small>
      </div>
    `).join("");
  }, 250);
});

// बाहर क्लिक करने पर ड्रॉपडाउन बंद करें
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrapper")) {
    searchDropdown.innerHTML = "";
  }
});

window.selectScheme = (code) => {
  searchDropdown.innerHTML = "";
  loadFundDetails(code);
};

// 3. फंड का पूरा डेटा, CAGR रिटर्न और चार्ट लोड करना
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
  document.getElementById("fundName").innerText = "Loading fund details...";

  try {
    const res = await fetch(`https://mfapi.in{code}`);
    const json = await res.json();
    if (!json.data || json.data.length === 0) {
      document.getElementById("fundName").innerText = "Data unavailable for this scheme";
      return;
    }

    currentHistory = json.data;
    const latest = parseFloat(currentHistory[0].nav);
    const meta = json.meta;

    currentSchemeInfo = {
      name: meta.scheme_name,
      code: code,
      amc: meta.fund_house,
      nav: latest.toFixed(2),
      date: currentHistory[0].date,
      aum: localMatch ? localMatch.a : "As per Factsheet"
    };

    document.getElementById("fundCategory").innerText = meta.scheme_category || "Mutual Fund";
    document.getElementById("fundName").innerText = meta.scheme_name;
    document.getElementById("fundCode").innerText = code;
    document.getElementById("fundHouse").innerText = meta.fund_house;
    document.getElementById("navDate").innerText = currentHistory[0].date;
    document.getElementById("latestNav").innerText = latest.toFixed(2);
    document.getElementById("fundExpense").innerText = meta.scheme_name?.toLowerCase().includes("direct") ? "Direct Plan (Low TER)" : "Regular Plan";

    // 1Y (~250 दिन), 3Y (~750 दिन), 5Y (~1250 दिन) CAGR गणना
    const nav1y = parseFloat(currentHistory[250]?.nav);
    const nav3y = parseFloat(currentHistory[750]?.nav);
    const nav5y = parseFloat(currentHistory[1250]?.nav);

    document.getElementById("ret1y").innerText = calculateCAGR(latest, nav1y, 1);
    document.getElementById("ret3y").innerText = calculateCAGR(latest, nav3y, 3);
    document.getElementById("ret5y").innerText = calculateCAGR(latest, nav5y, 5);

    renderNavChart(1825);
  } catch (err) {
    document.getElementById("fundName").innerText = "Error loading fund data";
  }
}

// 4. हिस्टोरिकल NAV चार्ट (1Y, 3Y, 5Y, MAX)
function renderNavChart(days) {
  if (!currentHistory.length || typeof Chart === "undefined") return;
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

// 6. WhatsApp शेयर और संपर्क फ़ॉर्म
document.getElementById("shareWhatsappBtn").addEventListener("click", () => {
  const text = `*VIJORA WEALTH - Fund Report*\n\n*Scheme:* ${currentSchemeInfo.name}\n*Code:* ${currentSchemeInfo.code}\n*Latest NAV:* ₹${currentSchemeInfo.nav} (${currentSchemeInfo.date})\n*Fund Size (AUM):* ${currentSchemeInfo.aum}\n*1Y / 3Y / 5Y CAGR:* ${document.getElementById("ret1y").innerText} / ${document.getElementById("ret3y").innerText} / ${document.getElementById("ret5y").innerText}`;
  window.open(`https://wa.me{WA_NUMBER}?text=${encodeURIComponent(text)}`, "_blank");
});

document.getElementById("enquiryForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("clientName").value;
  const phone = document.getElementById("clientPhone").value;
  const interest = document.getElementById("clientInterest").value;
  const msg = document.getElementById("clientMsg").value;
  const text = `*New Enquiry - VIJORA WEALTH*\n\n*Name:* ${name}\n*Phone:* ${phone}\n*Interest:* ${interest}\n*Message:* ${msg}`;
  window.open(`https://wa.me{WA_NUMBER}?text=${encodeURIComponent(text)}`, "_blank");
});

// शुरुआत करें
initDatabase();
calculateWealth();
