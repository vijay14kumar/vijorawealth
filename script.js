const WA_NUMBER = "919999999999"; // यहाँ अपना 10 अंकों का WhatsApp नंबर (91 के साथ) डालें
let localSchemes = [];
let currentHistory = [];
let currentSchemeInfo = {};
let navChartInstance = null;
let calcMode = "sip";

// 1. आपकी GitHub nav_data.json फ़ाइल से रियल AUM और स्कीम लिस्ट लोड करना
async function initDatabase() {
  const statusEl = document.getElementById("data-status");
  try {
    const res = await fetch("./nav_data.json");
    localSchemes = await res.json();
    statusEl.innerText = `Live Database Ready • ${localSchemes.length.toLocaleString("en-IN")} Schemes Loaded`;
  } catch (e) {
    statusEl.innerText = "Live AMFI Search Ready";
  }
  // पेज खुलते ही एक पॉपुलर फंड तुरंत दिखाएं ताकि खाली स्क्रीन न दिखे
  loadFundDetails("122639");
}

// 2. तेज़ सर्च (पहले आपकी nav_data.json में ढूंढेगा, वरना लाइव API से लाएगा)
const searchInput = document.getElementById("fundSearchInput");
const searchDropdown = document.getElementById("searchResults");

searchInput.addEventListener("input", async (e) => {
  const q = e.target.value.trim().toLowerCase();
  if (q.length < 2) {
    searchDropdown.innerHTML = "";
    return;
  }

  let matches = [];
  if (localSchemes.length > 0) {
    matches = localSchemes
      .filter(s => s.n.toLowerCase().includes(q) || s.c.includes(q))
      .slice(0, 12)
      .map(s => ({ code: s.c, name: s.n, aum: s.a }));
  } else {
    const res = await fetch(`https://mfapi.in{encodeURIComponent(q)}`);
    const apiList = await res.json();
    matches = apiList.slice(0, 12).map(s => ({ code: String(s.schemeCode), name: s.schemeName, aum: "As per Factsheet" }));
  }

  searchDropdown.innerHTML = matches.map(m => `
    <div class="search-item" onclick="selectScheme('${m.code}')">
      <span>${m.name}</span>
      <small>AUM: ${m.aum}</small>
    </div>
  `).join("");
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

  const localMatch = localSchemes.find(s => s.c === String(code));
  document.getElementById("fundAum").innerText = localMatch ? localMatch.a : "As per Factsheet";

  try {
    const res = await fetch(`https://mfapi.in{code}`);
    const json = await res.json();
    if (!json.data || json.data.length === 0) return;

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
    document.getElementById("fundExpense").innerText = meta.scheme_type?.includes("Direct") ? "Direct Plan (Low TER)" : "Regular Plan";

    // 1Y (~250 दिन), 3Y (~750 दिन), 5Y (~1250 दिन) CAGR गणना
    const nav1y = parseFloat(currentHistory[250]?.nav);
    const nav3y = parseFloat(currentHistory[750]?.nav);
    const nav5y = parseFloat(currentHistory[1250]?.nav);

    document.getElementById("ret1y").innerText = calculateCAGR(latest, nav1y, 1);
    document.getElementById("ret3y").innerText = calculateCAGR(latest, nav3y, 3);
    document.getElementById("ret5y").innerText = calculateCAGR(latest, nav5y, 5);

    renderNavChart(1825); // डिफ़ॉल्ट 5Y ग्राफ़
  } catch (err) {
    console.error("Error fetching fund:", err);
  }
}

// 4. हिस्टोरिकल NAV चार्ट (1Y, 3Y, 5Y, MAX)
function renderNavChart(days) {
  if (!currentHistory.length) return;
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
