const MFAPI_BASE = 'https://mfapi.in';
let allSchemes = [];
let currentChart = null;
let selectedFundData = null;

// ==========================================
// 1. TAB SWITCHING LOGIC (YELLOW & SEPARATE)
// ==========================================
function switchVijoraTab(tabName) {
    // Sabhi sections ko hide karein
    document.getElementById('sec-mf').style.display = 'none';
    document.getElementById('sec-nfo').style.display = 'none';
    document.getElementById('sec-ncd').style.display = 'none';

    // Sabhi buttons se yellow class ('active-tab') hatayein
    document.getElementById('btn-mf').classList.remove('active-tab');
    document.getElementById('btn-nfo').classList.remove('active-tab');
    document.getElementById('btn-ncd').classList.remove('active-tab');

    // Sirf selected section dikhayein aur uske button ko yellow karein
    document.getElementById('sec-' + tabName).style.display = 'block';
    document.getElementById('btn-' + tabName).classList.add('active-tab');
}

// ==========================================
// 2. LOAD ALL MUTUAL FUND SCHEMES
// ==========================================
async function loadAllSchemes() {
    const statusMsg = document.getElementById('status-msg');
    try {
        const cached = localStorage.getItem('vw_mf_schemes');
        if (cached) {
            allSchemes = JSON.parse(cached);
            statusMsg.innerText = `All ${allSchemes.length.toLocaleString()} Schemes Ready! Fund ka naam type karein.`;
            return;
        }

        const res = await fetch(`${MFAPI_BASE}/mf`);
        allSchemes = await res.json();
        localStorage.setItem('vw_mf_schemes', JSON.stringify(allSchemes));
        statusMsg.innerText = `All ${allSchemes.length.toLocaleString()} Schemes Ready! Fund ka naam type karein.`;
    } catch (error) {
        statusMsg.innerText = 'Schemes load karne mein dikkat aayi. Kripya page refresh karein.';
    }
}

// ==========================================
// 3. SEARCH & FILTER FUNDS
// ==========================================
function filterFunds() {
    const input = document.getElementById('mf-search-input').value.toLowerCase().trim();
    const list = document.getElementById('mf-suggestions');
    list.innerHTML = '';

    if (input.length < 3) {
        list.style.display = 'none';
        return;
    }

    const keywords = input.split(' ').filter(k => k.length > 0);
    const matches = allSchemes.filter(scheme => {
        const name = scheme.schemeName.toLowerCase();
        return keywords.every(word => name.includes(word));
    }).slice(0, 25);

    if (matches.length === 0) {
        list.style.display = 'none';
        return;
    }

    matches.forEach(fund => {
        const li = document.createElement('li');
        li.textContent = fund.schemeName;
        li.onclick = () => selectFund(fund.schemeCode);
        list.appendChild(li);
    });

    list.style.display = 'block';
}

// ==========================================
// 4. FETCH FUND NAV & RENDER CHART
// ==========================================
async function selectFund(schemeCode) {
    document.getElementById('mf-suggestions').style.display = 'none';
    const statusMsg = document.getElementById('status-msg');
    statusMsg.innerText = 'Latest NAV aur data load ho raha hai...';

    try {
        const res = await fetch(`${MFAPI_BASE}/mf/${schemeCode}`);
        const data = await res.json();

        if (!data || !data.data || data.data.length === 0) {
            statusMsg.innerText = 'Is fund ka data abhi uplabdh nahi hai.';
            return;
        }

        selectedFundData = data;
        const latest = data.data[0];

        document.getElementById('fund-name').innerText = data.meta.scheme_name;
        document.getElementById('fund-category').innerText = data.meta.scheme_category || 'Mutual Fund';
        document.getElementById('fund-nav').innerText = `₹${parseFloat(latest.nav).toFixed(2)}`;
        document.getElementById('fund-date').innerText = `Date: ${latest.date}`;

        document.getElementById('mf-result-card').style.display = 'block';
        statusMsg.innerText = 'Fund details loaded!';

        renderNavChart(data.data.slice(0, 30).reverse());
        calculateReturn();
    } catch (err) {
        statusMsg.innerText = 'Server busy hai, kripya dobara try karein.';
    }
}

function renderNavChart(navHistory) {
    const ctx = document.getElementById('navChart').getContext('2d');
    if (currentChart) {
        currentChart.destroy();
    }

    currentChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: navHistory.map(item => item.date),
            datasets: [{
                label: 'NAV (₹)',
                data: navHistory.map(item => parseFloat(item.nav)),
                borderColor: '#facc15',
                backgroundColor: 'rgba(250, 204, 21, 0.15)',
                borderWidth: 2,
                fill: true,
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: '#ffffff' } }
            },
            scales: {
                x: { ticks: { color: '#94a3b8' } },
                y: { ticks: { color: '#94a3b8' } }
            }
        }
    });
}

// ==========================================
// 5. CALCULATOR & WHATSAPP SHARE
// ==========================================
function calculateReturn() {
    const amount = parseFloat(document.getElementById('invest-amount').value) || 10000;
    const years = parseInt(document.getElementById('invest-years').value) || 5;
    const rate = 0.14; // Assumed 14% CAGR
    const futureValue = amount * Math.pow((1 + rate), years);

    document.getElementById('calc-output').innerText = 
        `Estimated Value after ${years} Years (@14% p.a.): ₹${Math.round(futureValue).toLocaleString('en-IN')}`;
}

function shareOnWhatsApp() {
    if (!selectedFundData) return;
    const name = selectedFundData.meta.scheme_name;
    const nav = selectedFundData.data[0].nav;
    const date = selectedFundData.data[0].date;

    const text = `*VIJORA WEALTH - Fund Report*%0A%0A*Fund:* ${name}%0A*Latest NAV:* ₹${nav} (${date})%0A%0ACheck more at: https://vijorawealth.com`;
    window.open(`https://wa.me{text}`, '_blank');
}

function inquireProduct(productName) {
    const text = `Hello Vijora Wealth, mujhe *${productName}* mein invest karne ke liye details chahiye.`;
    window.open(`https://wa.me{encodeURIComponent(text)}`, '_blank');
}

// Page load hone par schemes fetch karein
window.onload = loadAllSchemes;
