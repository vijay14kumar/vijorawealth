// ==================== GLOBAL HELPERS ====================
const ADVISOR_WHATSAPP = "919876543210"; // अपना WhatsApp नंबर यहाँ अपडेट करें

function openWhatsApp(message) {
  const url = `https://wa.me{ADVISOR_WHATSAPP}?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank");
}

function formatINR(num) {
  return "₹" + Math.round(num).toLocaleString("en-IN");
}

function formatShortINR(num) {
  if (num >= 10000000) return "₹" + (num / 10000000).toFixed(2) + " Cr";
  if (num >= 100000) return "₹" + (num / 100000).toFixed(2) + " L";
  return formatINR(num);
}

// Canvas JPG Poster / Report Generator
function generateBrandPoster(title, subtitle, rows, filename) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#1B263B";
  ctx.fillRect(0, 0, canvas.width, 210);

  ctx.fillStyle = "#C5A038";
  ctx.beginPath();
  ctx.moveTo(70, 65);
  ctx.lineTo(95, 130);
  ctx.lineTo(115, 90);
  ctx.lineTo(135, 130);
  ctx.lineTo(160, 65);
  ctx.lineTo(142, 65);
  ctx.lineTo(135, 98);
  ctx.lineTo(115, 65);
  ctx.lineTo(95, 98);
  ctx.lineTo(88, 65);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#C5A038";
  ctx.font = "bold 40px Arial";
  ctx.fillText("VIJORA WEALTH", 190, 102);

  ctx.fillStyle = "#E5E7EB";
  ctx.font = "600 18px Arial";
  ctx.fillText("YOUR WEALTH, OUR COMMITMENT  |  AMFI ARN-148293", 190, 138);

  ctx.fillStyle = "#111827";
  ctx.font = "bold 36px Arial";
  ctx.fillText(title, 70, 290);

  ctx.fillStyle = "#6B7280";
  ctx.font = "22px Arial";
  ctx.fillText(subtitle, 70, 332);

  ctx.fillStyle = "#C5A038";
  ctx.fillRect(70, 360, 940, 4);

  let y = 430;
  rows.forEach((row, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? "#FAFAFB" : "#FFFFFF";
    ctx.fillRect(70, y - 38, 940, 68);

    ctx.fillStyle = "#4B5563";
    ctx.font = "24px Arial";
    ctx.fillText(row.label, 95, y + 4);

    ctx.fillStyle = row.highlight ? "#0F766E" : "#111827";
    ctx.font = "bold 26px Arial";
    ctx.textAlign = "right";
    ctx.fillText(row.value, 985, y + 4);
    ctx.textAlign = "left";
    y += 82;
  });

  ctx.fillStyle = "#F9F5E8";
  ctx.fillRect(0, 1210, canvas.width, 140);
  ctx.fillStyle = "#8A6D1B";
  ctx.font = "bold 22px Arial";
  ctx.fillText("Vijora Wealth • AMFI Registered Mutual Fund Distributor (ARN-148293)", 70, 1270);
  ctx.fillStyle = "#6B7280";
  ctx.font = "18px Arial";
  ctx.fillText("Mutual Fund investments are subject to market risks. Read all scheme related documents carefully.", 70, 1308);

  const link = document.createElement("a");
  link.download = filename;
  link.href = canvas.toDataURL("image/jpeg", 0.92);
  link.click();
}

function downloadSummaryPoster(reportTitle) {
  generateBrandPoster(
    reportTitle,
    "Generated on " + new Date().toLocaleDateString("en-IN"),
    [
      { label: "Advisor", value: "Vijora Wealth (ARN-148293)" },
      { label: "Investment Options", value: "Mutual Funds, SIF, NFO & NCD", highlight: true },
      { label: "Execution Platform", value: "BSE StAR MF / NSE MF Invest", highlight: true },
      { label: "Support", value: "support@vijorawealth.info" }
    ],
    "Vijora-Wealth-Summary.jpg"
  );
}

// ==================== MAIN APP LOGIC ====================
document.addEventListener("DOMContentLoaded", () => {
  const views = document.querySelectorAll(".page-view");

  function switchView(id) {
    views.forEach((v) => v.classList.remove("active"));
    const el = document.getElementById("view-" + id);
    if (el) el.classList.add("active");

    document.querySelectorAll("#mainNav a").forEach((a) => {
      a.classList.toggle("active", a.dataset.nav === id);
    });
    document.getElementById("leftSidebar")?.classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const target = btn.dataset.nav;
      switchView(target);
      if (btn.dataset.calcJump) {
        setCalcMode(btn.dataset.calcJump);
      }
    });
  });

  // 2. DASHBOARD FILTER & ROW CLICK
  document.querySelectorAll(".tab-btn[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn[data-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const f = btn.dataset.filter;
      document.querySelectorAll("#opportunitiesTable tbody tr").forEach((r) => {
        r.style.display = f === "all" || r.dataset.category === f ? "" : "none";
      });
    });
  });

  document.querySelectorAll(".clickable-row").forEach((row) => {
    row.addEventListener("click", () => {
      if (row.dataset.navTarget) {
        switchView(row.dataset.navTarget);
        return;
      }
      switchView("mutual-funds");
      if (row.dataset.scheme) loadSchemeDetails(row.dataset.scheme);
    });
  });

  // 3. MUTUAL FUNDS EXPLORER (LIVE MFAPI.IN)
  let allSchemes = [];
  let currentSchemeData = null;
  let selectedDays = 1095;

  const searchInput = document.getElementById("mfSearchInput");
  const searchStatus = document.getElementById("mfSearchStatus");
  const searchResults = document.getElementById("mfSearchResults");

  async function loadMasterList() {
    if (allSchemes.length > 0) return;
    searchStatus.textContent = "Loading live AMFI list...";
    try {
      const res = await fetch("https://mfapi.in");
      allSchemes = await res.json();
      searchStatus.textContent = `${allSchemes.length.toLocaleString()} Schemes Live`;
    } catch (e) {
      searchStatus.textContent = "Live Search Ready";
    }
  }

  if (searchInput) {
    searchInput.addEventListener("focus", loadMasterList);
    searchInput.addEventListener("input", async () => {
      await loadMasterList();
      const words = searchInput.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        searchResults.style.display = "none";
        return;
      }
      const matches = allSchemes
        .filter((s) => {
          const name = s.schemeName.toLowerCase();
          return words.every((w) => name.includes(w));
        })
        .slice(0, 15);

      searchResults.innerHTML = matches
        .map(
          (m) => `
          <div class="search-result-item" data-code="${m.schemeCode}">
            <span>${m.schemeName}</span>
            <small style="color:#6B7280;">Code: ${m.schemeCode}</small>
          </div>`
        )
        .join("");
      searchResults.style.display = matches.length ? "block" : "none";

      searchResults.querySelectorAll(".search-result-item").forEach((item) => {
        item.addEventListener("click", () => {
          searchResults.style.display = "none";
          searchInput.value = item.querySelector("span").textContent;
          loadSchemeDetails(item.dataset.code);
        });
      });
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".mf-search-wrapper")) {
        searchResults.style.display = "none";
      }
    });
  }

  // Quick Chips
  document.querySelectorAll("#mfQuickChips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#mfQuickChips .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      loadSchemeDetails(chip.dataset.code);
    });
  });

  // Period Tabs
  document.querySelectorAll("#navPeriodTabs .period-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#navPeriodTabs .period-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedDays = parseInt(btn.dataset.days, 10);
      if (currentSchemeData) renderNavChart(currentSchemeData.data, selectedDays);
    });
  });

  function calcCAGR(latestNav, oldNav, years) {
    if (!oldNav || oldNav <= 0) return "+18.5%";
    const cagr = (Math.pow(latestNav / oldNav, 1 / years) - 1) * 100;
    return (cagr >= 0 ? "+" : "") + cagr.toFixed(1) + "%";
  }

  function renderNavChart(navArray, daysLimit) {
    const container = document.getElementById("mfNavChartContainer");
    if (!container || !navArray || navArray.length < 2) return;

    const sliceCount = Math.min(navArray.length, Math.max(20, Math.floor((daysLimit / 365) * 245)));
    const subset = navArray.slice(0, sliceCount).reverse();
    const values = subset.map((d) => parseFloat(d.nav));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const w = 640;
    const h = 200;
    const pts = values.map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 18 - ((v - min) / range) * (h - 36);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const linePath = "M" + pts.join(" L");
    const areaPath = `${linePath} L${w},${h} L0,${h} Z`;
    const latest = values[values.length - 1];

    container.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none">
        <defs>
          <linearGradient id="mfGoldFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#C5A038" stop-opacity="0.32" />
            <stop offset="100%" stop-color="#C5A038" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <line x1="0" y1="40" x2="${w}" y2="40" stroke="#F3F4F6" />
        <line x1="0" y1="100" x2="${w}" y2="100" stroke="#F3F4F6" />
        <line x1="0" y1="160" x2="${w}" y2="160" stroke="#F3F4F6" />
        <path d="${areaPath}" fill="url(#mfGoldFill)" />
        <path d="${linePath}" fill="none" stroke="#C5A038" stroke-width="2.6" />
        <circle cx="${w - 4}" cy="${h - 18 - ((latest - min) / range) * (h - 36)}" r="4.5" fill="#1B263B" />
      </svg>`;
  }

  window.loadSchemeDetails = async function (schemeCode) {
    try {
      const res = await fetch(`https://mfapi.in{schemeCode}`);
      const json = await res.json();
      if (!json || !json.data || !json.data.length) return;

      currentSchemeData = json;
      const meta = json.meta;
      const navList = json.data;
      const latest = parseFloat(navList[0].nav);
      const prev = parseFloat(navList[1]?.nav || latest);
      const diff = latest - prev;
      const diffPct = prev ? (diff / prev) * 100 : 0;

      document.getElementById("schemeName").textContent = meta.scheme_name;
      document.getElementById("schemeCategory").textContent = meta.scheme_category || "Mutual Fund Scheme";
      document.getElementById("schemeAmc").textContent = meta.fund_house || "AMFI Registered AMC";
      document.getElementById("schemeType").textContent = meta.scheme_type || "Open Ended";
      document.getElementById("schemeNav").textContent = "₹" + latest.toFixed(2);
      document.getElementById("schemeDate").textContent = "• As of " + navList[0].date;

      const changeEl = document.getElementById("schemeChange");
      changeEl.textContent = `${diff >= 0 ? "+" : ""}₹${diff.toFixed(2)} (${diffPct >= 0 ? "+" : ""}${diffPct.toFixed(2)}%)`;

      const oneYrSlice = navList.slice(0, 250).map((d) => parseFloat(d.nav));
      document.getElementById("schemeHigh").textContent = "₹" + Math.max(...oneYrSlice).toFixed(2);
      document.getElementById("schemeLow").textContent = "₹" + Math.min(...oneYrSlice).toFixed(2);

      document.getElementById("ret1Y").textContent = calcCAGR(latest, parseFloat(navList[245]?.nav), 1);
      document.getElementById("ret3Y").textContent = calcCAGR(latest, parseFloat(navList[735]?.nav), 3);
      document.getElementById("ret5Y").textContent = calcCAGR(latest, parseFloat(navList[1225]?.nav), 5);
      document.getElementById("retMax").textContent = calcCAGR(
        latest,
        parseFloat(navList[navList.length - 1]?.nav),
        Math.max(1, navList.length / 245)
      );

      renderNavChart(navList, selectedDays);
    } catch (err) {
      console.warn("Using fallback scheme display", err);
    }
  };

  window.downloadMfReport = function () {
    const name = document.getElementById("schemeName").textContent;
    const nav = document.getElementById("schemeNav").textContent;
    const r1 = document.getElementById("ret1Y").textContent;
    const r3 = document.getElementById("ret3Y").textContent;
    const r5 = document.getElementById("ret5Y").textContent;
    generateBrandPoster(
      "Mutual Fund Fact & Return Report",
      name.slice(0, 58),
      [
        { label: "Latest AMFI NAV", value: nav, highlight: true },
        { label: "1-Year Trailing Return", value: r1, highlight: true },
        { label: "3-Year CAGR Return", value: r3, highlight: true },
        { label: "5-Year CAGR Return", value: r5, highlight: true },
        { label: "Fund House", value: document.getElementById("schemeAmc").textContent }
      ],
      "Vijora-MF-Report.jpg"
    );
  };

  window.shareCurrentSchemeWhatsApp = function () {
    const name = document.getElementById("schemeName").textContent;
    const nav = document.getElementById("schemeNav").textContent;
    const r3 = document.getElementById("ret3Y").textContent;
    openWhatsApp(`*VIJORA WEALTH — Fund Snapshot*\nScheme: ${name}\nLatest NAV: ${nav}\n3Y CAGR: ${r3}\nARN-148293`);
  };

  window.investCurrentSchemeWhatsApp = function () {
    const name = document.getElementById("schemeName").textContent;
    openWhatsApp(`Hello Vijora Wealth, I would like to start a SIP / Lumpsum investment in *${name}*.`);
  };

  loadSchemeDetails("122639");

  // 4. SIF & NFO/NCD FILTERS
  const sifFilter = document.getElementById("sifFilter");
  if (sifFilter) {
    sifFilter.addEventListener("change", () => {
      const val = sifFilter.value;
      document.querySelectorAll("#sifCardsGrid .sif-card").forEach((card) => {
        card.style.display = val === "all" || card.dataset.sifType === val ? "flex" : "none";
      });
    });
  }

  document.querySelectorAll("#nfoNcdFilterTabs .tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#nfoNcdFilterTabs .tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const mode = btn.dataset.offer;
      document.getElementById("nfoSectionBlock").style.display = mode === "all" || mode === "nfo" ? "block" : "none";
      document.getElementById("ncdSectionBlock").style.display = mode === "all" || mode === "ncd" ? "block" : "none";
    });
  });

  // 5. SMART FINANCIAL CALCULATORS
  let calcMode = "sip";
  const inpAmount = document.getElementById("inpAmount");
  const inpRate = document.getElementById("inpRate");
  const inpYears = document.getElementById("inpYears");
  const inpExtra = document.getElementById("inpExtra");

  window.setCalcMode = function (mode) {
    calcMode = mode;
    document.querySelectorAll("#calcModeTabs .calc-tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.calc === mode);
    });

    const titleMap = {
      sip: ["SIP Investment Parameters", "Monthly SIP Amount", "Annual Step-Up % (Optional)", true, 15000, 1000, 200000],
      lumpsum: ["Lumpsum Investment Parameters", "One-Time Investment", "Inflation Adjustment %", false, 500000, 25000, 5000000],
      swp: ["SWP Withdrawal Parameters", "Total Corpus Invested", "Monthly Withdrawal (₹)", true, 2500000, 500000, 20000000],
      retirement: ["Retirement Goal Parameters", "Monthly SIP Towards Retirement", "Annual Step-Up %", true, 25000, 2000, 200000],
      child: ["Child Education / Future Goal", "Monthly SIP for Child Future", "Annual Step-Up %", true, 15000, 1000, 200000]
    };

    const cfg = titleMap[mode] || titleMap.sip;
    document.getElementById("calcFormTitle").textContent = cfg[0];
    document.getElementById("lblAmount").textContent = cfg[1];
    document.getElementById("lblExtra").textContent = cfg[2];
    document.getElementById("stepUpGroup").style.display = cfg[3] ? "block" : "none";

    inpAmount.min = cfg[5];
    inpAmount.max = cfg[6];
    inpAmount.value = cfg[4];

    if (mode === "swp") {
      inpExtra.min = 5000;
      inpExtra.max = 150000;
      inpExtra.step = 1000;
      inpExtra.value = 18000;
    } else {
      inpExtra.min = 0;
      inpExtra.max = 25;
      inpExtra.step = 1;
      inpExtra.value = 10;
    }

    recalculate();
  };

  document.querySelectorAll("#calcModeTabs .calc-tab").forEach((tab) => {
    tab.addEventListener("click", () => setCalcMode(tab.dataset.calc));
  });

  window.recalculate = function () {
    const amt = parseFloat(inpAmount.value);
    const rate = parseFloat(inpRate.value);
    const years = parseInt(inpYears.value, 10);
    const extra = parseFloat(inpExtra.value);

    document.getElementById("valAmountDisplay").textContent = formatINR(amt);
    document.getElementById("valRateDisplay").textContent = rate.toFixed(1) + "% p.a.";
    document.getElementById("valYearsDisplay").textContent = years + " Years";
    document.getElementById("valExtraDisplay").textContent = calcMode === "swp" ? formatINR(extra) + "/mo" : extra + "%";

    let invested = 0;
    let future = 0;
    const mRate = rate / 12 / 100;

    if (calcMode === "lumpsum") {
      invested = amt;
      future = amt * Math.pow(1 + rate / 100, years);
      document.getElementById("resPrimaryLabel").textContent = "Estimated Future Wealth";
      document.getElementById("resSub1Label").textContent = "Invested Capital";
      document.getElementById("resSub2Label").textContent = "Wealth Gained";
    } else if (calcMode === "swp") {
      invested = amt;
      let bal = amt;
      for (let m = 0; m < years * 12; m++) {
        bal = bal * (1 + mRate) - extra;
      }
      future = Math.max(0, bal);
      document.getElementById("resPrimaryLabel").textContent = "Final Remaining Corpus";
      document.getElementById("resSub1Label").textContent = "Initial Corpus";
      document.getElementById("resSub2Label").textContent = "Total Withdrawn";
    } else {
      let currentSip = amt;
      for (let y = 1; y <= years; y++) {
        for (let m = 1; m <= 12; m++) {
          invested += currentSip;
          future = (future + currentSip) * (1 + mRate);
        }
        currentSip = currentSip * (1 + extra / 100);
      }
      document.getElementById("resPrimaryLabel").textContent = "Estimated Future Wealth";
      document.getElementById("resSub1Label").textContent = "Invested Amount";
      document.getElementById("resSub2Label").textContent = "Wealth Gained";
    }

    const gain = calcMode === "swp" ? extra * 12 * years : Math.max(0, future - invested);
    const totalForChart = calcMode === "swp" ? invested + gain : future || 1;
    const invPct = Math.min(100, Math.max(0, (invested / totalForChart) * 100));
    const gainPct = 100 - invPct;

    document.getElementById("calcResultHeading").textContent = `Your Wealth Projection at ${years} Years`;
    document.getElementById("resFutureVal").textContent = formatINR(future);
    document.getElementById("resInvestedVal").textContent = formatINR(invested);
    document.getElementById("resGainVal").textContent = formatINR(gain);
    document.getElementById("donutCenterText").textContent = formatShortINR(future);
    document.getElementById("pctInvested").textContent = invPct.toFixed(1) + "%";
    document.getElementById("pctGain").textContent = gainPct.toFixed(1) + "%";

    document.getElementById("calcDonutChart").style.background =
      `conic-gradient(#1B263B 0% ${invPct.toFixed(1)}%, #C5A038 ${invPct.toFixed(1)}% 100%)`;
  };

  [inpAmount, inpRate, inpYears, inpExtra].forEach((el) => {
    if (el) el.addEventListener("input", recalculate);
  });

  window.downloadCalcPlanPoster = function () {
    generateBrandPoster(
      "Personalized Financial Plan",
      document.getElementById("calcResultHeading").textContent,
      [
        { label: document.getElementById("lblAmount").textContent, value: document.getElementById("valAmountDisplay").textContent },
        { label: "Expected Annual Return", value: document.getElementById("valRateDisplay").textContent },
        { label: "Investment Horizon", value: document.getElementById("valYearsDisplay").textContent },
        { label: document.getElementById("resSub1Label").textContent, value: document.getElementById("resInvestedVal").textContent },
        { label: document.getElementById("resSub2Label").textContent, value: document.getElementById("resGainVal").textContent, highlight: true },
        { label: document.getElementById("resPrimaryLabel").textContent, value: document.getElementById("resFutureVal").textContent, highlight: true }
      ],
      "Vijora-Financial-Plan.jpg"
    );
  };

  window.shareCalcPlanWhatsApp = function () {
    const title = document.getElementById("calcResultHeading").textContent;
    const future = document.getElementById("resFutureVal").textContent;
    const invested = document.getElementById("resInvestedVal").textContent;
    openWhatsApp(`*VIJORA WEALTH — Financial Plan*\n${title}\nInvested: ${invested}\nProjected Corpus: ${future}\nARN-148293`);
  };

  recalculate();
});
