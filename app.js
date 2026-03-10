// ========================================
// SAFEHOODAPP - COMMUNITY SAFETY & INCIDENT REPORTER
// ========================================

// Configuration
const CONFIG = {
  SUPABASE_URL: "https://idvunxqfgengfnbrsqla.supabase.co",
  SUPABASE_KEY: "sb_publishable_QOik2xXg32RTTgRasLNLcA_GLMaw54Y",
  DEFAULT_LAT: 33.8547,
  DEFAULT_LNG: 35.4747,
  MAP_ZOOM: 13,
  QR_SIZE: 300,
};

// Category mappings
const CATEGORIES = {
  hazard: [
    "Pothole",
    "Broken Light",
    "Flooding",
    "Damaged Infrastructure",
    "Fallen Tree",
    "Gas Leak",
    "Other Hazard",
  ],
  incident: [
    "Suspicious Activity",
    "Theft",
    "Vandalism",
    "Noise Complaint",
    "Traffic Accident",
    "Fire",
    "Other Incident",
  ],
};

// Global State
const state = {
  currentUser: null,
  currentFormStep: 1,
  formTotalSteps: 3,
  map: null,
  mapMarkers: [],
  userLocation: null,
  activeFilters: {
    type: "",
    category: "",
    severity: "",
    status: "",
    location: "",
    distance: "",
  },
  currentReportId: null,
  detailMap: null,
  detailMarker: null,
  searchQuery: "",
  sortBy: "newest",
  allReportsCache: [],
};

// ========================================
// SUPABASE
// ========================================

const { createClient } = window.supabase;
const supabase = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);

// ========================================
// DOM CACHE (lazy - getElementById at use time to avoid null refs on early load)
// ========================================

function el(id) {
  return document.getElementById(id);
}

// ========================================
// INITIALIZATION
// ========================================

async function initialize() {
  await handleEmailConfirmation();
  await checkAuthStatus();
  setupEventListeners();
  checkQRScan();
  await loadStats();
}

async function handleEmailConfirmation() {
  const hash = window.location.hash;
  if (hash && hash.includes("access_token")) {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (data.session) {
        window.location.hash = "";
        showToast("Email confirmed! You are now logged in.", "success");
      }
    } catch (err) {
      showToast("Email confirmation failed: " + err.message, "error");
    }
  }
}

async function checkAuthStatus() {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session && session.user) {
      state.currentUser = session.user;
      updateUIForAuth(session.user);
    } else {
      state.currentUser = null;
      updateUIForGuest();
    }
  } catch (err) {
    console.error("Auth check failed:", err);
    updateUIForGuest();
  }

  supabase.auth.onAuthStateChange((event, session) => {
    if (session && session.user) {
      state.currentUser = session.user;
      updateUIForAuth(session.user);
    } else {
      state.currentUser = null;
      updateUIForGuest();
    }
  });
}

function updateUIForAuth(user) {
  const loginBtn = el("loginBtn");
  const signupBtn = el("signupBtn");
  const logoutBtn = el("logoutBtn");
  const dashboardLink = el("dashboardLink");

  if (loginBtn) loginBtn.style.display = "none";
  if (signupBtn) signupBtn.style.display = "none";
  if (logoutBtn) logoutBtn.style.display = "inline-flex";
  if (dashboardLink) dashboardLink.style.display = "inline-flex";
}

function updateUIForGuest() {
  const loginBtn = el("loginBtn");
  const signupBtn = el("signupBtn");
  const logoutBtn = el("logoutBtn");
  const dashboardLink = el("dashboardLink");

  if (loginBtn) loginBtn.style.display = "inline-flex";
  if (signupBtn) signupBtn.style.display = "inline-flex";
  if (logoutBtn) logoutBtn.style.display = "none";
  if (dashboardLink) dashboardLink.style.display = "none";
}

// ========================================
// EVENT LISTENERS
// ========================================

function setupEventListeners() {
  // Nav links
  const homeLink = el("homeLink");
  const mapLink = el("mapLink");
  const dashboardLink = el("dashboardLink");
  const loginBtn = el("loginBtn");
  const signupBtn = el("signupBtn");
  const logoutBtn = el("logoutBtn");

  if (homeLink)
    homeLink.addEventListener("click", (e) => {
      e.preventDefault();
      showPage("homePage");
    });
  if (mapLink)
    mapLink.addEventListener("click", (e) => {
      e.preventDefault();
      showPage("mapSection");
      setTimeout(() => initMap(), 100);
    });
  if (dashboardLink)
    dashboardLink.addEventListener("click", (e) => {
      e.preventDefault();
      showPage("dashboardPage");
      loadDashboard();
    });
  if (loginBtn)
    loginBtn.addEventListener("click", () => openModal("loginModal"));
  if (signupBtn)
    signupBtn.addEventListener("click", () => openModal("signupModal"));
  if (logoutBtn) logoutBtn.addEventListener("click", handleLogout);

  // Modal close buttons
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const modalId = btn.getAttribute("data-close-modal");
      closeModal(modalId);
    });
  });

  // Close modal on backdrop click
  document.querySelectorAll(".modal").forEach((modal) => {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal(modal.id);
    });
  });

  // Forms
  const loginForm = el("loginForm");
  const signupForm = el("signupForm");
  if (loginForm)
    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const email =
        loginForm.querySelector('[name="email"]')?.value ||
        loginForm.querySelector("#loginEmail")?.value;
      const password =
        loginForm.querySelector('[name="password"]')?.value ||
        loginForm.querySelector("#loginPassword")?.value;
      handleLogin(email, password);
    });
  if (signupForm)
    signupForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const email =
        signupForm.querySelector('[name="email"]')?.value ||
        signupForm.querySelector("#signupEmail")?.value;
      const password =
        signupForm.querySelector('[name="password"]')?.value ||
        signupForm.querySelector("#signupPassword")?.value;
      handleSignup(email, password);
    });

  // Report type selectors
  const typeHazard = el("typeHazard");
  const typeIncident = el("typeIncident");
  if (typeHazard)
    typeHazard.addEventListener("click", () => selectReportType("hazard"));
  if (typeIncident)
    typeIncident.addEventListener("click", () => selectReportType("incident"));

  // Multi-step form navigation
  const prevStepBtn = el("prevStepBtn");
  const nextStepBtn = el("nextStepBtn");
  const submitReportBtn = el("submitReportBtn");
  if (prevStepBtn)
    prevStepBtn.addEventListener("click", () => navigateFormStep(-1));
  if (nextStepBtn)
    nextStepBtn.addEventListener("click", () => navigateFormStep(1));
  if (submitReportBtn)
    submitReportBtn.addEventListener("submit", (e) => {
      e.preventDefault();
      submitReport(
        new FormData(submitReportBtn.closest("form") || el("reportForm")),
      );
    });

  const reportForm = el("reportForm");
  if (reportForm)
    reportForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitReport(new FormData(reportForm));
    });

  // GPS button
  const gpsBtn = el("gpsBtn");
  if (gpsBtn) gpsBtn.addEventListener("click", captureGPSForForm);

  // Filters
  [
    "filterType",
    "filterCategory",
    "filterSeverity",
    "filterStatus",
    "filterDistance",
  ].forEach((filterId) => {
    const filterEl = el(filterId);
    if (filterEl) filterEl.addEventListener("change", applyFilters);
  });
  const filterLocation = el("filterLocation");
  if (filterLocation)
    filterLocation.addEventListener("input", debounce(applyFilters, 500));

  // Filter type change updates categories
  const filterType = el("filterType");
  if (filterType)
    filterType.addEventListener("change", () => {
      updateFilterCategories(filterType.value);
    });

  // Dashboard tabs
  const dashboardTabs = el("dashboardTabs");
  if (dashboardTabs) {
    dashboardTabs.querySelectorAll("[data-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const tabName = tab.getAttribute("data-tab");
        switchDashboardTab(tabName);
      });
    });
  }

  // Update form in report detail modal
  const updateForm = el("updateForm");
  if (updateForm)
    updateForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (state.currentReportId) {
        submitUpdate(state.currentReportId, new FormData(updateForm));
      }
    });

  // Upvote / confirm buttons
  const confirmBtn = el("confirmBtn");
  if (confirmBtn)
    confirmBtn.addEventListener("click", () => {
      if (state.currentReportId) toggleUpvote(state.currentReportId);
    });

  // Keyboard: close modals and lightbox with Escape
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      // Close lightbox first if open
      const lightbox = el("imageLightbox");
      if (lightbox && lightbox.classList.contains("active")) {
        closeLightbox(e);
        return;
      }
      document
        .querySelectorAll(
          '.modal.active, .modal[style*="flex"], .modal[style*="block"]',
        )
        .forEach((modal) => {
          closeModal(modal.id);
        });
    }
  });

  // "Report Incident" CTA on home page
  document.querySelectorAll('[data-action="report"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.currentUser) {
        openModal("loginModal");
        showToast("Please log in to report an incident.", "info");
        return;
      }
      showPage("dashboardPage");
      loadDashboard();
      setTimeout(() => switchDashboardTab("new-report"), 200);
    });
  });
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

// ========================================
// AUTH
// ========================================

async function handleLogin(email, password) {
  if (!email || !password) {
    showToast("Please enter email and password.", "error");
    return;
  }
  const btn = el("loginModal")?.querySelector('button[type="submit"]');
  setButtonLoading(btn, true, "Logging in...");
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    state.currentUser = data.user;
    updateUIForAuth(data.user);
    closeModal("loginModal");
    showToast("Welcome back!", "success");
    el("loginForm")?.reset();
  } catch (err) {
    showToast("Login failed: " + err.message, "error");
  } finally {
    setButtonLoading(btn, false, "Log In");
  }
}

async function handleSignup(email, password) {
  if (!email || !password) {
    showToast("Please enter email and password.", "error");
    return;
  }
  if (password.length < 6) {
    showToast("Password must be at least 6 characters.", "error");
    return;
  }
  const btn = el("signupModal")?.querySelector('button[type="submit"]');
  setButtonLoading(btn, true, "Creating account...");
  try {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
    closeModal("signupModal");
    showToast("Account created! Check your email to confirm.", "success");
    el("signupForm")?.reset();
  } catch (err) {
    showToast("Signup failed: " + err.message, "error");
  } finally {
    setButtonLoading(btn, false, "Sign Up");
  }
}

async function handleLogout() {
  try {
    await supabase.auth.signOut();
    state.currentUser = null;
    updateUIForGuest();
    showPage("homePage");
    showToast("Logged out successfully.", "success");
  } catch (err) {
    showToast("Logout failed: " + err.message, "error");
  }
}

// ========================================
// NAVIGATION
// ========================================

function showPage(pageId) {
  const pages = ["homePage", "mapSection", "dashboardPage"];
  pages.forEach((id) => {
    const page = el(id);
    if (page) page.style.display = id === pageId ? "block" : "none";
  });

  // Update nav active states
  document.querySelectorAll("nav a, nav button").forEach((link) => {
    link.classList.remove("active");
  });

  const linkMap = {
    homePage: "homeLink",
    mapSection: "mapLink",
    dashboardPage: "dashboardLink",
  };
  const activeLink = el(linkMap[pageId]);
  if (activeLink) activeLink.classList.add("active");

  // Scroll to top
  window.scrollTo(0, 0);
}

function openModal(modalId) {
  const modal = el(modalId);
  if (!modal) return;
  modal.style.display = "flex";
  modal.setAttribute("aria-hidden", "false");
  // Focus first input
  const firstInput = modal.querySelector("input");
  if (firstInput) setTimeout(() => firstInput.focus(), 100);
}

function closeModal(modalId) {
  const modal = el(modalId);
  if (!modal) return;
  modal.style.display = "none";
  modal.setAttribute("aria-hidden", "true");
}

// ========================================
// MAP
// ========================================

function initMap() {
  if (state.map) {
    state.map.invalidateSize();
    return;
  }
  const mapEl = el("reportMap");
  if (!mapEl) return;

  state.map = L.map("reportMap").setView(
    [CONFIG.DEFAULT_LAT, CONFIG.DEFAULT_LNG],
    CONFIG.MAP_ZOOM,
  );

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(state.map);

  loadMapReports();
}

async function loadMapReports() {
  clearMapMarkers();
  const reports = await loadAllReports();
  state.allReportsCache = reports || [];
  renderFilteredReports();
}

async function loadAllReports() {
  try {
    let query = supabase.from("reports").select("*");

    if (state.activeFilters.type)
      query = query.eq("type", state.activeFilters.type);
    if (state.activeFilters.category)
      query = query.eq("category", state.activeFilters.category);
    if (state.activeFilters.severity)
      query = query.eq("severity", state.activeFilters.severity);
    if (state.activeFilters.status)
      query = query.eq("status", state.activeFilters.status);

    const { data, error } = await query.order("created_at", {
      ascending: false,
    });
    if (error) throw error;

    let reports = data || [];

    // Distance filter (client-side, requires user location)
    if (state.activeFilters.distance && state.userLocation) {
      const maxDist = parseFloat(state.activeFilters.distance);
      reports = reports.filter((r) => {
        if (!r.latitude || !r.longitude) return true;
        const dist = calculateDistance(
          state.userLocation.lat,
          state.userLocation.lng,
          r.latitude,
          r.longitude,
        );
        return dist <= maxDist;
      });
    }

    return reports;
  } catch (err) {
    showToast("Failed to load reports: " + err.message, "error");
    return [];
  }
}

function addReportMarker(report) {
  if (!state.map || !report.latitude || !report.longitude) return;

  const color =
    report.status === "resolved"
      ? "#22c55e"
      : report.type === "incident"
        ? "#ef4444"
        : "#f59e0b";

  const icon = getCategoryIcon(report.category);

  const markerHtml = `
    <div style="
      background: ${color};
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: 3px solid white;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-size: 14px;
    ">
      <i class="${icon}"></i>
    </div>
  `;

  const divIcon = L.divIcon({
    html: markerHtml,
    className: "",
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -20],
  });

  const marker = L.marker([report.latitude, report.longitude], {
    icon: divIcon,
  });

  const severityBadge = `<span style="
    background: ${getSeverityColor(report.severity)};
    color: white;
    padding: 2px 8px;
    border-radius: 12px;
    font-size: 11px;
    text-transform: uppercase;
    font-weight: 600;
  ">${report.severity || "unknown"}</span>`;

  marker.bindPopup(`
    <div style="min-width: 200px; font-family: sans-serif;">
      <strong style="font-size: 14px;">${escapeHtml(report.title)}</strong>
      <div style="margin: 6px 0; display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
        ${severityBadge}
        <span style="color: #666; font-size: 12px;">${report.category || ""}</span>
      </div>
      <p style="margin: 0 0 8px; font-size: 13px; color: #444;">${escapeHtml((report.description || "").substring(0, 100))}${(report.description || "").length > 100 ? "..." : ""}</p>
      <div style="color: #888; font-size: 11px; margin-bottom: 8px;">${getTimeAgo(report.created_at)}</div>
      <button onclick="loadReportDetail('${report.id}')" style="
        background: #3b82f6;
        color: white;
        border: none;
        padding: 6px 12px;
        border-radius: 6px;
        cursor: pointer;
        font-size: 12px;
        width: 100%;
      ">View Details</button>
    </div>
  `);

  marker.addTo(state.map);
  state.mapMarkers.push(marker);
}

function clearMapMarkers() {
  state.mapMarkers.forEach((marker) => {
    if (state.map) state.map.removeLayer(marker);
  });
  state.mapMarkers = [];
}

async function getUserLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported by your browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(new Error("Location access denied: " + err.message)),
      { timeout: 10000, enableHighAccuracy: true },
    );
  });
}

function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371; // km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function captureGPSForForm() {
  const gpsBtn = el("gpsBtn");
  const locationInput = el("reportLocation");
  setButtonLoading(gpsBtn, true, "Getting location...");
  try {
    const loc = await getUserLocation();
    state.userLocation = loc;
    if (locationInput) {
      locationInput.value = `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
      locationInput.dataset.lat = loc.lat;
      locationInput.dataset.lng = loc.lng;
    }
    showToast("Location captured!", "success");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    setButtonLoading(
      gpsBtn,
      false,
      '<i class="fas fa-location-dot"></i> Use My Location',
    );
  }
}

// ========================================
// FILTERS
// ========================================

function applyFilters() {
  state.activeFilters.type = el("filterType")?.value || "";
  state.activeFilters.category = el("filterCategory")?.value || "";
  state.activeFilters.severity = el("filterSeverity")?.value || "";
  state.activeFilters.status = el("filterStatus")?.value || "";
  state.activeFilters.location = el("filterLocation")?.value || "";
  state.activeFilters.distance = el("filterDistance")?.value || "";

  if (state.map) loadMapReports();
}

function updateFilterCategories(type) {
  const filterCategory = el("filterCategory");
  if (!filterCategory) return;
  filterCategory.innerHTML = '<option value="">All Categories</option>';
  const cats = type
    ? CATEGORIES[type] || []
    : [...CATEGORIES.hazard, ...CATEGORIES.incident];
  cats.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = cat;
    filterCategory.appendChild(opt);
  });
}

// ========================================
// REPORT FORM - MULTI-STEP
// ========================================

function selectReportType(type) {
  const typeHazard = el("typeHazard");
  const typeIncident = el("typeIncident");
  const categorySelect = el("reportCategory");

  if (typeHazard) typeHazard.classList.toggle("selected", type === "hazard");
  if (typeIncident)
    typeIncident.classList.toggle("selected", type === "incident");

  // Store selection
  const hiddenType =
    el("reportType") ||
    (() => {
      const inp = document.createElement("input");
      inp.type = "hidden";
      inp.id = "reportType";
      inp.name = "type";
      el("reportForm")?.appendChild(inp);
      return inp;
    })();
  if (hiddenType) hiddenType.value = type;

  // Update categories dropdown
  if (categorySelect) {
    categorySelect.innerHTML = '<option value="">Select a category</option>';
    (CATEGORIES[type] || []).forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      categorySelect.appendChild(opt);
    });
  }
}

function navigateFormStep(direction) {
  const newStep = state.currentFormStep + direction;
  if (newStep < 1 || newStep > state.formTotalSteps) return;

  if (direction > 0 && !validateFormStep(state.currentFormStep)) return;

  state.currentFormStep = newStep;
  updateFormStepUI();
}

function validateFormStep(step) {
  if (step === 1) {
    const type = el("reportType")?.value;
    const category = el("reportCategory")?.value;
    if (!type) {
      showToast("Please select a report type (Hazard or Incident).", "error");
      return false;
    }
    if (!category) {
      showToast("Please select a category.", "error");
      return false;
    }
    return true;
  }
  if (step === 2) {
    const title = el("reportTitle")?.value?.trim();
    const description = el("reportDescription")?.value?.trim();
    if (!title) {
      showToast("Please enter a title.", "error");
      return false;
    }
    if (!description) {
      showToast("Please enter a description.", "error");
      return false;
    }
    const severity = document.querySelector('input[name="severity"]:checked');
    if (!severity) {
      showToast("Please select a severity level.", "error");
      return false;
    }
    return true;
  }
  return true;
}

function updateFormStepUI() {
  const totalSteps = state.formTotalSteps;
  const currentStep = state.currentFormStep;

  // Show/hide step panels
  for (let i = 1; i <= totalSteps; i++) {
    const stepEl = el(`formStep${i}`);
    if (stepEl) stepEl.style.display = i === currentStep ? "block" : "none";
  }

  // Update step indicators
  const indicators = el("stepIndicators");
  if (indicators) {
    indicators.querySelectorAll("[data-step]").forEach((ind) => {
      const stepNum = parseInt(ind.getAttribute("data-step"));
      ind.classList.toggle("active", stepNum === currentStep);
      ind.classList.toggle("completed", stepNum < currentStep);
    });
  }

  // Prev/Next/Submit buttons
  const prevBtn = el("prevStepBtn");
  const nextBtn = el("nextStepBtn");
  const submitBtn = el("submitReportBtn");

  if (prevBtn) prevBtn.style.display = currentStep > 1 ? "inline-flex" : "none";
  if (nextBtn)
    nextBtn.style.display = currentStep < totalSteps ? "inline-flex" : "none";
  if (submitBtn)
    submitBtn.style.display =
      currentStep === totalSteps ? "inline-flex" : "none";
}

// ========================================
// REPORTS CRUD
// ========================================

async function submitReport(formData) {
  if (!state.currentUser) {
    showToast("Please log in to submit a report.", "error");
    openModal("loginModal");
    return;
  }

  const type = el("reportType")?.value || formData.get("type");
  const category = el("reportCategory")?.value || formData.get("category");
  const title =
    el("reportTitle")?.value?.trim() || formData.get("title")?.trim();
  const description =
    el("reportDescription")?.value?.trim() ||
    formData.get("description")?.trim();
  const severityEl = document.querySelector('input[name="severity"]:checked');
  const severity = severityEl ? severityEl.value : formData.get("severity");
  const locationInput = el("reportLocation");
  const locationText =
    locationInput?.value?.trim() || formData.get("location_text")?.trim();
  const lat = locationInput?.dataset?.lat
    ? parseFloat(locationInput.dataset.lat)
    : null;
  const lng = locationInput?.dataset?.lng
    ? parseFloat(locationInput.dataset.lng)
    : null;

  if (!type || !category || !title || !description || !severity) {
    showToast("Please fill in all required fields.", "error");
    return;
  }

  const submitBtn = el("submitReportBtn");
  setButtonLoading(submitBtn, true, "Submitting...");

  try {
    // Handle photo upload
    let photoUrl = null;
    const photoFile = el("reportPhoto")?.files?.[0];
    if (photoFile) {
      const ext = photoFile.name.split(".").pop();
      const fileName = `reports/${state.currentUser.id}/${Date.now()}.${ext}`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from("report-photos")
        .upload(fileName, photoFile, { upsert: true });
      if (!uploadError && uploadData) {
        const { data: urlData } = supabase.storage
          .from("report-photos")
          .getPublicUrl(fileName);
        photoUrl = urlData?.publicUrl || null;
      }
    }

    const { data, error } = await supabase
      .from("reports")
      .insert([
        {
          reporter_id: state.currentUser.id,
          type,
          category,
          title,
          description,
          severity,
          location_text: locationText || null,
          latitude: lat,
          longitude: lng,
          photo_url: photoUrl,
          status: "reported",
          upvotes: 0,
        },
      ])
      .select()
      .single();

    if (error) throw error;

    showToast("Report submitted successfully!", "success");
    el("reportForm")?.reset();
    state.currentFormStep = 1;
    updateFormStepUI();

    // Reset type selection
    el("typeHazard")?.classList.remove("selected");
    el("typeIncident")?.classList.remove("selected");
    if (el("reportType")) el("reportType").value = "";

    // Reload if map is visible
    if (state.map) loadMapReports();

    await loadStats();

    // Generate and show QR code
    if (data?.id) {
      const qrUrl = generateQRCode(data.id);
      showToast(
        `Report created! <a href="${qrUrl}" target="_blank">View QR</a>`,
        "success",
      );
    }

    // Switch to my-reports tab
    switchDashboardTab("my-reports");
    await loadMyReports();
  } catch (err) {
    showToast("Failed to submit report: " + err.message, "error");
  } finally {
    setButtonLoading(submitBtn, false, "Submit Report");
  }
}

async function loadMyReports() {
  if (!state.currentUser) return;

  const container = el("myReportsList");
  if (!container) return;

  container.innerHTML =
    '<div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Loading your reports...</div>';

  try {
    const { data, error } = await supabase
      .from("reports")
      .select("*")
      .eq("reporter_id", state.currentUser.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    if (!data || data.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <i class="fas fa-clipboard-list" style="font-size: 2rem; color: #9ca3af; margin-bottom: 1rem;"></i>
          <p>You haven't submitted any reports yet.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = data
      .map((report) => renderReportCard(report, true))
      .join("");

    // Attach card listeners
    container.querySelectorAll("[data-report-id]").forEach((card) => {
      const id = card.getAttribute("data-report-id");
      card
        .querySelector(".view-report-btn")
        ?.addEventListener("click", () => loadReportDetail(id));
      card
        .querySelector(".delete-report-btn")
        ?.addEventListener("click", () => deleteReport(id));
      card
        .querySelector(".status-select")
        ?.addEventListener("change", (e) =>
          updateReportStatus(id, e.target.value),
        );
    });
  } catch (err) {
    container.innerHTML = `<div class="error-state">Failed to load reports: ${escapeHtml(err.message)}</div>`;
  }
}

function renderReportCard(report, showActions = false) {
  const severityColor = getSeverityColor(report.severity);
  const statusColor = getStatusColor(report.status);
  const icon = getCategoryIcon(report.category);

  return `
    <div class="report-card" data-report-id="${report.id}">
      <div class="report-card-header">
        <div class="report-card-icon" style="background: ${severityColor}20; color: ${severityColor};">
          <i class="${icon}"></i>
        </div>
        <div class="report-card-meta">
          <h3 class="report-card-title">${escapeHtml(report.title)}</h3>
          <div class="report-card-badges">
            <span class="badge" style="background: ${severityColor}20; color: ${severityColor}; border: 1px solid ${severityColor}40;">
              ${report.severity}
            </span>
            <span class="badge" style="background: ${statusColor}20; color: ${statusColor}; border: 1px solid ${statusColor}40;">
              ${report.status?.replace("_", " ")}
            </span>
            <span class="badge badge-type">${report.type}</span>
          </div>
        </div>
      </div>
      <p class="report-card-desc">${escapeHtml((report.description || "").substring(0, 120))}${(report.description || "").length > 120 ? "..." : ""}</p>
      <div class="report-card-footer">
        <span class="report-card-time"><i class="fas fa-clock"></i> ${getTimeAgo(report.created_at)}</span>
        ${report.location_text ? `<span class="report-card-location"><i class="fas fa-map-marker-alt"></i> ${escapeHtml(report.location_text.substring(0, 40))}</span>` : ""}
        <span class="report-card-upvotes"><i class="fas fa-thumbs-up"></i> ${report.upvotes || 0}</span>
      </div>
      ${
        showActions
          ? `
        <div class="report-card-actions">
          <button class="btn btn-sm btn-secondary view-report-btn">
            <i class="fas fa-eye"></i> View
          </button>
          <select class="status-select form-select-sm" aria-label="Update status">
            <option value="reported" ${report.status === "reported" ? "selected" : ""}>Reported</option>
            <option value="in_progress" ${report.status === "in_progress" ? "selected" : ""}>In Progress</option>
            <option value="resolved" ${report.status === "resolved" ? "selected" : ""}>Resolved</option>
          </select>
          <button class="btn btn-sm btn-danger delete-report-btn">
            <i class="fas fa-trash"></i>
          </button>
        </div>
      `
          : `
        <button class="btn btn-sm btn-secondary view-report-btn" onclick="loadReportDetail('${report.id}')">
          <i class="fas fa-eye"></i> View Details
        </button>
      `
      }
    </div>
  `;
}

async function deleteReport(id) {
  if (
    !confirm(
      "Are you sure you want to delete this report? This cannot be undone.",
    )
  )
    return;
  try {
    const { error } = await supabase
      .from("reports")
      .delete()
      .eq("id", id)
      .eq("reporter_id", state.currentUser.id);
    if (error) throw error;
    showToast("Report deleted.", "success");
    await loadMyReports();
    await loadMyStats();
    if (state.map) loadMapReports();
  } catch (err) {
    showToast("Failed to delete report: " + err.message, "error");
  }
}

async function updateReportStatus(id, status) {
  try {
    const { error } = await supabase
      .from("reports")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("reporter_id", state.currentUser.id);
    if (error) throw error;
    showToast("Status updated!", "success");
    if (state.map) loadMapReports();
  } catch (err) {
    showToast("Failed to update status: " + err.message, "error");
  }
}

// ========================================
// REPORT DETAIL
// ========================================

async function loadReportDetail(id) {
  state.currentReportId = id;

  // Close any existing map instance in detail
  if (state.detailMap) {
    state.detailMap.remove();
    state.detailMap = null;
    state.detailMarker = null;
  }

  openModal("reportDetailModal");

  // Set loading states
  const fields = [
    "detailTitle",
    "detailType",
    "detailCategory",
    "detailSeverity",
    "detailStatus",
    "detailDescription",
    "detailLocation",
    "detailDate",
  ];
  fields.forEach((f) => {
    if (el(f)) el(f).textContent = "Loading...";
  });

  try {
    const { data: report, error } = await supabase
      .from("reports")
      .select("*")
      .eq("id", id)
      .single();
    if (error) throw error;

    // Populate detail fields
    if (el("detailTitle")) el("detailTitle").textContent = report.title;
    if (el("detailType")) {
      el("detailType").textContent = report.type;
      el("detailType").className = `badge badge-type badge-${report.type}`;
    }
    if (el("detailCategory"))
      el("detailCategory").textContent = report.category || "-";
    if (el("detailSeverity")) {
      el("detailSeverity").textContent = report.severity;
      el("detailSeverity").style.color = getSeverityColor(report.severity);
    }
    if (el("detailStatus")) {
      el("detailStatus").textContent = (report.status || "").replace("_", " ");
      el("detailStatus").style.color = getStatusColor(report.status);
    }
    if (el("detailDescription"))
      el("detailDescription").textContent = report.description || "-";
    if (el("detailLocation"))
      el("detailLocation").textContent =
        report.location_text || "No location specified";
    if (el("detailDate"))
      el("detailDate").textContent = formatDate(report.created_at);

    // Photo (clickable for lightbox)
    const photoEl = el("detailPhoto");
    if (photoEl) {
      if (report.photo_url) {
        const img = document.createElement("img");
        img.src = report.photo_url;
        img.alt = "Report photo";
        img.style.cssText =
          "max-width:100%; border-radius:8px; cursor:zoom-in;";
        img.addEventListener("click", () => openLightbox(report.photo_url));
        photoEl.innerHTML = "";
        photoEl.appendChild(img);
      } else {
        photoEl.innerHTML = "";
      }
    }

    // Upvote count
    const upvoteCount = el("upvoteCount");
    if (upvoteCount) upvoteCount.textContent = report.upvotes || 0;

    // Upvote button state
    await loadUpvoteStatus(id);

    // Detail mini-map
    if (report.latitude && report.longitude) {
      setTimeout(() => {
        const mapContainer = el("detailMap");
        if (!mapContainer) return;
        mapContainer.style.display = "block";
        state.detailMap = L.map("detailMap").setView(
          [report.latitude, report.longitude],
          15,
        );
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap",
        }).addTo(state.detailMap);
        state.detailMarker = L.marker([
          report.latitude,
          report.longitude,
        ]).addTo(state.detailMap);
      }, 300);
    } else {
      const mapContainer = el("detailMap");
      if (mapContainer) mapContainer.style.display = "none";
    }

    // Load updates
    await loadReportUpdates(id);

    // QR code
    const qrContainer = el("detailQR");
    if (qrContainer) {
      const qrUrl = generateQRCode(id);
      qrContainer.innerHTML = `<img src="${qrUrl}" alt="QR code for this report" style="width:${CONFIG.QR_SIZE / 3}px; height:${CONFIG.QR_SIZE / 3}px;">`;
    }

    // Show/hide update form for logged-in users
    const updateFormWrap =
      el("updateForm")?.closest(".update-form-wrap") || el("updateForm");
    if (updateFormWrap)
      updateFormWrap.style.display = state.currentUser ? "block" : "none";
  } catch (err) {
    showToast("Failed to load report: " + err.message, "error");
    closeModal("reportDetailModal");
  }
}

async function loadReportUpdates(reportId) {
  const updatesEl = el("detailUpdates");
  if (!updatesEl) return;

  updatesEl.innerHTML =
    '<div style="color:#9ca3af; font-size:14px;">Loading updates...</div>';

  try {
    const { data, error } = await supabase
      .from("report_updates")
      .select("*")
      .eq("report_id", reportId)
      .order("created_at", { ascending: true });
    if (error) throw error;

    if (!data || data.length === 0) {
      updatesEl.innerHTML =
        '<div style="color:#9ca3af; font-size:14px; text-align:center; padding:1rem;">No updates yet.</div>';
      return;
    }

    updatesEl.innerHTML = data
      .map(
        (upd) => `
      <div class="update-item" style="border-left: 3px solid ${getUpdateTypeColor(upd.update_type)}; padding: 10px 14px; margin-bottom: 10px; background: #f9fafb; border-radius: 0 8px 8px 0;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
          <span style="font-weight:600; font-size:13px;">${escapeHtml(upd.reporter_name || "Anonymous")}</span>
          <span style="font-size:11px; color:#9ca3af;">${getTimeAgo(upd.created_at)}</span>
        </div>
        <p style="margin: 6px 0 0; font-size:13px; color:#374151;">${escapeHtml(upd.description || "")}</p>
        ${upd.photo_url ? `<img src="${escapeHtml(upd.photo_url)}" alt="Update photo" style="max-width:100%; margin-top:8px; border-radius:6px;">` : ""}
        <span style="font-size:11px; color:${getUpdateTypeColor(upd.update_type)}; text-transform:uppercase; font-weight:600;">${upd.update_type}</span>
      </div>
    `,
      )
      .join("");
  } catch (err) {
    updatesEl.innerHTML = `<div style="color:#ef4444; font-size:14px;">Failed to load updates.</div>`;
  }
}

function getUpdateTypeColor(type) {
  const colors = {
    info: "#3b82f6",
    confirmation: "#f59e0b",
    resolved: "#22c55e",
  };
  return colors[type] || "#6b7280";
}

// ========================================
// UPDATES & UPVOTES
// ========================================

async function submitUpdate(reportId, formData) {
  if (!state.currentUser) {
    showToast("Please log in to submit an update.", "error");
    return;
  }

  const description =
    formData.get("description")?.trim() ||
    el("updateDescription")?.value?.trim();
  const updateType =
    formData.get("update_type") || el("updateType")?.value || "info";
  const reporterName =
    formData.get("reporter_name") || el("updateName")?.value?.trim() || "";
  const reporterPhone =
    formData.get("reporter_phone") || el("updatePhone")?.value?.trim() || "";

  if (!description) {
    showToast("Please enter an update description.", "error");
    return;
  }

  const submitBtn = el("updateForm")?.querySelector('button[type="submit"]');
  setButtonLoading(submitBtn, true, "Submitting...");

  try {
    // Capture location for update
    let lat = null,
      lng = null;
    try {
      const loc = await getUserLocation();
      lat = loc.lat;
      lng = loc.lng;
    } catch (_) {
      /* location optional for updates */
    }

    const { error } = await supabase.from("report_updates").insert([
      {
        report_id: reportId,
        user_id: state.currentUser.id,
        reporter_name: reporterName || state.currentUser.email,
        reporter_phone: reporterPhone || null,
        description,
        latitude: lat,
        longitude: lng,
        update_type: updateType,
      },
    ]);

    if (error) throw error;

    showToast("Update submitted!", "success");
    el("updateForm")?.reset();
    await loadReportUpdates(reportId);
  } catch (err) {
    showToast("Failed to submit update: " + err.message, "error");
  } finally {
    setButtonLoading(submitBtn, false, "Submit Update");
  }
}

async function toggleUpvote(reportId) {
  if (!state.currentUser) {
    showToast("Please log in to upvote.", "error");
    openModal("loginModal");
    return;
  }

  const confirmBtn = el("confirmBtn");
  if (confirmBtn) confirmBtn.disabled = true;

  try {
    // Check if already upvoted
    const { data: existing } = await supabase
      .from("report_upvotes")
      .select("id")
      .eq("report_id", reportId)
      .eq("user_id", state.currentUser.id)
      .single();

    if (existing) {
      // Remove upvote
      await supabase
        .from("report_upvotes")
        .delete()
        .eq("report_id", reportId)
        .eq("user_id", state.currentUser.id);

      // Decrement
      const { data: rep } = await supabase
        .from("reports")
        .select("upvotes")
        .eq("id", reportId)
        .single();
      const newCount = Math.max(0, (rep?.upvotes || 1) - 1);
      await supabase
        .from("reports")
        .update({ upvotes: newCount })
        .eq("id", reportId);
      if (el("upvoteCount")) el("upvoteCount").textContent = newCount;
      if (confirmBtn) {
        confirmBtn.classList.remove("upvoted");
        confirmBtn.title = "Upvote";
      }
      showToast("Upvote removed.", "info");
    } else {
      // Add upvote
      await supabase
        .from("report_upvotes")
        .insert([{ report_id: reportId, user_id: state.currentUser.id }]);

      // Increment
      const { data: rep } = await supabase
        .from("reports")
        .select("upvotes")
        .eq("id", reportId)
        .single();
      const newCount = (rep?.upvotes || 0) + 1;
      await supabase
        .from("reports")
        .update({ upvotes: newCount })
        .eq("id", reportId);
      if (el("upvoteCount")) el("upvoteCount").textContent = newCount;
      if (confirmBtn) {
        confirmBtn.classList.add("upvoted");
        confirmBtn.title = "Remove upvote";
      }
      showToast("Thanks for confirming!", "success");
    }
  } catch (err) {
    showToast("Failed to update vote: " + err.message, "error");
  } finally {
    if (confirmBtn) confirmBtn.disabled = false;
  }
}

async function loadUpvoteStatus(reportId) {
  const confirmBtn = el("confirmBtn");
  if (!confirmBtn || !state.currentUser) return;

  try {
    const { data } = await supabase
      .from("report_upvotes")
      .select("id")
      .eq("report_id", reportId)
      .eq("user_id", state.currentUser.id)
      .single();

    if (data) {
      confirmBtn.classList.add("upvoted");
      confirmBtn.title = "Remove upvote";
    } else {
      confirmBtn.classList.remove("upvoted");
      confirmBtn.title = "Upvote";
    }
  } catch (_) {
    confirmBtn.classList.remove("upvoted");
  }
}

// ========================================
// QR CODES
// ========================================

function generateQRCode(reportId) {
  const reportUrl = encodeURIComponent(
    `${window.location.origin}${window.location.pathname}?report=${reportId}`,
  );
  return `https://api.qrserver.com/v1/create-qr-code/?size=${CONFIG.QR_SIZE}x${CONFIG.QR_SIZE}&data=${reportUrl}`;
}

function checkQRScan() {
  const params = new URLSearchParams(window.location.search);
  const reportId = params.get("report");
  if (reportId) {
    // Wait for page to settle, then load report
    setTimeout(() => loadReportDetail(reportId), 500);
  }
}

// ========================================
// STATS
// ========================================

async function loadStats() {
  try {
    const [{ count: total }, { count: resolved }, { count: active }] =
      await Promise.all([
        supabase.from("reports").select("*", { count: "exact", head: true }),
        supabase
          .from("reports")
          .select("*", { count: "exact", head: true })
          .eq("status", "resolved"),
        supabase
          .from("reports")
          .select("*", { count: "exact", head: true })
          .neq("status", "resolved"),
      ]);

    if (el("statReports")) el("statReports").textContent = total || 0;
    if (el("statResolved")) el("statResolved").textContent = resolved || 0;
    if (el("statActive")) el("statActive").textContent = active || 0;

    // Members count (approximate from unique reporter IDs)
    const { data: reporterData } = await supabase
      .from("reports")
      .select("reporter_id");
    const uniqueReporters = new Set(
      (reporterData || []).map((r) => r.reporter_id),
    ).size;
    if (el("statMembers")) el("statMembers").textContent = uniqueReporters || 0;
  } catch (err) {
    console.error("Failed to load stats:", err);
  }
}

async function loadMyStats() {
  if (!state.currentUser) return;

  try {
    const [{ count: total }, { count: pending }, { count: resolved }] =
      await Promise.all([
        supabase
          .from("reports")
          .select("*", { count: "exact", head: true })
          .eq("reporter_id", state.currentUser.id),
        supabase
          .from("reports")
          .select("*", { count: "exact", head: true })
          .eq("reporter_id", state.currentUser.id)
          .eq("status", "reported"),
        supabase
          .from("reports")
          .select("*", { count: "exact", head: true })
          .eq("reporter_id", state.currentUser.id)
          .eq("status", "resolved"),
      ]);

    if (el("myReportsCount")) el("myReportsCount").textContent = total || 0;
    if (el("myPendingCount")) el("myPendingCount").textContent = pending || 0;
    if (el("myResolvedCount"))
      el("myResolvedCount").textContent = resolved || 0;
  } catch (err) {
    console.error("Failed to load my stats:", err);
  }
}

// ========================================
// DASHBOARD
// ========================================

async function loadDashboard() {
  if (!state.currentUser) {
    showPage("homePage");
    openModal("loginModal");
    return;
  }

  state.currentFormStep = 1;
  updateFormStepUI();
  await Promise.all([loadMyReports(), loadMyStats()]);
}

function switchDashboardTab(tabName) {
  const tabs = el("dashboardTabs")?.querySelectorAll("[data-tab]") || [];
  tabs.forEach((tab) => {
    tab.classList.toggle("active", tab.getAttribute("data-tab") === tabName);
  });

  // Show/hide tab content panels
  document.querySelectorAll("[data-tab-panel]").forEach((panel) => {
    panel.style.display =
      panel.getAttribute("data-tab-panel") === tabName ? "block" : "none";
  });
}

// ========================================
// UTILITIES
// ========================================

function showToast(message, type = "info") {
  let container = document.getElementById("toastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "toastContainer";
    container.style.cssText = `
      position: fixed;
      top: 80px;
      right: 20px;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-width: 320px;
    `;
    document.body.appendChild(container);
  }

  const colors = {
    success: {
      bg: "#f0fdf4",
      border: "#86efac",
      text: "#166534",
      icon: "fa-circle-check",
    },
    error: {
      bg: "#fef2f2",
      border: "#fca5a5",
      text: "#991b1b",
      icon: "fa-circle-xmark",
    },
    info: {
      bg: "#eff6ff",
      border: "#93c5fd",
      text: "#1e40af",
      icon: "fa-circle-info",
    },
    warning: {
      bg: "#fffbeb",
      border: "#fcd34d",
      text: "#92400e",
      icon: "fa-triangle-exclamation",
    },
  };
  const style = colors[type] || colors.info;

  const toast = document.createElement("div");
  toast.setAttribute("role", "alert");
  toast.style.cssText = `
    background: ${style.bg};
    border: 1px solid ${style.border};
    color: ${style.text};
    padding: 12px 16px;
    border-radius: 10px;
    font-size: 14px;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.12);
    animation: slideIn 0.2s ease;
    max-width: 100%;
    word-break: break-word;
  `;
  toast.innerHTML = `
    <i class="fas ${style.icon}" style="margin-top: 2px; flex-shrink:0;"></i>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transition = "opacity 0.3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function formatDate(dateString) {
  if (!dateString) return "-";
  try {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (_) {
    return dateString;
  }
}

function getTimeAgo(dateString) {
  if (!dateString) return "";
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now - date;
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return "just now";
  if (diffMins < 60)
    return `${diffMins} minute${diffMins !== 1 ? "s" : ""} ago`;
  if (diffHours < 24)
    return `${diffHours} hour${diffHours !== 1 ? "s" : ""} ago`;
  if (diffDays < 30) return `${diffDays} day${diffDays !== 1 ? "s" : ""} ago`;
  return formatDate(dateString);
}

function getSeverityColor(severity) {
  const colors = {
    low: "#22c55e",
    medium: "#f59e0b",
    high: "#f97316",
    critical: "#ef4444",
  };
  return colors[severity] || "#6b7280";
}

function getStatusColor(status) {
  const colors = {
    reported: "#3b82f6",
    in_progress: "#f59e0b",
    resolved: "#22c55e",
  };
  return colors[status] || "#6b7280";
}

function getCategoryIcon(category) {
  const icons = {
    Pothole: "fas fa-road",
    "Broken Light": "fas fa-lightbulb",
    Flooding: "fas fa-water",
    "Damaged Infrastructure": "fas fa-hammer",
    "Fallen Tree": "fas fa-tree",
    "Gas Leak": "fas fa-smog",
    "Other Hazard": "fas fa-triangle-exclamation",
    "Suspicious Activity": "fas fa-user-secret",
    Theft: "fas fa-hand-holding",
    Vandalism: "fas fa-spray-can",
    "Noise Complaint": "fas fa-volume-high",
    "Traffic Accident": "fas fa-car-burst",
    Fire: "fas fa-fire",
    "Other Incident": "fas fa-circle-exclamation",
  };
  return icons[category] || "fas fa-map-marker-alt";
}

function escapeHtml(str) {
  if (!str) return "";
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function setButtonLoading(btn, isLoading, loadingText) {
  if (!btn) return;
  if (isLoading) {
    btn.disabled = true;
    btn._originalHtml = btn.innerHTML;
    btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${loadingText}`;
  } else {
    btn.disabled = false;
    btn.innerHTML = btn._originalHtml || loadingText;
  }
}

// ========================================
// TOAST ANIMATION (injected once)
// ========================================

(function injectToastStyles() {
  const style = document.createElement("style");
  style.textContent = `
    @keyframes slideIn {
      from { transform: translateX(120%); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
  `;
  document.head.appendChild(style);
})();

// ========================================
// BOOT
// ========================================

// ========================================
// GLOBAL HELPERS (called from HTML onclick)
// ========================================

function handleReportClick() {
  if (!state.currentUser) {
    openModal("loginModal");
    showToast("Please log in to report an issue.", "info");
    return;
  }
  showPage("dashboardPage");
  loadDashboard();
  setTimeout(() => switchDashboardTab("submitReport"), 200);
}

function quickReport(type, category) {
  if (!state.currentUser) {
    openModal("loginModal");
    showToast("Please log in to report an issue.", "info");
    return;
  }
  showPage("dashboardPage");
  loadDashboard();
  setTimeout(() => {
    switchDashboardTab("submitReport");
    selectReportType(type);
    const catSelect = el("reportCategory");
    if (catSelect) catSelect.value = category;
  }, 200);
}

function captureGPS() {
  captureGPSForForm();
}

function switchTab(tabName) {
  switchDashboardTab(tabName);
}

// ========================================
// THEME TOGGLE (Dark / Light)
// ========================================

function initTheme() {
  const saved = localStorage.getItem("safehood-theme") || "dark";
  applyTheme(saved);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";
  applyTheme(next);
  localStorage.setItem("safehood-theme", next);
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const icon = el("themeIcon");
  if (icon) {
    icon.className = theme === "dark" ? "fa-solid fa-sun" : "fa-solid fa-moon";
  }
}

// ========================================
// SEARCH + SORT
// ========================================

function initSearchAndSort() {
  const searchInput = el("searchInput");
  if (searchInput) {
    searchInput.addEventListener(
      "input",
      debounce(() => {
        state.searchQuery = searchInput.value.trim().toLowerCase();
        renderFilteredReports();
      }, 300),
    );
  }

  const sortBy = el("sortBy");
  if (sortBy) {
    sortBy.addEventListener("change", () => {
      state.sortBy = sortBy.value;
      renderFilteredReports();
    });
  }
}

function sortReports(reports) {
  const sorted = [...reports];
  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };

  switch (state.sortBy) {
    case "newest":
      sorted.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      break;
    case "oldest":
      sorted.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      break;
    case "severity":
      sorted.sort(
        (a, b) =>
          (severityOrder[a.severity] ?? 4) - (severityOrder[b.severity] ?? 4),
      );
      break;
    case "upvotes":
      sorted.sort((a, b) => (b.upvotes || 0) - (a.upvotes || 0));
      break;
    case "distance":
      if (state.userLocation) {
        sorted.sort((a, b) => {
          const dA =
            a.latitude && a.longitude
              ? calculateDistance(
                  state.userLocation.lat,
                  state.userLocation.lng,
                  a.latitude,
                  a.longitude,
                )
              : 99999;
          const dB =
            b.latitude && b.longitude
              ? calculateDistance(
                  state.userLocation.lat,
                  state.userLocation.lng,
                  b.latitude,
                  b.longitude,
                )
              : 99999;
          return dA - dB;
        });
      }
      break;
  }
  return sorted;
}

function filterBySearch(reports) {
  if (!state.searchQuery) return reports;
  return reports.filter((r) => {
    const title = (r.title || "").toLowerCase();
    const desc = (r.description || "").toLowerCase();
    const cat = (r.category || "").toLowerCase();
    return (
      title.includes(state.searchQuery) ||
      desc.includes(state.searchQuery) ||
      cat.includes(state.searchQuery)
    );
  });
}

function renderFilteredReports() {
  let reports = filterBySearch(state.allReportsCache);
  reports = sortReports(reports);

  // Update map markers
  clearMapMarkers();
  reports.forEach((r) => addReportMarker(r));

  // Update card list below map
  const listEl = el("mapReportsList");
  if (listEl) {
    if (reports.length === 0) {
      listEl.innerHTML =
        '<div style="text-align:center; padding:2rem; color:var(--text-muted); font-size:0.9rem;">No reports match your filters.</div>';
    } else {
      listEl.innerHTML = reports
        .map((r) => renderReportCard(r, false))
        .join("");
      listEl.querySelectorAll("[data-report-id]").forEach((card) => {
        const id = card.getAttribute("data-report-id");
        card.addEventListener("click", () => loadReportDetail(id));
      });
    }
  }
}

// ========================================
// IMAGE LIGHTBOX
// ========================================

function openLightbox(src) {
  const lightbox = el("imageLightbox");
  const img = el("lightboxImg");
  if (!lightbox || !img) return;
  img.src = src;
  lightbox.classList.add("active");
  document.body.style.overflow = "hidden";
}

function closeLightbox(e) {
  const lightbox = el("imageLightbox");
  if (!lightbox) return;
  // Only close if clicking backdrop or close button, not the image itself
  if (e && e.target.tagName === "IMG") return;
  lightbox.classList.remove("active");
  document.body.style.overflow = "";
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initialize();
  initSearchAndSort();
});
