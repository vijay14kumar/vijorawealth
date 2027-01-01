/**
 * Vijora Wealth - Live NFO & High-Yield NCD Auto-Loader (live-offerings.js)
 * Exact mapping for nfos.json and ncds.json
 */
(function () {
    const NFO_URLS = [
        "./nfos.json",
        "https://raw." + "githubusercontent.com" + "/vijay14kumar/vijorawealth/main/nfos.json",
        "https://raw." + "githubusercontent.com" + "/vijay14kumar/vijora_testlab/main/nfos.json"
    ];

    const NCD_URLS = [
        "./ncds.json",
        "https://raw." + "githubusercontent.com" + "/vijay14kumar/vijorawealth/main/ncds.json",
        "https://raw." + "githubusercontent.com" + "/vijay14kumar/vijora_testlab/main/ncds.json"
    ];

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    async function fetchJsonData(urlList) {
        for (const url of urlList) {
            try {
                const sep = url.includes("?") ? "&" : "?";
                const res = await fetch(`${url}${sep}t=${Date.now()}`);
                if (!res.ok) continue;
                const data = await res.json();
                if (data) return data;
            } catch (e) {}
        }
        return null;
    }

    function renderLiveNfos(rawData) {
        const nfoList = Array.isArray(rawData)
            ? rawData
            : (rawData.nfos || rawData.items || rawData.data || []);

        if (!Array.isArray(nfoList) || nfoList.length === 0) return;

        const nfoSection = document.getElementById("view-nfo");
        if (!nfoSection) return;

        if (rawData.updatedAt) {
            const subPara = nfoSection.querySelector(".section-head-row p");
            if (subPara) {
                subPara.textContent = `Active & Upcoming Mutual Fund NFOs • ARN-148293 • Updated: ${rawData.updatedAt}`;
            }
        }

        const grid = nfoSection.querySelector(".offer-grid");
        if (!grid) return;

        grid.innerHTML = nfoList.map((item, idx) => {
            const name = item.name || item.scheme_name || "Mutual Fund NFO";
            const amc = item.amc || item.fund_house || "AMFI Registered AMC";
            const category = item.category || item.type || "Open-Ended Scheme";
            const openDate = item.openDate || item.open_date || "—";
            const closeDate = item.closeDate || item.close_date || item.closing_date || "—";
            const allotmentDate = item.allotmentDate || item.allotment_date || "—";
            const minInvest = item.minInvest || item.min_investment || "₹500 / ₹5,000";
            const status = item.status || "● Live NFO";

            const isLive = status.toLowerCase().includes("live");
            const badgeBg = isLive ? "#E6F4F1" : "#FEF3C7";
            const badgeColor = isLive ? "#0F766E" : "#B45309";

            const safeName = escapeHtml(name);
            const safeAmc = escapeHtml(amc);
            const safeCat = escapeHtml(category);
            const safeOpen = escapeHtml(openDate);
            const safeClose = escapeHtml(closeDate);
            const safeAllot = escapeHtml(allotmentDate);
            const safeMin = escapeHtml(minInvest);
            const safeStatus = escapeHtml(status);
            const fileSlug = name.replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 28) || `NFO-${idx + 1}`;

            return `
                <div class="offer-card">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:4px;">
                    <h4 style="margin:0;">${safeName}</h4>
                    <span style="background:${badgeBg}; color:${badgeColor}; font-size:10.5px; font-weight:700; padding:3px 8px; border-radius:999px; white-space:nowrap; flex-shrink:0;">
                      ${safeStatus}
                    </span>
                  </div>
                  <span class="offer-sub">${safeAmc} • ${safeCat}</span>
                  <div class="offer-meta">
                    <div><span>Open Date:</span><strong>${safeOpen}</strong></div>
                    <div><span>Closing Date:</span><strong class="${isLive ? 'green' : ''}">${safeClose}</strong></div>
                    <div><span>Allotment Date:</span><strong>${safeAllot}</strong></div>
                    <div><span>Min Investment:</span><strong>${safeMin}</strong></div>
                  </div>
                  <div class="offer-btns">
                    <button type="button" class="btn-gold-cta" onclick="openWhatsApp('I want to invest in ${safeName} (${safeAmc}) NFO.')">Invest Now</button>
                    <button type="button" class="btn-white-outline" onclick="generateBrandPoster('${safeName} (NFO)', '${safeAmc} • ${safeStatus}', [{label:'Open Date', value:'${safeOpen}'}, {label:'Closing Date', value:'${safeClose}'}, {label:'Allotment Date', value:'${safeAllot}'}, {label:'Min Investment', value:'${safeMin}'}], '${fileSlug}.jpg')">Poster</button>
                  </div>
                </div>
            `;
        }).join("");
    }

    function renderLiveNcds(rawData) {
        const ncdList = Array.isArray(rawData)
            ? rawData
            : (rawData.ncds || rawData.items || rawData.data || []);

        if (!Array.isArray(ncdList) || ncdList.length === 0) return;

        const ncdSection = document.getElementById("view-ncd");
        if (!ncdSection) return;
        const grid = ncdSection.querySelector(".offer-grid");
        if (!grid) return;

        grid.innerHTML = ncdList.map((item, idx) => {
            const issuer = item.issuer || item.name || item.title || "Corporate NCD";
            const rating = item.rating || "Rated";
            const coupon = item.coupon || "—";
            const maturityDate = item.maturity_date || item.maturity || "—";
            const security = item.security || "Secured";
            const payout = item.payout || item.frequency || "Monthly";
            const faceValue = item.face_value || "₹1,000";
            const minInvest = item.min_investment || item.minInvest || "₹10,000";
            const status = item.status || "Active";

            const isActive = status.toLowerCase() === "active";
            const badgeBg = isActive ? "#E6F4F1" : "#F1F5F9";
            const badgeColor = isActive ? "#0F766E" : "#475569";

            const safeIssuer = escapeHtml(issuer);
            const safeRating = escapeHtml(rating);
            const safeCoupon = escapeHtml(coupon);
            const safeMaturity = escapeHtml(maturityDate);
            const safeSecurity = escapeHtml(security);
            const safePayout = escapeHtml(payout);
            const safeFaceVal = escapeHtml(faceValue);
            const safeMin = escapeHtml(minInvest);
            const safeStatus = escapeHtml(status);
            const fileSlug = issuer.replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 28) || `NCD-${idx + 1}`;

            return `
                <div class="offer-card">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:4px;">
                    <h4 style="margin:0;">${safeIssuer}</h4>
                    <span style="background:${badgeBg}; color:${badgeColor}; font-size:10.5px; font-weight:700; padding:3px 8px; border-radius:999px; white-space:nowrap; flex-shrink:0;">
                      ● ${safeStatus}
                    </span>
                  </div>
                  <span class="offer-sub green"><strong>${safeCoupon} p.a. • ${safeSecurity}</strong></span>
                  <div class="offer-meta">
                    <div><span>Credit Rating:</span><strong>${safeRating}</strong></div>
                    <div><span>Maturity Date:</span><strong>${safeMaturity}</strong></div>
                    <div><span>Payout / Face Val:</span><strong>${safePayout} • ${safeFaceVal}</strong></div>
                    <div><span>Min Investment:</span><strong>${safeMin}</strong></div>
                  </div>
                  <div class="offer-btns">
                    <button type="button" class="btn-navy-solid" onclick="openWhatsApp('I want to apply for ${safeIssuer} NCD (${safeCoupon} p.a., Maturity: ${safeMaturity}).')">Apply Online</button>
                    <button type="button" class="btn-white-outline" onclick="generateBrandPoster('${safeIssuer} NCD', '${safeCoupon} p.a. • ${safeSecurity} • Rating: ${safeRating}', [{label:'Maturity Date', value:'${safeMaturity}'}, {label:'Payout & Face Value', value:'${safePayout} (${safeFaceVal})'}, {label:'Min Investment', value:'${safeMin}'}], '${fileSlug}.jpg')">Poster</button>
                  </div>
                </div>
            `;
        }).join("");
    }

    async function initLiveOfferings() {
        const [nfoRaw, ncdRaw] = await Promise.all([
            fetchJsonData(NFO_URLS),
            fetchJsonData(NCD_URLS)
        ]);
        if (nfoRaw) renderLiveNfos(nfoRaw);
        if (ncdRaw) renderLiveNcds(ncdRaw);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initLiveOfferings);
    } else {
        initLiveOfferings();
    }
})();
