// =========================================================================
// PERMANENT ANTI-CACHE FIX FOR DAILY NAV & HISTORY JSON FILES
// =========================================================================
(function preventDailyJsonCaching() {
  const nativeFetch = window.fetch;
  window.fetch = function (resource, init) {
    let url = typeof resource === "string" ? resource : (resource && resource.url) || "";
    if (url.includes("nav_data.json") || url.includes("/history/")) {
      const cleanUrl = url.split("?")[0];
      const freshUrl = `${cleanUrl}?_nocache=${Date.now()}`;
      const freshInit = Object.assign({}, init, { cache: "no-store" });
      return nativeFetch.call(this, freshUrl, freshInit);
    }
    return nativeFetch.call(this, resource, init);
  };
})();


/**
 * Vijora Wealth - 100% Audited Final live-nav.js
 * Local Cloud History Graph + Online Kuvera Fund Overview + 5Y Benchmark + Zero Blank Space
 */
(function () {
        const NAV_MASTER_URLS = [
        "https://raw." + "githubusercontent.com" + "/vijay14kumar/vijorawealth/main/nav_data.json",
        "./nav_data.json",
        "https://raw." + "githubusercontent.com" + "/vijay14kumar/vijorawealth/main/nav_data.json"
    ];


    const HISTORY_BASES = [
        "./history/",
        "https://raw." + "githubusercontent.com" + "/vijay14kumar/vijorawealth/main/history/",
        "https://raw." + "githubusercontent.com" + "/vijay14kumar/vijorawealth/main/history/"
    ];

    const MFAPI_BASE = "https://api." + "mfapi.in" + "/mf/";
    const KUVERA_API_BASE = "https://api." + "kuvera.in" + "/mf/api/v4/fund_schemes/";
    const CAPTNEMO_BASE = "https://mf." + "captnemo.in" + "/kuvera/";
    const CORS_PROXY = "https://corsproxy.io" + String.fromCharCode(47, 63);

    const MONTHS_MAP = {
        jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
        jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12"
    };

    function normalizeDate(dStr) {
        if (!dStr) return "";
        const parts = String(dStr).trim().split("-");
        if (parts.length !== 3) return String(dStr).trim();
        const dd = parts[0].padStart(2, "0");
        const mRaw = parts[1].toLowerCase();
        const mm = MONTHS_MAP[mRaw] || parts[1].padStart(2, "0");
        const yyyy = parts[2];
        return `${dd}-${mm}-${yyyy}`;
    }

    let vijoraNavCache = [];
    let currentHistoryData = [];
    let activePeriod = "1Y";
    let currentScheme = null;
    const historyMemoryCache = {};
    const overviewMemoryCache = {};
    let kuveraMapCache = null;
    let kuveraMapPromise = null;

    // 1. Apni site ke nav_data.json se Regular Plans load karein (Bina kisi default fund ke)
    async function loadVijoraMasterNav() {
        updateStatusBadge("⏳ Loading Regular Mutual Fund schemes...");

        const explorerGrid = document.querySelector(".mf-explorer-grid");
        if (explorerGrid) {
            explorerGrid.style.display = "none";
            if (!document.getElementById("vwSelectFundPrompt")) {
                const promptBox = document.createElement("div");
                promptBox.id = "vwSelectFundPrompt";
                promptBox.style.cssText = "background: #FBF8F1; border: 1px dashed #C89B3C; border-radius: 10px; padding: 28px 18px; text-align: center; color: #0B1F3A; font-size: 13.5px; font-weight: 500; margin-top: 12px;";
                promptBox.innerHTML = "🔍 <strong>Search any Mutual Fund scheme above</strong> or click on a quick fund chip to view its live AMFI NAV, performance graph &amp; trailing returns.";
                explorerGrid.parentNode.insertBefore(promptBox, explorerGrid);
            }
        }

        for (const baseUrl of NAV_MASTER_URLS) {
            try {
                const sep = baseUrl.includes("?") ? "&" : "?";
                const response = await fetch(`${baseUrl}${sep}t=${Date.now()}`, { cache: "no-store" });
                if (!response.ok) continue;

                const data = await response.json();
                if (Array.isArray(data) && data.length > 0) {
                    vijoraNavCache = data.filter(item => !item.n.toLowerCase().includes("direct plan"));
                    const countFormatted = vijoraNavCache.length.toLocaleString("en-IN");
                    updateStatusBadge(`✓ Live Search Ready! (${countFormatted} Regular Schemes) Select a fund to view NAV.`);
                    return;
                }
            } catch (err) {}
        }
        updateStatusBadge("⚠️ Unable to load NAV master file.");
    }



    // 2. Seedha `./history/{code}.json` se real graph load karein (+ Smart MFapi Fallback)
    async function fetchAndRenderLocalChart(schemeCode) {
        const codeStr = String(schemeCode);
        ensureChartContainer();
        resetMetricsLoading();

        const box = document.getElementById("vw-nav-chart-box");

        if (historyMemoryCache[codeStr] && historyMemoryCache[codeStr].length > 5) {
            currentHistoryData = historyMemoryCache[codeStr];
            updateMetricsFromHistory(currentHistoryData);
            drawNavChart(activePeriod);
            return;
        }

        if (box) {
            box.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#0f766e;font-weight:600;font-size:13px;">⚡ Loading chart from Vijora Cloud...</div>`;
        }

        for (const baseDir of HISTORY_BASES) {
            try {
                const res = await fetch(`${baseDir}${codeStr}.json?t=${Date.now()}`, { cache: "no-store" });
                if (!res.ok) continue;

                const compactArr = await res.json();
                if (Array.isArray(compactArr) && compactArr.length > 5) {
                    const cleaned = compactArr.map(pair => ({
                        date: normalizeDate(pair[0]),
                        nav: parseFloat(pair[1])
                    })).filter(d => !isNaN(d.nav) && d.nav > 0);

                    if (currentScheme && cleaned.length > 0 && currentScheme.d) {
                        const schemeNormDate = normalizeDate(currentScheme.d);
                        const lastPt = cleaned[cleaned.length - 1];
                        if (lastPt.date === schemeNormDate) {
                            lastPt.nav = Number(currentScheme.v);
                        } else if (!cleaned.some(pt => pt.date === schemeNormDate)) {
                            cleaned.push({ date: schemeNormDate, nav: Number(currentScheme.v) });
                        }
                    }

                    if (cleaned.length > 5) {
                        historyMemoryCache[codeStr] = cleaned;
                        currentHistoryData = cleaned;
                        updateMetricsFromHistory(currentHistoryData);
                        drawNavChart(activePeriod);
                        return;
                    }
                }
            } catch (e) {}
        }

        // Fallback: Agar kisi fund ki local file < 5 din ki ho toh live MFapi se fetch karein
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 9000);
                const res = await fetch(`${MFAPI_BASE}${codeStr}`, { signal: controller.signal });
                clearTimeout(timer);

                if (res.ok) {
                    const parsed = await res.json();
                    if (parsed && Array.isArray(parsed.data) && parsed.data.length > 1) {
                        const cleaned = parsed.data.map(d => ({
                            date: normalizeDate(d.date),
                            nav: parseFloat(d.nav)
                        })).filter(d => !isNaN(d.nav) && d.nav > 0).reverse();

                        if (currentScheme && cleaned.length > 0 && currentScheme.d) {
                            const schemeNormDate = normalizeDate(currentScheme.d);
                            const lastPt = cleaned[cleaned.length - 1];
                            if (lastPt.date === schemeNormDate) {
                                lastPt.nav = Number(currentScheme.v);
                            } else if (!cleaned.some(pt => pt.date === schemeNormDate)) {
                                cleaned.push({ date: schemeNormDate, nav: Number(currentScheme.v) });
                            }
                        }

                        historyMemoryCache[codeStr] = cleaned;
                        currentHistoryData = cleaned;
                        updateMetricsFromHistory(currentHistoryData);
                        drawNavChart(activePeriod);
                        return;
                    }
                }
            } catch (e) {
                await new Promise(r => setTimeout(r, 600 * attempt));
            }
        }

        currentHistoryData = [];
        setMetricsUnavailable();
        if (box) {
            box.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748b;font-size:12.5px;">Historical NAV data not found for Scheme Code ${codeStr}.</div>`;
        }
    }

    function resetMetricsLoading() {
        const allEls = Array.from(document.querySelectorAll("*"));
        const highLabel = allEls.find(el => el.children.length === 0 && el.textContent.trim() === "52-Week High");
        if (highLabel && highLabel.nextElementSibling) highLabel.nextElementSibling.textContent = "...";

        const lowLabel = allEls.find(el => el.children.length === 0 && el.textContent.trim() === "52-Week Low");
        if (lowLabel && lowLabel.nextElementSibling) lowLabel.nextElementSibling.textContent = "...";
    }

    function setMetricsUnavailable() {
        const allEls = Array.from(document.querySelectorAll("*"));
        const highLabel = allEls.find(el => el.children.length === 0 && el.textContent.trim() === "52-Week High");
        if (highLabel && highLabel.nextElementSibling) highLabel.nextElementSibling.textContent = "—";

        const lowLabel = allEls.find(el => el.children.length === 0 && el.textContent.trim() === "52-Week Low");
        if (lowLabel && lowLabel.nextElementSibling) lowLabel.nextElementSibling.textContent = "—";
    }

    function ensureChartContainer() {
        const existingBox = document.getElementById("vw-nav-chart-box");
        const allEls = Array.from(document.querySelectorAll("*"));
        const chartHeading = allEls.find(el =>
            el.children.length === 0 && el.textContent.trim().includes("NAV Growth Chart")
        );

        if (!chartHeading) return;

        const headerRow = chartHeading.parentElement;
        if (headerRow) {
            headerRow.style.flexWrap = "wrap";
            headerRow.style.marginBottom = "0px";
            headerRow.style.paddingBottom = "0px";
        }

        const cardContainer = headerRow.parentElement || headerRow;

        // 1. Purane canvas aur uske wrapper ko poori tarah collapse karein
        cardContainer.querySelectorAll("canvas").forEach(c => {
            c.style.cssText = "display:none !important; height:0 !important; width:0 !important; margin:0 !important; padding:0 !important;";
            let p = c.parentElement;
            while (p && p !== headerRow && p !== cardContainer) {
                if (p.textContent.trim() === "") {
                    p.style.cssText = "display:none !important; height:0 !important; min-height:0 !important; margin:0 !important; padding:0 !important;";
                }
                p = p.parentElement;
            }
        });

        // 2. Trailing Returns ke upar ka khali blank gap hatayein
        const trailingHeading = allEls.find(el =>
            el.children.length === 0 && el.textContent.trim() === "Trailing Returns"
        );
        if (trailingHeading) {
            const trailingBox = trailingHeading.parentElement;
            if (trailingBox) {
                trailingBox.style.marginTop = "8px";
                trailingBox.style.paddingTop = "12px";

                let prev = trailingBox.previousElementSibling;
                while (prev && prev !== headerRow && prev.id !== "vw-nav-chart-box") {
                    if (!prev.querySelector("svg, input, button") && prev.textContent.trim() === "") {
                        prev.style.cssText = "display:none !important; height:0 !important; min-height:0 !important; margin:0 !important; padding:0 !important;";
                    }
                    prev = prev.previousElementSibling;
                }
            }
        }

        if (existingBox) return;

        const chartContainer = document.createElement("div");
        chartContainer.id = "vw-nav-chart-box";
        chartContainer.style.cssText = `
            width: 100%;
            flex: 0 0 100%;
            height: 255px;
            margin-top: 12px;
            margin-bottom: 6px;
            position: relative;
            background: #f8fafc;
            border-radius: 12px;
            padding: 12px 14px;
            border: 1px solid #cbd5e1;
            user-select: none;
            box-sizing: border-box;
            display: block;
        `;

        headerRow.appendChild(chartContainer);
    }

    function parseHistoryDateObj(dStr) {
        if (!dStr) return null;
        const norm = normalizeDate(dStr);
        const parts = norm.split("-");
        if (parts.length !== 3) return null;
        const dt = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        return isNaN(dt.getTime()) ? null : dt;
    }

    function findNavYearsAgo(history, years) {
        if (!history || history.length < 2) return null;
        const latestItem = history[history.length - 1];
        const latestDt = parseHistoryDateObj(latestItem.date);
        if (!latestDt) return null;

        const targetDt = new Date(latestDt);
        targetDt.setFullYear(targetDt.getFullYear() - years);
        const targetTime = targetDt.getTime();

        const firstDt = parseHistoryDateObj(history[0].date);
        if (!firstDt || firstDt.getTime() > targetTime + (15 * 86400000)) {
            return null;
        }

        let closest = history[0];
        let minDiff = Math.abs(firstDt.getTime() - targetTime);
        for (let i = 1; i < history.length; i++) {
            const dt = parseHistoryDateObj(history[i].date);
            if (!dt) continue;
            const diff = Math.abs(dt.getTime() - targetTime);
            if (diff <= minDiff) {
                minDiff = diff;
                closest = history[i];
            } else if (dt.getTime() > targetTime) {
                break;
            }
        }
        return closest && closest.nav > 0 ? closest.nav : null;
    }

    function updateMetricsFromHistory(history) {
        if (!history || history.length < 1) return;
        const latest = history[history.length - 1].nav;
        const prev = history.length > 1 ? history[history.length - 2].nav : latest;

        const lastYearSlice = history.slice(-252);
        const high52 = Math.max(...lastYearSlice.map(x => x.nav));
        const low52 = Math.min(...lastYearSlice.map(x => x.nav));

        const allEls = Array.from(document.querySelectorAll("div, p, span, strong, b, li, small"));

        const highLabel = allEls.find(el => el.children.length === 0 && el.textContent.trim() === "52-Week High");
        if (highLabel && highLabel.nextElementSibling) {
            highLabel.nextElementSibling.textContent = `₹${high52.toFixed(2)}`;
        }

        const lowLabel = allEls.find(el => el.children.length === 0 && el.textContent.trim() === "52-Week Low");
        if (lowLabel && lowLabel.nextElementSibling) {
            lowLabel.nextElementSibling.textContent = `₹${low52.toFixed(2)}`;
        }

        const diff = latest - prev;
        const pct = prev ? (diff / prev) * 100 : 0;
        const sign = diff >= 0 ? "+" : "";
        const changeEl = allEls.find(el => el.children.length === 0 && /\(\s*[+-]?\d+\.\d+%\s*\)/.test(el.textContent));
        if (changeEl) {
            changeEl.textContent = `${sign}₹${diff.toFixed(2)} (${sign}${pct.toFixed(2)}%)`;
            changeEl.style.color = diff >= 0 ? "#059669" : "#dc2626";
        }

        const calcExactCagr = (years) => {
            const pastNav = findNavYearsAgo(history, years);
            if (!pastNav || pastNav <= 0) return null;
            if (years === 1) return ((latest - pastNav) / pastNav) * 100;
            return (Math.pow(latest / pastNav, 1 / years) - 1) * 100;
        };

        const r1y = calcExactCagr(1);
        const r3y = calcExactCagr(3);
        const r5y = calcExactCagr(5);

        let rMax = null;
        const firstDt = parseHistoryDateObj(history[0].date);
        const lastDt = parseHistoryDateObj(history[history.length - 1].date);
        if (firstDt && lastDt && history[0].nav > 0) {
            const totalYears = (lastDt.getTime() - firstDt.getTime()) / (365.25 * 86400000);
            if (totalYears >= 1) {
                rMax = (Math.pow(latest / history[0].nav, 1 / totalYears) - 1) * 100;
            } else if (totalYears > 0.05) {
                rMax = ((latest - history[0].nav) / history[0].nav) * 100;
            }
        }

        const setReturnValue = (labelStr, val) => {
            const leafLbl = allEls.find(el => el.children.length === 0 && el.textContent.trim() === labelStr);
            let target = leafLbl ? leafLbl.nextElementSibling : null;

            if (!target) {
                const rowBox = allEls.find(el =>
                    el.children.length >= 1 &&
                    el.children.length <= 3 &&
                    el.textContent.trim().startsWith(labelStr)
                );
                if (rowBox) {
                    target = rowBox.querySelector("strong, b, span:last-child");
                }
            }

            if (target) {
                if (val === null || isNaN(val)) {
                    target.textContent = "N/A";
                    target.style.color = "#64748b";
                } else {
                    target.textContent = `${val >= 0 ? "+" : ""}${val.toFixed(1)}%`;
                    target.style.color = val >= 0 ? "#059669" : "#dc2626";
                }
            }
        };

        setReturnValue("1-Year Return", r1y);
        setReturnValue("3-Year CAGR", r3y);
        setReturnValue("5-Year CAGR", r5y);
        setReturnValue("Since Inception", rMax);

        // Benchmark Comparison Line (5-Year CAGR Priority + Rightmost Column Lock)
        let benchEl = document.querySelector("[data-vw-bench='1']");
        if (!benchEl) {
            benchEl = allEls.find(el =>
                el.children.length <= 2 &&
                (el.textContent.trim().startsWith("vs Nifty") || el.textContent.trim().startsWith("Benchmark:"))
            );
        }
        if (benchEl) {
            benchEl.setAttribute("data-vw-bench", "1");
            const nameLower = currentScheme ? currentScheme.n.toLowerCase() : "";
            let benchName = "Nifty 500 TRI";
            let benchRet = 15.8;

            if (nameLower.includes("liquid") || nameLower.includes("overnight") || nameLower.includes("money market")) {
                benchName = "CRISIL Liquid Debt Index";
                benchRet = 6.5;
            } else if (nameLower.includes("debt") || nameLower.includes("bond") || nameLower.includes("gilt") || nameLower.includes("short duration")) {
                benchName = "CRISIL Composite Bond TRI";
                benchRet = 7.2;
            } else if (nameLower.includes("hybrid") || nameLower.includes("balanced") || nameLower.includes("multi asset") || nameLower.includes("arbitrage")) {
                benchName = "CRISIL Hybrid 35+65 TRI";
                benchRet = 12.6;
            } else if (nameLower.includes("mid cap") || nameLower.includes("midcap")) {
                benchName = "Nifty Midcap 150 TRI";
                benchRet = 21.2;
            } else if (nameLower.includes("small cap") || nameLower.includes("smallcap")) {
                benchName = "Nifty Smallcap 250 TRI";
                benchRet = 21.8;
            }

            let compareRet = null;
            let periodTag = "5Y";
            if (r5y !== null && !isNaN(r5y)) {
                compareRet = r5y;
                periodTag = "5Y";
            } else if (r3y !== null && !isNaN(r3y)) {
                compareRet = r3y;
                periodTag = "3Y";
            } else if (r1y !== null && !isNaN(r1y)) {
                compareRet = r1y;
                periodTag = "1Y";
            }

            if (compareRet !== null) {
                const alpha = compareRet - benchRet;
                const statusWord = alpha >= 0 ? "Outperformed by" : "Trailed by";
                const statusColor = alpha >= 0 ? "#059669" : "#dc2626";
                benchEl.innerHTML = `vs ${benchName} (${periodTag}): <strong>+${benchRet.toFixed(1)}%</strong> <span style="color:${statusColor}; font-weight:600;">(${statusWord} ${alpha >= 0 ? "+" : ""}${alpha.toFixed(1)}%)</span>`;
            } else {
                benchEl.innerHTML = `Benchmark: <strong>${benchName}</strong>`;
            }
        }

        if (currentScheme) {
            updateRealSchemeBadges(currentScheme, history);
            fetchAndUpdateFundOverviewOnline(currentScheme, history);
        }
    }

    function drawNavChart(period) {
        activePeriod = period;
        ensureChartContainer();
        const chartContainer = document.getElementById("vw-nav-chart-box");
        if (!chartContainer || currentHistoryData.length === 0) return;

        const daysMap = { "1M": 22, "3M": 66, "6M": 130, "1Y": 252, "3Y": 756, "5Y": 1260, "MAX": currentHistoryData.length };
        const count = daysMap[period] || 252;
        let slice = currentHistoryData.slice(-count);

        if (slice.length === 1) {
            slice = [slice[0], slice[0]];
        }

        if (slice.length > 180) {
            const step = Math.ceil(slice.length / 180);
            slice = slice.filter((_, i) => i % step === 0 || i === slice.length - 1);
        }

        const minNav = Math.min(...slice.map(d => d.nav));
        const maxNav = Math.max(...slice.map(d => d.nav));
        const range = (maxNav - minNav) || 1;
        const isPositive = slice[slice.length - 1].nav >= slice[0].nav;
        const strokeColor = isPositive ? "#0f766e" : "#dc2626";
        const fillColor = isPositive ? "rgba(15, 118, 110, 0.14)" : "rgba(220, 38, 38, 0.14)";

        const w = 800, h = 200, padX = 8, padY = 18;
        const coords = slice.map((d, i) => {
            const x = padX + (i / (slice.length - 1 || 1)) * (w - padX * 2);
            const y = (h - padY) - ((d.nav - minNav) / range) * (h - padY * 2);
            return { x, y, date: d.date, nav: d.nav };
        });

        const polylinePoints = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
        const areaPoints = `${padX},${h - padY} ${polylinePoints} ${w - padX},${h - padY}`;
        const startItem = slice[0];
        const endItem = slice[slice.length - 1];

        chartContainer.innerHTML = `
            <div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b; margin-bottom:6px;">
                <span>${startItem.date} (₹${startItem.nav.toFixed(2)})</span>
                <span style="font-weight:700; color:${strokeColor};">${period} High: ₹${maxNav.toFixed(2)} | Low: ₹${minNav.toFixed(2)}</span>
                <span>${endItem.date} (₹${endItem.nav.toFixed(2)})</span>
            </div>
            <div id="vw-svg-wrapper" style="position:relative; width:100%; height:200px; cursor:crosshair;">
                <svg id="vw-chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%; height:100%; display:block; overflow:visible;">
                    <polygon points="${areaPoints}" fill="${fillColor}" />
                    <polyline fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polylinePoints}" />
                    <line id="vw-hover-line" x1="0" y1="${padY}" x2="0" y2="${h - padY}" stroke="#64748b" stroke-width="1.5" stroke-dasharray="4 3" style="display:none;" />
                    <circle id="vw-hover-dot" cx="0" cy="0" r="5" fill="${strokeColor}" stroke="#ffffff" stroke-width="2" style="display:none;" />
                </svg>
                <div id="vw-chart-tooltip" style="
                    position: absolute;
                    top: 6px;
                    left: 0;
                    background: #0f172a;
                    color: #ffffff;
                    padding: 6px 10px;
                    border-radius: 8px;
                    font-size: 12px;
                    line-height: 1.35;
                    pointer-events: none;
                    box-shadow: 0 6px 16px rgba(15, 23, 42, 0.25);
                    display: none;
                    white-space: nowrap;
                    z-index: 20;
                "></div>
            </div>
        `;

        const wrapper = document.getElementById("vw-svg-wrapper");
        const hoverLine = document.getElementById("vw-hover-line");
        const hoverDot = document.getElementById("vw-hover-dot");
        const tooltip = document.getElementById("vw-chart-tooltip");

        function handlePointerMove(clientX) {
            const rect = wrapper.getBoundingClientRect();
            const relX = Math.max(0, Math.min(clientX - rect.left, rect.width));
            const ratio = relX / (rect.width || 1);
            const idx = Math.min(coords.length - 1, Math.max(0, Math.round(ratio * (coords.length - 1))));
            const pt = coords[idx];

            hoverLine.setAttribute("x1", pt.x);
            hoverLine.setAttribute("x2", pt.x);
            hoverLine.style.display = "block";

            hoverDot.setAttribute("cx", pt.x);
            hoverDot.setAttribute("cy", pt.y);
            hoverDot.style.display = "block";

            tooltip.innerHTML = `
                <div style="color:#94a3b8; font-size:10px;">${pt.date}</div>
                <div style="font-weight:700; font-size:13px; color:#38bdf8;">NAV: ₹${pt.nav.toFixed(2)}</div>
            `;
            tooltip.style.display = "block";

            const tipWidth = tooltip.offsetWidth || 110;
            let tipLeft = relX + 12;
            if (tipLeft + tipWidth > rect.width) {
                tipLeft = relX - tipWidth - 12;
            }
            tooltip.style.left = `${Math.max(4, tipLeft)}px`;
        }

        function hideHover() {
            hoverLine.style.display = "none";
            hoverDot.style.display = "none";
            tooltip.style.display = "none";
        }

        wrapper.addEventListener("mousemove", (e) => handlePointerMove(e.clientX));
        wrapper.addEventListener("mouseleave", hideHover);
        wrapper.addEventListener("touchmove", (e) => {
            if (e.touches && e.touches[0]) handlePointerMove(e.touches[0].clientX);
        }, { passive: true });
        wrapper.addEventListener("touchend", hideHover);
    }

    function setupChartButtons() {
        const periods = ["1M", "3M", "6M", "1Y", "3Y", "5Y", "MAX"];
        const buttons = Array.from(document.querySelectorAll("button, span, a")).filter(el =>
            el.children.length === 0 && periods.includes(el.textContent.trim())
        );

        buttons.forEach(btn => {
            btn.style.cursor = "pointer";
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                const selectedPeriod = btn.textContent.trim();
                buttons.forEach(b => {
                    b.style.background = "";
                    b.style.color = "";
                });
                btn.style.background = "#0f766e";
                btn.style.color = "#ffffff";
                drawNavChart(selectedPeriod);
            });
        });
    }

    function getOrCreateSearchInput() {
        let input = Array.from(document.querySelectorAll("input")).find(inp =>
            (inp.placeholder && (
                inp.placeholder.toLowerCase().includes("amfi") ||
                inp.placeholder.toLowerCase().includes("fund") ||
                inp.placeholder.toLowerCase().includes("search")
            )) ||
            (inp.id && inp.id.toLowerCase().includes("search"))
        );

        if (!input) {
            const triggerEl = Array.from(document.querySelectorAll("button, div, span")).find(el =>
                el.children.length === 0 && el.textContent.includes("Click to search live AMFI")
            );
            if (triggerEl) {
                input = document.createElement("input");
                input.type = "text";
                input.id = "vw-live-search-input";
                input.style.cssText = "width:100%;padding:12px 16px;font-size:14px;border:2px solid #0f766e;border-radius:10px;outline:none;background:#ffffff;color:#0f172a;";
                triggerEl.replaceWith(input);
            }
        }
        return input;
    }

    function updateStatusBadge(messageText) {
        const searchInput = getOrCreateSearchInput();
        if (!searchInput) return;

        let badge = document.getElementById("vw-live-status-text");
        if (!badge) {
            badge = document.createElement("div");
            badge.id = "vw-live-status-text";
            badge.style.cssText = "font-size: 13px; margin-top: 8px; margin-bottom: 8px; font-weight: 600;";
            searchInput.parentNode.insertAdjacentElement("afterend", badge);
        }
        badge.textContent = messageText;
        badge.style.color = messageText.startsWith("✓") ? "#059669" : "#d97706";
    }

    function setupLiveSearch() {
        const searchInput = getOrCreateSearchInput();
        if (!searchInput) return;

        searchInput.placeholder = "Type Regular fund name (e.g., HDFC Flexi Cap, Parag Parikh)...";

        let dropdown = document.getElementById("vw-live-nav-dropdown");
        if (!dropdown) {
            dropdown = document.createElement("div");
            dropdown.id = "vw-live-nav-dropdown";
            dropdown.style.cssText = "position:absolute;left:0;top:100%;z-index:99999;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 12px 28px rgba(0,0,0,0.18);max-height:340px;overflow-y:auto;width:100%;display:none;margin-top:4px;";
            searchInput.parentNode.style.position = "relative";
            searchInput.parentNode.appendChild(dropdown);
        }

        searchInput.addEventListener("input", function () {
            const query = this.value.toLowerCase().trim();
            if (query.length < 2) {
                dropdown.style.display = "none";
                return;
            }

            const words = query.split(/\s+/);
            const matches = vijoraNavCache.filter(item => {
                const name = item.n.toLowerCase();
                return words.every(w => name.includes(w)) || String(item.c) === query;
            }).slice(0, 25);

            dropdown.innerHTML = matches.length === 0
                ? `<div style="padding:12px; color:#64748b; font-size:13px;">Koi Regular scheme nahi mili...</div>`
                : matches.map(item => `
                    <div class="vw-nav-option" data-code="${item.c}" style="padding:10px 14px;border-bottom:1px solid #f1f5f9;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#1e293b;">
                        <span style="font-weight:500;padding-right:10px;">${item.n}</span>
                        <span style="font-weight:700;color:#0f766e;white-space:nowrap;">₹${Number(item.v).toFixed(2)}</span>
                    </div>
                `).join("");

            dropdown.style.display = "block";

            dropdown.querySelectorAll(".vw-nav-option").forEach(el => {
                el.addEventListener("mouseenter", () => el.style.background = "#f1f5f9");
                el.addEventListener("mouseleave", () => el.style.background = "#ffffff");
                el.addEventListener("click", () => {
                    const code = el.getAttribute("data-code");
                    const selected = vijoraNavCache.find(x => String(x.c) === String(code));
                    if (selected) {
                        searchInput.value = selected.n;
                        updateLiveNavDisplay(selected);
                    }
                    dropdown.style.display = "none";
                });
            });
        });

        document.addEventListener("click", (e) => {
            if (!searchInput.contains(e.target) && !dropdown.contains(e.target)) {
                dropdown.style.display = "none";
            }
        });
    }

    function setupQuickChips() {
        const chipMap = {
            "parag parikh": "122640",
            "hdfc flexi": "101762",
            "axis midcap": "114564",
            "sbi small": "125494",
            "icici prudential balanced": "104685",
            "mirae asset elss": "135784"
        };

        document.querySelectorAll("button, span, a, div").forEach(el => {
            if (el.children.length === 0 && el.textContent) {
                const txt = el.textContent.toLowerCase().trim();
                for (const [key, code] of Object.entries(chipMap)) {
                    if (txt.startsWith(key)) {
                        el.style.cursor = "pointer";
                        el.addEventListener("click", (e) => {
                            e.stopPropagation();
                            const found = vijoraNavCache.find(item => String(item.c) === code);
                            if (found) updateLiveNavDisplay(found);
                        });
                    }
                }
            }
        });
    }

    // =========================================================================
    // RESET MUTUAL FUND TAB WHEN RETURNING FROM OTHER PAGES/TABS
    // =========================================================================
    function resetMutualFundExplorer() {
        const explorerGrid = document.querySelector(".mf-explorer-grid");
        if (explorerGrid) {
            explorerGrid.style.display = "none";
        }

        const promptBox = document.getElementById("vwSelectFundPrompt");
        if (promptBox) {
            promptBox.style.display = "block";
        }

        document.querySelectorAll("#mfQuickChips .chip, .chip").forEach(c => {
            c.classList.remove("active");
        });

        const searchInput = getOrCreateSearchInput();
        if (searchInput) {
            searchInput.value = "";
        }
    }

    document.addEventListener("click", (e) => {
        const navTrigger = e.target.closest("[data-nav], #mainNav a, .nav-link, .tab-btn");
        if (navTrigger) {
            setTimeout(() => {
                const mfView = document.getElementById("view-mutual-funds");
                if (mfView && mfView.classList.contains("active") && !e.target.closest(".clickable-row")) {
                    resetMutualFundExplorer();
                }
            }, 50);
        }
    });
  
    function detectCategoryFromName(name) {
        const n = name.toLowerCase();
        if (n.includes("flexi cap") || n.includes("flexicap")) return "Equity: Flexi Cap";
        if (n.includes("large & mid") || n.includes("large and mid")) return "Equity: Large & Mid Cap";
        if (n.includes("large cap") || n.includes("largecap") || n.includes("bluechip")) return "Equity: Large Cap";
        if (n.includes("mid cap") || n.includes("midcap")) return "Equity: Mid Cap";
        if (n.includes("small cap") || n.includes("smallcap")) return "Equity: Small Cap";
        if (n.includes("multi cap") || n.includes("multicap")) return "Equity: Multi Cap";
        if (n.includes("elss") || n.includes("tax saver")) return "Equity: ELSS Tax Saver";
        if (n.includes("value") || n.includes("contra")) return "Equity: Value / Contra";
        if (n.includes("focused")) return "Equity: Focused";
        if (n.includes("balanced advantage") || n.includes("dynamic asset")) return "Hybrid: Balanced Advantage";
        if (n.includes("aggressive hybrid")) return "Hybrid: Aggressive Hybrid";
        if (n.includes("multi asset")) return "Hybrid: Multi Asset";
        if (n.includes("arbitrage")) return "Hybrid: Arbitrage";
        if (n.includes("liquid")) return "Debt: Liquid Fund";
        if (n.includes("overnight")) return "Debt: Overnight Fund";
        if (n.includes("short term") || n.includes("short duration")) return "Debt: Short Duration";
        if (n.includes("corporate bond")) return "Debt: Corporate Bond";
        if (n.includes("gilt")) return "Debt: Gilt Fund";
        if (n.includes("index") || n.includes("nifty") || n.includes("sensex")) return "Index Fund / Passive";
        return "AMFI Regular Scheme";
    }

    function updateRealSchemeBadges(scheme, history = []) {
        const allEls = Array.from(document.querySelectorAll("span, div, small, p"));

        const catEl = allEls.find(el =>
            el.children.length === 0 && (
                el.textContent.includes("Equity:") ||
                el.dataset.vwBadge === "category"
            )
        );
        if (catEl) {
            catEl.dataset.vwBadge = "category";
            catEl.textContent = detectCategoryFromName(scheme.n);
        }

        const amcEl = allEls.find(el =>
            el.children.length === 0 && (
                el.textContent.includes("5-Star") ||
                el.dataset.vwBadge === "amc"
            )
        );
        if (amcEl) {
            amcEl.dataset.vwBadge = "amc";
            const amcName = detectAmcName(scheme.n);
            amcEl.textContent = `🏛 ${amcName}`;
        }

        const incEl = allEls.find(el =>
            el.children.length === 0 && (
                el.textContent.includes("AUM:") ||
                el.dataset.vwBadge === "inception"
            )
        );
        if (incEl) {
            incEl.dataset.vwBadge = "inception";
            const startDate = history.length > 0 ? history[0].date : "AMFI Verified";
            incEl.textContent = `📅 Since: ${startDate}`;
        }

        const codeEl = allEls.find(el =>
            el.children.length === 0 && (
                el.textContent.includes("Min SIP:") ||
                el.dataset.vwBadge === "code"
            )
        );
        if (codeEl) {
            codeEl.dataset.vwBadge = "code";
            codeEl.textContent = `✓ AMFI Code: ${scheme.c} • Regular`;
        }
    }

    // --- ULTRA-FAST ONLINE KUVERA FUND OVERVIEW LOADER (24H Cache + 3.5s Timeout) ---
    function cleanFundMatchKey(name) {
        return String(name || "")
            .toLowerCase()
            .replace(/\s*-\s*(regular|direct)\s*plan.*/g, "")
            .replace(/\s*-\s*(growth|idcw|dividend|bonus).*/g, "")
            .replace(/[^a-z0-9]/g, "");
    }

    function detectAmcName(schemeName) {
        const n = schemeName.toLowerCase();
        if (n.startsWith("parag parikh") || n.startsWith("ppfas")) return "PPFAS Mutual Fund";
        if (n.startsWith("icici prudential")) return "ICICI Prudential Mutual Fund";
        if (n.startsWith("aditya birla")) return "Aditya Birla Sun Life Mutual Fund";
        if (n.startsWith("mirae asset")) return "Mirae Asset Mutual Fund";
        if (n.startsWith("nippon india")) return "Nippon India Mutual Fund";
        if (n.startsWith("kotak")) return "Kotak Mahindra Mutual Fund";
        if (n.startsWith("franklin")) return "Franklin Templeton Mutual Fund";
        if (n.startsWith("motilal oswal")) return "Motilal Oswal Mutual Fund";
        if (n.startsWith("canara robeco")) return "Canara Robeco Mutual Fund";
        if (n.startsWith("edelweiss")) return "Edelweiss Mutual Fund";
        if (n.startsWith("bandhan")) return "Bandhan Mutual Fund";
        if (n.startsWith("quant")) return "quant Mutual Fund";
        if (n.startsWith("tata")) return "Tata Mutual Fund";
        if (n.startsWith("dsp")) return "DSP Mutual Fund";
        if (n.startsWith("uti")) return "UTI Mutual Fund";
        if (n.startsWith("sbi")) return "SBI Mutual Fund";
        if (n.startsWith("hdfc")) return "HDFC Mutual Fund";
        if (n.startsWith("axis")) return "Axis Mutual Fund";
        return schemeName.split(" ")[0] + " Mutual Fund";
    }

    function calcLocalSharpeAndVol(history) {
        if (!Array.isArray(history) || history.length < 60) return { sharpe: null, vol: null };
        const recent = history.slice(-756);
        const rets = [];
        for (let i = 1; i < recent.length; i++) {
            if (recent[i - 1].nav > 0) {
                rets.push((recent[i].nav - recent[i - 1].nav) / recent[i - 1].nav);
            }
        }
        if (rets.length < 30) return { sharpe: null, vol: null };
        const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
        const variance = rets.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / rets.length;
        const annVol = Math.sqrt(variance * 252) * 100;
        const years = recent.length / 252;
        const cagr = (Math.pow(recent[recent.length - 1].nav / recent[0].nav, 1 / years) - 1) * 100;
        const sharpe = annVol > 0 ? ((cagr - 6.5) / annVol) : null;
        return { sharpe, vol: annVol };
    }

    async function fetchWithTimeout(url, ms = 3500) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        try {
            const res = await fetch(url, { signal: controller.signal });
            clearTimeout(timer);
            return res;
        } catch (e) {
            clearTimeout(timer);
            throw e;
        }
    }

    async function getKuveraDirectoryMap() {
        if (kuveraMapCache) return kuveraMapCache;

        try {
            const saved = localStorage.getItem("vw_kuvera_dir_v1");
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && parsed.ts && (Date.now() - parsed.ts < 86400000) && parsed.map) {
                    kuveraMapCache = parsed.map;
                    return kuveraMapCache;
                }
            }
        } catch (e) {}

        if (kuveraMapPromise) return kuveraMapPromise;

        const listEndpoints = [
            KUVERA_API_BASE + "list.json",
            CORS_PROXY + encodeURIComponent(KUVERA_API_BASE + "list.json")
        ];

        kuveraMapPromise = (async () => {
            for (const url of listEndpoints) {
                try {
                    const res = await fetchWithTimeout(url, 4500);
                    if (!res.ok) continue;
                    const data = await res.json();
                    const map = {};

                    const walk = (node) => {
                        if (Array.isArray(node)) {
                            node.forEach(item => {
                                if (item && item.name && item.code) {
                                    map[cleanFundMatchKey(item.name)] = item.code;
                                }
                            });
                        } else if (node && typeof node === "object") {
                            Object.values(node).forEach(walk);
                        }
                    };
                    walk(data);

                    if (Object.keys(map).length > 100) {
                        kuveraMapCache = map;
                        try {
                            localStorage.setItem("vw_kuvera_dir_v1", JSON.stringify({ ts: Date.now(), map }));
                        } catch (e) {}
                        return map;
                    }
                } catch (e) {}
            }
            return null;
        })();

        return kuveraMapPromise;
    }

    function applyOverviewToDom(dataObj) {
        const allEls = Array.from(document.querySelectorAll("div, p, li, span, td, th"));
        const setField = (labelTxt, valTxt) => {
            if (!valTxt) return;
            const leafLbl = allEls.find(el => el.children.length === 0 && el.textContent.trim() === labelTxt);
            if (leafLbl && leafLbl.nextElementSibling) {
                leafLbl.nextElementSibling.textContent = valTxt;
                return;
            }
            const rowContainer = allEls.find(el =>
                el.children.length >= 1 &&
                el.children.length <= 3 &&
                el.textContent.trim().startsWith(labelTxt)
            );
            if (rowContainer) {
                const valEl = rowContainer.querySelector("strong, b, span:last-child");
                if (valEl && valEl.textContent.trim() !== labelTxt) {
                    valEl.textContent = valTxt;
                }
            }
        };

        setField("Fund House", dataObj.amc);
        setField("Scheme Type", dataObj.type);
        setField("Exit Load", dataObj.exit);
        setField("Sharpe Ratio", dataObj.riskLine);
    }

    async function fetchAndUpdateFundOverviewOnline(scheme, history = []) {
        const codeStr = String(scheme.c);
        const nameLower = scheme.n.toLowerCase();

        if (overviewMemoryCache[codeStr]) {
            applyOverviewToDom(overviewMemoryCache[codeStr]);
            return;
        }

        const defaultAmc = detectAmcName(scheme.n);
        const defaultType = nameLower.includes("close ended") ? "Close Ended Schemes" : "Open Ended Schemes";
        let defaultExit = "1.0% (within 365 days)";
        if (codeStr === "122640" || nameLower.includes("parag parikh flexi")) defaultExit = "2.0% (within 365 days)";
        else if (nameLower.includes("elss") || nameLower.includes("tax saver")) defaultExit = "Nil (3-Year Lock-in)";
        else if (nameLower.includes("liquid") || nameLower.includes("overnight")) defaultExit = "Nil / Graded (7 days)";
        else if (nameLower.includes("arbitrage")) defaultExit = "0.25% (within 15-30 days)";

        const localStats = calcLocalSharpeAndVol(history);
        const defaultSharpeStr = localStats.sharpe !== null ? localStats.sharpe.toFixed(2) : "N/A";
        const defaultVolStr = localStats.vol !== null ? `Vol: ${localStats.vol.toFixed(1)}%` : "Beta: N/A";

        const instantObj = {
            amc: defaultAmc,
            type: defaultType,
            exit: defaultExit,
            riskLine: `${defaultSharpeStr}   ${defaultVolStr}`
        };
        applyOverviewToDom(instantObj);

        try {
            const dirMap = await getKuveraDirectoryMap();
            const kCode = dirMap ? dirMap[cleanFundMatchKey(scheme.n)] : null;
            if (!kCode) {
                overviewMemoryCache[codeStr] = instantObj;
                return;
            }

            const targetKuveraUrl = KUVERA_API_BASE + kCode + ".json";
            const detailUrls = [
                targetKuveraUrl,
                CAPTNEMO_BASE + kCode,
                CORS_PROXY + encodeURIComponent(targetKuveraUrl)
            ];

            for (const dUrl of detailUrls) {
                try {
                    const res = await fetchWithTimeout(dUrl, 3500);
                    if (!res.ok) continue;
                    const raw = await res.json();
                    const info = Array.isArray(raw) ? raw[0] : raw;

                    if (info && typeof info === "object") {
                        const finalAmc = info.fund_house || defaultAmc;
                        const finalType = info.scheme_type || defaultType;
                        let finalExit = info.exit_load || defaultExit;
                        if (finalExit.length > 48) finalExit = finalExit.slice(0, 45).trim() + "...";

                        const sharpeVal = localStats.sharpe !== null
                            ? localStats.sharpe.toFixed(2)
                            : (info.sharpe_ratio !== null && info.sharpe_ratio !== undefined ? Number(info.sharpe_ratio).toFixed(2) : "N/A");

                        const betaVal = (info.beta !== null && info.beta !== undefined && !isNaN(Number(info.beta)))
                            ? `Beta: ${Number(info.beta).toFixed(2)}`
                            : defaultVolStr;

                        const onlineObj = {
                            amc: finalAmc,
                            type: finalType,
                            exit: finalExit,
                            riskLine: `${sharpeVal}   ${betaVal}`
                        };
                        overviewMemoryCache[codeStr] = onlineObj;
                        if (currentScheme && String(currentScheme.c) === codeStr) {
                            applyOverviewToDom(onlineObj);
                        }
                        return;
                    }
                } catch (e) {}
            }
        } catch (e) {}
    }

          function updateLiveNavDisplay(scheme) {
        const promptBox = document.getElementById("vwSelectFundPrompt");
        if (promptBox) promptBox.style.display = "none";
        const explorerGrid = document.querySelector(".mf-explorer-grid");
        if (explorerGrid) explorerGrid.style.removeProperty("display");

        currentScheme = scheme;
        const formattedNav = `₹${Number(scheme.v).toFixed(2)}`;


        const headings = Array.from(document.querySelectorAll("h3"));
        const fundTitle = headings.find(h =>
            h.textContent.includes("Fund") || h.textContent.includes("Plan") || h.id.toLowerCase().includes("fund")
        );
        if (fundTitle) fundTitle.textContent = scheme.n;

        // Main NAV Price Box ko hamesha ke liye lock karein taaki kabhi miss na ho
        let navPriceEl = document.querySelector("[data-vw-main-nav='1']");
        if (!navPriceEl) {
            const allElements = Array.from(document.querySelectorAll("*"));
            const latestLabel = allElements.find(el => el.children.length === 0 && el.textContent.trim() === "Latest NAV:");
            if (latestLabel && latestLabel.parentElement) {
                navPriceEl = Array.from(latestLabel.parentElement.querySelectorAll("*")).find(
                    el => el.children.length === 0 && /^₹\s*\d+(\.\d+)?/.test(el.textContent.trim())
                );
            }
            if (!navPriceEl) {
                navPriceEl = allElements.find(el =>
                    el.children.length === 0 &&
                    /^₹\s*\d+(\.\d+)?/.test(el.textContent.trim()) &&
                    !el.textContent.includes("Cr") &&
                    !el.textContent.includes(",") &&
                    !el.textContent.includes("NAV")
                );
            }
            if (navPriceEl) navPriceEl.setAttribute("data-vw-main-nav", "1");
        }
        if (navPriceEl) navPriceEl.textContent = formattedNav;

        const allEls = Array.from(document.querySelectorAll("*"));
        const feedBadge = allEls.find(el =>
            el.children.length === 0 && el.textContent.includes("Live AMFI Feed")
        );
        if (feedBadge && scheme.d) feedBadge.textContent = `• Live AMFI Feed (${scheme.d})`;

        updateRealSchemeBadges(scheme, currentHistoryData);
        fetchAndUpdateFundOverviewOnline(scheme, currentHistoryData);
        fetchAndRenderLocalChart(scheme.c);

       // 👇 BAS YEH EK LINE ADD KAREIN:
        if (typeof window.vwRenderCategoryPeers === "function") {
            window.vwRenderCategoryPeers(scheme, vijoraNavCache, historyMemoryCache, updateLiveNavDisplay);
        }
      }

    
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            ensureChartContainer();
            setupLiveSearch();
            setupQuickChips();
            setupChartButtons();
            loadVijoraMasterNav();
        });
    } else {
        ensureChartContainer();
        setupLiveSearch();
        setupQuickChips();
        setupChartButtons();
        loadVijoraMasterNav();
    }
})();

// =========================================================================
// AUTO-CLEAR LIVE MF SEARCH BOX ON CLICK OR AFTER SCHEME SELECTION
// =========================================================================
(function enableAutoClearLiveSearch() {
  function attachAutoClear() {
    const searchInputs = Array.from(document.querySelectorAll("input[type='text'], input[type='search'], input:not([type])")).filter(inp => {
      const ph = (inp.placeholder || "").toLowerCase();
      return ph.includes("search") || ph.includes("amfi") || ph.includes("fund") || inp.id.toLowerCase().includes("search");
    });

    searchInputs.forEach(inp => {
      if (inp.dataset.vwAutoClearAttached === "1") return;
      inp.dataset.vwAutoClearAttached = "1";

      // 1. Jaise hi user search box par click kare, purana text turant clear ho jaye
      inp.addEventListener("focus", function () {
        if (this.value && this.value.trim().length > 0) {
          this.value = "";
          this.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });

      inp.addEventListener("click", function () {
        if (this.value && this.value.trim().length > 0) {
          this.value = "";
          this.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
    });
  }

  // 2. Jab bhi dropdown se koi fund select ho, 150ms baad search box ko blank kar dein
  document.addEventListener("click", function (e) {
    const clickedItem = e.target.closest("div, li, a");
    if (!clickedItem) return;
    const txt = (clickedItem.textContent || "").toLowerCase();
    if (txt.includes("regular plan") && txt.includes("₹")) {
      setTimeout(() => {
        document.querySelectorAll("input[data-vw-auto-clear-attached='1']").forEach(inp => {
          inp.value = "";
        });
      }, 150);
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attachAutoClear);
  } else {
    attachAutoClear();
  }
  setTimeout(attachAutoClear, 1000);
})();

// =========================================================================
// VIJORA WEALTH: LOCAL CLOUD CATEGORY PEERS COMPARISON ENGINE
// =========================================================================
(function () {
    const CURATED_PEER_CODES = {
        "Flexi Cap": [122640, 101762, 112090, 150347, 100520, 103166, 148989, 100669, 103215, 101922],
        "Large Cap": [108466, 106235, 103504, 102000, 107578, 112277, 103174, 113221, 100651, 114458],
        "Mid Cap": [101539, 105758, 104908, 100377, 147621, 114564, 102941, 140225, 147479, 104481],
        "Small Cap": [113177, 125494, 130502, 100177, 147944, 154785, 125350, 105989, 145139, 102875],
        "Large & Mid Cap": [112932, 103024, 108597, 154957, 103234, 100349, 130496, 102920, 103819, 147701],
        "Multi Cap": [149305, 101161, 149182, 149886, 149366, 101228, 149382, 141224, 148918, 100631],
        "ELSS": [135784, 111638, 112323, 100175, 105628, 104772, 101979, 103196, 107745, 100354],
        "Balanced Advantage": [139870, 100119, 104685, 149132, 144333, 112117, 131666, 102846, 146007, 131357]
    };

    const MONTHS = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };

    function normDate(dStr) {
        const parts = String(dStr || "").trim().split("-");
        if (parts.length !== 3) return "";
        const dd = parts[0].padStart(2, "0");
        const mm = MONTHS[parts[1].toLowerCase()] || parts[1].padStart(2, "0");
        return `${parts[2]}-${mm}-${dd}`;
    }

    function calcCAGRFromLocal(cleanedArr, years) {
        if (!cleanedArr || cleanedArr.length < 2) return null;
        const latest = cleanedArr[cleanedArr.length - 1];
        const latestDt = new Date(normDate(latest.date));
        if (isNaN(latestDt.getTime())) return null;

        const targetDt = new Date(latestDt);
        targetDt.setFullYear(targetDt.getFullYear() - years);
        const targetTime = targetDt.getTime();

        const firstDt = new Date(normDate(cleanedArr[0].date));
        if (isNaN(firstDt.getTime()) || firstDt.getTime() > targetTime + (15 * 86400000)) return null;

        let closest = cleanedArr[0];
        let minDiff = Math.abs(firstDt.getTime() - targetTime);
        for (let i = 1; i < cleanedArr.length; i++) {
            const dt = new Date(normDate(cleanedArr[i].date));
            if (isNaN(dt.getTime())) continue;
            const diff = Math.abs(dt.getTime() - targetTime);
            if (diff <= minDiff) {
                minDiff = diff;
                closest = cleanedArr[i];
            } else if (dt.getTime() > targetTime) {
                break;
            }
        }
        if (!closest || closest.nav <= 0) return null;
        if (years === 1) return ((latest.nav - closest.nav) / closest.nav) * 100;
        return (Math.pow(latest.nav / closest.nav, 1 / years) - 1) * 100;
    }

    async function getPeerHistory(codeStr, memoryCache) {
        if (memoryCache[codeStr] && memoryCache[codeStr].length > 5) {
            return memoryCache[codeStr];
        }
        const bases = [
            "./history/",
            "https://githubusercontent.com"
        ];
        for (const base of bases) {
            try {
                const res = await fetch(`${base}${codeStr}.json`);
                if (!res.ok) continue;
                const raw = await res.json();
                if (Array.isArray(raw) && raw.length > 5) {
                    const cleaned = raw.map(p => ({ date: p[0], nav: parseFloat(p[1]) })).filter(x => !isNaN(x.nav) && x.nav > 0);
                    memoryCache[codeStr] = cleaned;
                    return cleaned;
                }
            } catch (e) {}
        }
        return null;
    }

    function detectPeers(schemeName, navCache) {
        const n = schemeName.toLowerCase();
        if (n.includes("flexi cap") || n.includes("flexicap")) return { label: "Equity: Flexi Cap", codes: CURATED_PEER_CODES["Flexi Cap"] };
        if (n.includes("large & mid") || n.includes("large and mid")) return { label: "Equity: Large & Mid Cap", codes: CURATED_PEER_CODES["Large & Mid Cap"] };
        if (n.includes("large cap") || n.includes("bluechip") || n.includes("top 100")) return { label: "Equity: Large Cap", codes: CURATED_PEER_CODES["Large Cap"] };
        if (n.includes("mid cap") || n.includes("midcap") || n.includes("emerging equity")) return { label: "Equity: Mid Cap", codes: CURATED_PEER_CODES["Mid Cap"] };
        if (n.includes("small cap") || n.includes("smallcap")) return { label: "Equity: Small Cap", codes: CURATED_PEER_CODES["Small Cap"] };
        if (n.includes("multi cap") || n.includes("multicap")) return { label: "Equity: Multi Cap", codes: CURATED_PEER_CODES["Multi Cap"] };
        if (n.includes("elss") || n.includes("tax saver") || n.includes("long term equity")) return { label: "Equity: ELSS Tax Saver", codes: CURATED_PEER_CODES["ELSS"] };
        if (n.includes("balanced advantage") || n.includes("dynamic asset")) return { label: "Hybrid: Balanced Advantage", codes: CURATED_PEER_CODES["Balanced Advantage"] };

        // Dynamic search across all 40+ AMCs in nav_data.json for other categories
        const keywords = ["defence", "pharma", "healthcare", "banking", "technology", "digital", "infrastructure", "psu", "consumption", "gold", "silver", "liquid", "overnight", "arbitrage", "nifty 50", "next 50", "contra", "value", "dividend yield", "focused", "multi asset", "aggressive hybrid"];
        const matched = keywords.find(k => n.includes(k));
        if (matched && Array.isArray(navCache)) {
            const seenAmcs = new Set();
            const codes = [];
            for (const item of navCache) {
                const sName = item.n.toLowerCase();
                if (sName.includes(matched) && sName.includes("growth") && !sName.includes("direct") && !sName.includes("idcw")) {
                    const amc = sName.split(" ")[0];
                    if (!seenAmcs.has(amc)) {
                        seenAmcs.add(amc);
                        codes.push(Number(item.c));
                    }
                }
                if (codes.length >= 5) break;
            }
            if (codes.length > 1) return { label: `${matched.toUpperCase()} Peers`, codes };
        }
        return null;
    }

    window.vwRenderCategoryPeers = async function (selectedScheme, navCache, memoryCache, selectCallback) {
        const explorerGrid = document.querySelector(".mf-explorer-grid");
        if (!explorerGrid) return;

        let peerBox = document.getElementById("vw-peer-comparison-box");
        if (!peerBox) {
            peerBox = document.createElement("div");
            peerBox.id = "vw-peer-comparison-box";
            explorerGrid.insertAdjacentElement("afterend", peerBox);
        }

        const peerInfo = detectPeers(selectedScheme.n, navCache);
        if (!peerInfo) {
            peerBox.style.display = "none";
            return;
        }

        peerBox.style.display = "block";
        peerBox.innerHTML = `
            <div class="vw-peer-card">
                <div class="vw-peer-header">
                    <h4>⚖ Category Peers Comparison (Regular Plan - Growth)</h4>
                    <span class="vw-peer-badge">${peerInfo.label}</span>
                </div>
                <div class="vw-peer-table-wrap">
                    <table class="vw-peer-table">
                        <thead>
                            <tr>
                                <th>Scheme Name</th>
                                <th>Latest NAV</th>
                                <th>1Y Return</th>
                                <th>3Y CAGR</th>
                                <th>5Y CAGR</th>
                            </tr>
                        </thead>
                        <tbody id="vw-peer-tbody">
                            <tr><td colspan="5" style="text-align:center; padding:14px; color:#6B7280;">⚡ Loading category peers from Vijora Cloud...</td></tr>
                        </tbody>
                    </table>
                </div>
                <div class="vw-peer-note">*Click on any peer scheme row to switch chart and view its detailed trailing returns.</div>
            </div>
        `;

        const selectedCode = Number(selectedScheme.c);
        const finalCodes = [...new Set([selectedCode, ...peerInfo.codes])].slice(0, 10);

        const rowsData = await Promise.all(finalCodes.map(async (code) => {
            const codeStr = String(code);
            const masterItem = navCache.find(x => String(x.c) === codeStr);
            const hist = await getPeerHistory(codeStr, memoryCache);
            if (!masterItem && (!hist || hist.length === 0)) return null;

            const name = masterItem ? masterItem.n : `Scheme ${codeStr}`;
            const nav = masterItem ? Number(masterItem.v) : hist[hist.length - 1].nav;
            const r1 = calcCAGRFromLocal(hist, 1);
            const r3 = calcCAGRFromLocal(hist, 3);
            const r5 = calcCAGRFromLocal(hist, 5);

            return { code, name, nav, r1, r3, r5, masterItem };
        }));

        const tbody = document.getElementById("vw-peer-tbody");
        if (!tbody) return;
        tbody.innerHTML = "";

        const formatRet = (val) => {
            if (val === null || isNaN(val)) return `<span style="color:#9CA3AF;">N/A</span>`;
            const cls = val >= 0 ? "vw-ret-pos" : "vw-ret-neg";
            return `<span class="${cls}">${val >= 0 ? "+" : ""}${val.toFixed(1)}%</span>`;
        };

        rowsData.filter(Boolean).forEach(row => {
            const isCurrent = row.code === selectedCode;
            const tr = document.createElement("tr");
            tr.className = isCurrent ? "vw-peer-row-current" : "vw-peer-row-click";

            if (!isCurrent && row.masterItem) {
                tr.onclick = () => {
                    selectCallback(row.masterItem);
                    const mfHeader = document.getElementById("view-mutual-funds");
                    if (mfHeader) mfHeader.scrollIntoView({ behavior: "smooth" });
                };
            }

            tr.innerHTML = `
                <td style="font-weight:${isCurrent ? "500" : "400"};">
                    ${row.name} ${isCurrent ? '<span class="vw-peer-tag">Selected</span>' : " ↗"}
                </td>
                <td style="font-weight:500;">₹${row.nav.toFixed(2)}</td>
                <td>${formatRet(row.r1)}</td>
                <td>${formatRet(row.r3)}</td>
                <td>${formatRet(row.r5)}</td>
            `;
            tbody.appendChild(tr);
        });
    };

    // Jab user tab switch karke wapas aaye toh peer box ko bhi reset karein
    document.addEventListener("click", (e) => {
        if (e.target.closest("[data-nav], #mainNav a, .nav-link, .tab-btn")) {
            setTimeout(() => {
                const explorerGrid = document.querySelector(".mf-explorer-grid");
                const peerBox = document.getElementById("vw-peer-comparison-box");
                if (peerBox && explorerGrid && explorerGrid.style.display === "none") {
                    peerBox.style.display = "none";
                }
            }, 60);
        }
    });
})();
