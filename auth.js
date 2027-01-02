// ==================== 1. COMPLETE REST API CONFIG ====================
const FIREBASE_API_KEY = "AIzaSyAHH9NQBYcX2LfKvvakiAIymnm4lCQ_cLo";
const FIREBASE_PROJECT_ID = "vijora-wealth";

const EMAILJS_PUBLIC_KEY = "Kpzlz2RVXgQE3A501";
const EMAILJS_SERVICE_ID = "service_5auhfs4";
const EMAILJS_TEMPLATE_ID = "template_a6keq89";

const ADVISOR_ADMIN_EMAIL = "support@vijorawealth.com"; // अपनी एडमिन ईमेल आईडी यहाँ लिखें
let allAdminClientsCache = [];

const FIRESTORE_BASE = ["https://firestore.", "googleapis.com", "/v1/projects/", FIREBASE_PROJECT_ID, "/databases/(default)/documents"].join("");
const AUTH_BASE = ["https://identitytoolkit.", "googleapis.com", "/v1/accounts"].join("");
const EMAILJS_URL = ["https://api.", "emailjs.com", "/api/v1.0/email/send"].join("");

let generatedOTP = null;
let verifiedEmailAddress = null;
let pendingProfilePhotoBase64 = null;

function getSavedUser() {
  try { return JSON.parse(localStorage.getItem("vw_logged_user")); } catch { return null; }
}

// ==================== 2. UPDATE UI (DROPDOWN, SIDEBAR & CENTER NAME) ====================
function updateNavbarUI() {
  const user = getSavedUser();
  const btn = document.getElementById("vwLoginTrigger") || document.getElementById("clientAuthBtn");
  const centerBoxEl = document.getElementById("centerClientWelcome");
  const centerTextEl = document.getElementById("centerClientNameText");
  const headerImg = document.getElementById("headerProfileImg");
  const headerFallback = document.getElementById("headerProfileFallback");
  const adminLink = document.getElementById("adminNavMenuLink");
  const clientSidebarMenus = document.getElementById("vwClientOnlyMenus");

  if (user && (user.fullName || user.firstName)) {
    const displayName = (user.fullName || user.firstName).toUpperCase();

    if (btn) btn.textContent = "👤 " + displayName + " ▾";

    if (centerBoxEl && centerTextEl) {
      centerTextEl.textContent = displayName;
      centerBoxEl.style.display = "block";
    }

    if (clientSidebarMenus) {
      clientSidebarMenus.style.display = "block";
    }

    if (adminLink) {
      if ((user.email || "").trim().toLowerCase() === ADVISOR_ADMIN_EMAIL.trim().toLowerCase()) {
        adminLink.classList.remove("hidden-form");
        adminLink.style.display = "flex";
      } else {
        adminLink.classList.add("hidden-form");
        adminLink.style.display = "none";
      }
    }

    if (user.photoUrl && headerImg && headerFallback) {
      headerImg.src = user.photoUrl;
      headerImg.classList.remove("hidden-form");
      headerFallback.style.display = "none";
    } else if (headerImg && headerFallback) {
      headerImg.classList.add("hidden-form");
      headerFallback.style.display = "inline";
    }
  } else {
    if (btn) btn.textContent = "🔒 Client Login";
    if (centerBoxEl) centerBoxEl.style.display = "none";

    if (clientSidebarMenus) {
      clientSidebarMenus.style.display = "none";
    }

    if (adminLink) {
      adminLink.classList.add("hidden-form");
      adminLink.style.display = "none";
    }
    closeClientDropdown();
    if (headerImg && headerFallback) {
      headerImg.classList.add("hidden-form");
      headerFallback.style.display = "inline";
    }
  }
}


function handleHeaderAuthClick(e) {
  if (e) e.stopPropagation();
  const user = getSavedUser();
  if (!user) {
    const modal = document.getElementById("view-client-auth");
    if (modal) {
      modal.style.display = "flex";
      modal.classList.add("active");
    }
    if (typeof switchAuthTab === "function") switchAuthTab("login");
    return;
  }
  const menu = document.getElementById("clientDropdownMenu");
  if (menu) {
    menu.classList.toggle("hidden-form");
    menu.style.display = menu.classList.contains("hidden-form") ? "none" : "block";
  }
}

function closeClientDropdown() {
  const menu = document.getElementById("clientDropdownMenu");
  if (menu) {
    menu.classList.add("hidden-form");
    menu.style.display = "none";
  }
}


function logoutClient() {
  if (confirm("Are you sure you want to logout from Vijora Wealth?")) {
    localStorage.removeItem("vw_logged_user");
    updateNavbarUI();
    document.getElementById("view-client-auth")?.classList.remove("active");
    closeProfileModal();
    alert("You have been logged out safely.");
    document.querySelector('[data-nav="dashboard"]')?.click();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateNavbarUI();

  // बाहर क्लिक करने पर Dropdown या Popup बंद करें
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".client-menu-wrapper")) {
      closeClientDropdown();
    }
  });

  const authOverlay = document.getElementById("view-client-auth");
  if (authOverlay) {
    authOverlay.addEventListener("click", (e) => {
      if (e.target === authOverlay) authOverlay.classList.remove("active");
    });
  }

  const profOverlay = document.getElementById("view-client-profile");
  if (profOverlay) {
    profOverlay.addEventListener("click", (e) => {
      if (e.target === profOverlay) closeProfileModal();
    });
  }
});

function switchAuthTab(mode) {
  if (getSavedUser() && mode === "signup") {
    alert("You are already logged in. New registration is not allowed while logged in.");
    document.getElementById("view-client-auth")?.classList.remove("active");
    return;
  }
  document.getElementById("login-form").style.display = mode === "login" ? "block" : "none";
  document.getElementById("signup-form").style.display = mode === "signup" ? "block" : "none";
  document.getElementById("tab-login").classList.toggle("active", mode === "login");
  document.getElementById("tab-signup").classList.toggle("active", mode === "signup");
}

// ==================== 3. MY PROFILE MODAL (LOADS EXISTING DATA OR ASKS TO FILL) ====================
// ==================== 3. MY PROFILE MODAL (FIXED) ====================
async function openProfileModal(e) {
  if (e) e.stopPropagation();
  closeClientDropdown(); // पहले ड्रॉपडाउन मेनू बंद करें

  const user = getSavedUser();
  if (!user) {
    const authModal = document.getElementById("view-client-auth");
    if (authModal) {
      authModal.style.display = "flex";
      authModal.classList.add("active");
    }
    return;
  }

  // प्रोफ़ाइल पॉपअप को ज़बरदस्ती खोलें
  const modal = document.getElementById("view-client-profile");
  if (modal) {
    modal.style.display = "flex";
    modal.classList.add("active");
  } else {
    alert("Profile modal HTML (view-client-profile) index.html में नहीं मिला!");
    return;
  }

  fillProfileFields(user);

  // डेटाबेस (Firestore) से ताज़ा जानकारी लाएं
  if (user.uid) {
    try {
      const res = await fetch(`${FIRESTORE_BASE}/clients/${user.uid}?key=${FIREBASE_API_KEY}`);
      if (res.ok) {
        const data = await res.json();
        if (data.fields) {
          user.fullName = data.fields.fullName?.stringValue || user.fullName;
          user.pan = data.fields.panNumber?.stringValue || user.pan;
          user.mobile = data.fields.mobile?.stringValue || user.mobile;
          user.dob = data.fields.dob?.stringValue || user.dob || "";
          user.anniversary = data.fields.anniversary?.stringValue || user.anniversary || "";
          user.photoUrl = data.fields.photoUrl?.stringValue || user.photoUrl || "";
          localStorage.setItem("vw_logged_user", JSON.stringify(user));
          fillProfileFields(user);
          updateNavbarUI();
        }
      }
    } catch (_) {}
  }
}

function closeProfileModal() {
  const modal = document.getElementById("view-client-profile");
  if (modal) {
    modal.classList.remove("active");
    modal.style.display = "none";
  }
}


function fillProfileFields(user) {
  pendingProfilePhotoBase64 = user.photoUrl || null;
  document.getElementById("profEditName").value = user.fullName || user.firstName || "";
  document.getElementById("profEditPan").value = user.pan || "";
  document.getElementById("profEditMobile").value = user.mobile || "";
  document.getElementById("profEditDob").value = user.dob || "";
  document.getElementById("profEditAnniversary").value = user.anniversary || "";

  const previewImg = document.getElementById("modalPhotoPreview");
  const initialsEl = document.getElementById("modalPhotoInitials");
  if (user.photoUrl) {
    previewImg.src = user.photoUrl;
    previewImg.classList.remove("hidden-form");
    initialsEl.style.display = "none";
  } else {
    previewImg.classList.add("hidden-form");
    initialsEl.style.display = "block";
    const initials = (user.fullName || user.firstName || "VW").split(" ").map(n => n[0]).join("").substring(0, 2).toUpperCase();
    initialsEl.textContent = initials;
  }
}

function previewClientPhoto(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (event) {
    const img = new Image();
    img.onload = function () {
      const canvas = document.createElement("canvas");
      const maxSize = 220;
      canvas.width = maxSize;
      canvas.height = maxSize;
      const ctx = canvas.getContext("2d");

      const minDim = Math.min(img.width, img.height);
      const sx = (img.width - minDim) / 2;
      const sy = (img.height - minDim) / 2;
      ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, maxSize, maxSize);

      pendingProfilePhotoBase64 = canvas.toDataURL("image/jpeg", 0.8);
      const previewImg = document.getElementById("modalPhotoPreview");
      const initialsEl = document.getElementById("modalPhotoInitials");
      previewImg.src = pendingProfilePhotoBase64;
      previewImg.classList.remove("hidden-form");
      initialsEl.style.display = "none";
    };
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
}

async function saveClientProfile(e) {
  e.preventDefault();
  const user = getSavedUser();
  if (!user) return;

  const dob = document.getElementById("profEditDob").value;
  const anniversary = document.getElementById("profEditAnniversary").value;
  const mobile = document.getElementById("profEditMobile").value.trim();

  const saveBtn = document.getElementById("btn-save-profile");
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving Profile...";

  try {
    user.dob = dob;
    user.anniversary = anniversary;
    if (mobile) user.mobile = mobile;
    if (pendingProfilePhotoBase64) user.photoUrl = pendingProfilePhotoBase64;

    if (user.uid) {
      const patchUrl = `${FIRESTORE_BASE}/clients/${user.uid}?updateMask.fieldPaths=dob&updateMask.fieldPaths=anniversary&updateMask.fieldPaths=mobile&updateMask.fieldPaths=photoUrl&key=${FIREBASE_API_KEY}`;
      await fetch(patchUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            dob: { stringValue: dob || "" },
            anniversary: { stringValue: anniversary || "" },
            mobile: { stringValue: user.mobile || "" },
            photoUrl: { stringValue: user.photoUrl || "" }
          }
        })
      });
    }

    localStorage.setItem("vw_logged_user", JSON.stringify(user));
    updateNavbarUI();
    closeProfileModal();
    alert("✅ Your Profile (Photo, DOB & Marriage Anniversary) has been saved!");
  } catch (err) {
    console.error("Profile Update Error:", err);
    localStorage.setItem("vw_logged_user", JSON.stringify(user));
    updateNavbarUI();
    closeProfileModal();
    alert("✅ Profile saved!");
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "Save Profile Details ✓";
  }
}

// ==================== 4. FORGOT PASSWORD ====================
async function handleForgotPassword(e) {
  e.preventDefault();
  const prefilledEmail = document.getElementById("login-id")?.value.trim() || "";
  const email = prompt("Enter your registered Email ID to receive a Password Reset link:", prefilledEmail);

  if (!email) return;
  if (!email.includes("@")) {
    alert("Please enter a valid Email Address.");
    return;
  }

  try {
    const res = await fetch(`${AUTH_BASE}:sendOobCode?key=${FIREBASE_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestType: "PASSWORD_RESET",
        email: email.trim().toLowerCase()
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || "Could not send password reset email.");
    alert("✅ Password reset link has been sent to " + email + ". Please check your Inbox and Spam folder.");
  } catch (err) {
    alert("Reset Error: " + err.message);
  }
}

// ==================== 5. PAN CHECK + SEND EMAIL OTP ====================
async function sendEmailOTP() {
  if (getSavedUser()) return alert("You are already logged in!");

  const name = document.getElementById("signup-name").value.trim();
  const pan = document.getElementById("signup-pan").value.trim().toUpperCase();
  const email = document.getElementById("signup-email").value.trim().toLowerCase();
  const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

  if (!name) return alert("Please enter your Full Name as per PAN.");
  if (!panRegex.test(pan)) return alert("Invalid PAN Card format (e.g., ABCDE1234F).");
  if (!email || !email.includes("@")) return alert("Please enter a valid Email Address.");

  const sendBtn = document.getElementById("btn-send-otp");
  sendBtn.disabled = true;
  sendBtn.textContent = "Checking PAN...";

  try {
    const panCheckUrl = `${FIRESTORE_BASE}/pan_registry/${pan}?key=${FIREBASE_API_KEY}`;
    const panRes = await fetch(panCheckUrl);

    if (panRes.ok) {
      alert("This PAN Card (" + pan + ") is already registered! Please login using your existing account.");
      sendBtn.disabled = false;
      sendBtn.textContent = "Send OTP";
      switchAuthTab("login");
      return;
    }

    generatedOTP = Math.floor(100000 + Math.random() * 900000).toString();
    verifiedEmailAddress = null;
    sendBtn.textContent = "Sending OTP...";

    const emailRes = await fetch(EMAILJS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: EMAILJS_PUBLIC_KEY,
        template_params: {
          to_name: name,
          to_email: email,
          otp_code: generatedOTP
        }
      })
    });

    if (!emailRes.ok) {
      const errText = await emailRes.text();
      throw new Error("EmailJS Error: " + errText);
    }

    document.getElementById("otp-verify-box").style.display = "block";
    document.getElementById("otp-status-msg").style.color = "#8A6D1B";
    document.getElementById("otp-status-msg").textContent = "OTP sent to " + email + ". Please check Inbox/Spam.";
    sendBtn.textContent = "Resend OTP";
    sendBtn.disabled = false;
  } catch (err) {
    alert("Error: " + err.message);
    sendBtn.disabled = false;
    sendBtn.textContent = "Send OTP";
  }
}

// ==================== 6. VERIFY EMAIL OTP ====================
function verifyEmailOTP() {
  const enteredOTP = document.getElementById("signup-otp").value.trim();
  const currentEmail = document.getElementById("signup-email").value.trim().toLowerCase();

  if (!generatedOTP || enteredOTP !== generatedOTP) {
    alert("Incorrect OTP! Please enter the exact 6-digit code sent to your email.");
    return;
  }

  verifiedEmailAddress = currentEmail;
  document.getElementById("otp-status-msg").style.color = "#0F766E";
  document.getElementById("otp-status-msg").textContent = "✅ Email Verified Successfully!";
  document.getElementById("signup-email").readOnly = true;
  document.getElementById("signup-pan").readOnly = true;

  const createBtn = document.getElementById("btn-create-account");
  createBtn.disabled = false;
  createBtn.style.opacity = "1";
  createBtn.style.cursor = "pointer";
  createBtn.textContent = "Complete Registration & Create Account →";
}

// ==================== 7. FINAL ACCOUNT CREATION & DATABASE SAVE ====================
async function handleFinalRegistration(e) {
  e.preventDefault();
  if (getSavedUser()) return alert("You are already logged in.");

  const name = document.getElementById("signup-name").value.trim();
  const pan = document.getElementById("signup-pan").value.trim().toUpperCase();
  const phone = document.getElementById("signup-phone").value.trim();
  const email = document.getElementById("signup-email").value.trim().toLowerCase();
  const password = document.getElementById("signup-password").value;

  if (!verifiedEmailAddress || verifiedEmailAddress !== email) {
    alert("Please verify your Email OTP before creating an account.");
    return;
  }

  const createBtn = document.getElementById("btn-create-account");
  createBtn.disabled = true;
  createBtn.textContent = "Creating Account...";

  try {
    const signUpRes = await fetch(`${AUTH_BASE}:signUp?key=${FIREBASE_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    });
    const signUpData = await signUpRes.json();
    if (!signUpRes.ok) throw new Error(signUpData.error?.message || "Registration failed.");

    const uid = signUpData.localId;
    const idToken = signUpData.idToken;

    await fetch(`${AUTH_BASE}:update?key=${FIREBASE_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, displayName: name, returnSecureToken: true })
    });

    await fetch(`${FIRESTORE_BASE}/clients?documentId=${uid}&key=${FIREBASE_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${idToken}` },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: uid },
          fullName: { stringValue: name },
          panNumber: { stringValue: pan },
          mobile: { stringValue: phone },
          email: { stringValue: email },
          emailVerified: { booleanValue: true }
        }
      })
    });

    await fetch(`${FIRESTORE_BASE}/pan_registry?documentId=${pan}&key=${FIREBASE_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${idToken}` },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: uid },
          email: { stringValue: email }
        }
      })
    });

    const firstName = name.split(" ")[0].charAt(0).toUpperCase() + name.split(" ")[0].slice(1).toLowerCase();
    localStorage.setItem("vw_logged_user", JSON.stringify({ uid, email, firstName, fullName: name, pan, mobile: phone }));
    updateNavbarUI();
    document.getElementById("view-client-auth")?.classList.remove("active");

    alert("Registration Successful! Welcome to Vijora Wealth, " + firstName + ".");
    document.querySelector('[data-nav="dashboard"]')?.click();
  } catch (err) {
    alert("Registration Failed: " + err.message);
    createBtn.disabled = false;
    createBtn.textContent = "Complete Registration & Create Account →";
  }
}

// ==================== 8. CLIENT LOGIN (LOADS SAVED PROFILE, PHOTO, DOB & ANNIVERSARY) ====================
async function handleClientLogin(e) {
  e.preventDefault();
  const email = document.getElementById("login-id").value.trim().toLowerCase();
  const password = document.getElementById("login-password").value;
  const loginBtn = document.getElementById("btn-login-submit");

  loginBtn.disabled = true;
  loginBtn.textContent = "Logging in...";

  try {
    const loginRes = await fetch(`${AUTH_BASE}:signInWithPassword?key=${FIREBASE_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    });
    const loginData = await loginRes.json();
    if (!loginRes.ok) throw new Error(loginData.error?.message || "Invalid email or password.");

    const uid = loginData.localId;
    const idToken = loginData.idToken;
    let fullName = loginData.displayName || email.split("@")[0];
    let pan = "Verified";
    let mobile = "Registered";
    let dob = "";
    let anniversary = "";
    let photoUrl = "";

    // Firestore से क्लाइंट का पूरा प्रोफाइल (PAN, Mobile, DOB, Anniversary, Photo) लाएं
    try {
      const profileRes = await fetch(`${FIRESTORE_BASE}/clients/${uid}?key=${FIREBASE_API_KEY}`, {
        headers: { "Authorization": `Bearer ${idToken}` }
      });
      if (profileRes.ok) {
        const profileData = await profileRes.json();
        if (profileData.fields) {
          fullName = profileData.fields.fullName?.stringValue || fullName;
          pan = profileData.fields.panNumber?.stringValue || pan;
          mobile = profileData.fields.mobile?.stringValue || mobile;
          dob = profileData.fields.dob?.stringValue || "";
          anniversary = profileData.fields.anniversary?.stringValue || "";
          photoUrl = profileData.fields.photoUrl?.stringValue || "";
        }
      }
    } catch (_) {}

    const firstName = fullName.split(" ")[0].charAt(0).toUpperCase() + fullName.split(" ")[0].slice(1).toLowerCase();

    localStorage.setItem("vw_logged_user", JSON.stringify({
      uid: uid,
      idToken: idToken,
      email: email,
      firstName: firstName,
      fullName: fullName,
      pan: pan,
      mobile: mobile,
      dob: dob,
      anniversary: anniversary,
      photoUrl: photoUrl
    }));
    updateNavbarUI();
    document.getElementById("view-client-auth")?.classList.remove("active");
    document.querySelector('[data-nav="dashboard"]')?.click();
  } catch (err) {
    alert("Login Error: " + err.message);
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = "Login to Dashboard →";
  }
}
// ==================== ADVISOR ADMIN PANEL LOGIC ====================
document.addEventListener("DOMContentLoaded", () => {
  const adminLink = document.getElementById("adminNavMenuLink");
  if (adminLink) {
    adminLink.addEventListener("click", () => {
      loadAllClientsForAdmin();
    });
  }
});

async function loadAllClientsForAdmin() {
  const user = getSavedUser();
  const tbody = document.getElementById("adminClientsTbody");
  if (!user || (user.email || "").toLowerCase() !== ADVISOR_ADMIN_EMAIL.toLowerCase()) {
    return;
  }

  tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px;">Fetching registered clients from database...</td></tr>';

  try {
    const headers = user.idToken ? { "Authorization": `Bearer ${user.idToken}` } : {};
    const res = await fetch(`${FIRESTORE_BASE}/clients?pageSize=300&key=${FIREBASE_API_KEY}`, {
      headers,
      cache: "no-store"
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error?.message || "Permission denied. Please logout and login again as Admin.");
    }

    const docs = data.documents || [];
    allAdminClientsCache = docs.map(doc => {
      const f = doc.fields || {};
      const docId = doc.name.split("/").pop();
      return {
        uid: docId,
        fullName: f.fullName?.stringValue || "Investor",
        pan: f.panNumber?.stringValue || "—",
        mobile: f.mobile?.stringValue || "—",
        email: f.email?.stringValue || "—",
        dob: f.dob?.stringValue || "",
        anniversary: f.anniversary?.stringValue || "",
        photoUrl: f.photoUrl?.stringValue || ""
      };
    });

    // Update KPI Counts
    document.getElementById("adminTotalClients").textContent = allAdminClientsCache.length;
    document.getElementById("adminVerifiedPan").textContent = allAdminClientsCache.filter(c => c.pan.length === 10).length;
    document.getElementById("adminSpecialDates").textContent = allAdminClientsCache.filter(c => c.dob || c.anniversary).length;

    renderAdminClientsTable(allAdminClientsCache);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:20px; color:#B91C1C;">Error: ${err.message}</td></tr>`;
  }
}


function renderAdminClientsTable(list) {
  const tbody = document.getElementById("adminClientsTbody");
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:#6B7280;">No registered clients found.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(c => {
    const initials = c.fullName.split(" ").map(n => n[0]).join("").substring(0, 2).toUpperCase();
    const avatarHtml = c.photoUrl
      ? `<img src="${c.photoUrl}" alt="${c.fullName}" />`
      : initials;

    const cleanPhone = (c.mobile || "").replace(/\D/g, "");
    const waPhone = cleanPhone.length === 10 ? "91" + cleanPhone : cleanPhone;

    return `
      <tr>
        <td>
          <div class="admin-client-cell">
            <div class="admin-mini-avatar">${avatarHtml}</div>
            <strong>${c.fullName}</strong>
          </div>
        </td>
        <td><span class="about-pill">${c.pan}</span></td>
        <td>
          <div><strong>${c.mobile}</strong></div>
          <small style="color:#6B7280;">${c.email}</small>
        </td>
        <td>${c.dob ? "🎂 " + c.dob : "<span style='color:#9CA3AF;'>Not set</span>"}</td>
        <td>${c.anniversary ? "💍 " + c.anniversary : "<span style='color:#9CA3AF;'>Not set</span>"}</td>
        <td>
          <div class="admin-action-btns">
            ${waPhone ? `<button type="button" class="btn-wish-wa" onclick="window.open('https://wa.me{waPhone}?text=' + encodeURIComponent('Warm greetings from Vijora Wealth, ${c.fullName}!'), '_blank')">💬 WhatsApp</button>` : ""}
            <button type="button" class="btn-del-client" onclick="deleteClientRecord('${c.uid}', '${c.pan}', '${c.fullName.replace(/'/g, "")}')">🗑 Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function filterAdminClientsTable() {
  const q = document.getElementById("adminClientSearch").value.trim().toLowerCase();
  if (!q) {
    renderAdminClientsTable(allAdminClientsCache);
    return;
  }
  const filtered = allAdminClientsCache.filter(c =>
    c.fullName.toLowerCase().includes(q) ||
    c.pan.toLowerCase().includes(q) ||
    c.mobile.toLowerCase().includes(q) ||
    c.email.toLowerCase().includes(q)
  );
  renderAdminClientsTable(filtered);
}

async function deleteClientRecord(uid, pan, name) {
  if (!confirm(`Are you sure you want to delete ${name} (${pan})? This will also free their PAN for fresh registration.`)) {
    return;
  }

  const user = getSavedUser();
  const headers = user?.idToken ? { "Authorization": `Bearer ${user.idToken}` } : {};

  try {
    // 1. Delete from clients collection
    await fetch(`${FIRESTORE_BASE}/clients/${uid}?key=${FIREBASE_API_KEY}`, {
      method: "DELETE",
      headers
    });

    // 2. Delete from pan_registry so PAN is not blocked
    if (pan && pan.length === 10) {
      await fetch(`${FIRESTORE_BASE}/pan_registry/${pan}?key=${FIREBASE_API_KEY}`, {
        method: "DELETE",
        headers
      });
    }

    alert(`✅ ${name} has been deleted successfully.`);
    loadAllClientsForAdmin();
  } catch (err) {
    alert("Delete Error: " + err.message);
  }
}
