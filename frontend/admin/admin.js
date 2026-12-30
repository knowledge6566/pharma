const API_BASE = window.MEDIWEB_API_BASE || ((window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") ? "http://localhost:8791/api" : "https://mediweb-api.shauryabolgerr.workers.dev/api");
const TOKEN_KEY = "mediweb_admin_token";

let adminToken = localStorage.getItem(TOKEN_KEY);
let allPlans = [];
let allPharmacies = [];
let pharmacySearchTimer = null;
let allSubscriptions = [];
let subscriptionSearchTimer = null;
const $ = (id) => document.getElementById(id);

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
      ...options.headers
    }
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401) {
    logout();
    throw new Error(data.message || "Your session has expired.");
  }

  if (!response.ok) {
    throw new Error(data.message || "Something went wrong.");
  }

  return data;
}

// LOGIN

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const button = $("loginBtn");
  const error = $("loginError");

  button.disabled = true;
  button.textContent = "Signing in...";
  error.textContent = "";

  try {
    const result = await apiRequest("/auth/login", {
      method: "POST",
      headers: {},
      body: JSON.stringify({
        email: $("adminEmail").value.trim(),
        password: $("adminPassword").value
      })
    });

    if (!result.token || result.user?.role !== "admin") {
      throw new Error("Administrator access is required.");
    }

    adminToken = result.token;
    localStorage.setItem(TOKEN_KEY, adminToken);

    await verifyAdmin();
  } catch (err) {
    error.textContent = err.message;
    adminToken = null;
    localStorage.removeItem(TOKEN_KEY);
  } finally {
    button.disabled = false;
    button.textContent = "Sign in to dashboard";
  }
});

// VERIFY ADMIN SESSION

async function verifyAdmin() {
  if (!adminToken) {
    showLogin();
    return;
  }

  try {
    const result = await apiRequest("/protected");

    if (result.user?.role !== "admin") {
      throw new Error("Admin access required.");
    }

    showDashboard();
    await loadDashboard();
  } catch (err) {
    adminToken = null;
    localStorage.removeItem(TOKEN_KEY);
    showLogin();
    $("loginError").textContent = err.message;
  }
}

function showLogin() {
  $("loginScreen").classList.remove("hidden");
  $("dashboard").classList.add("hidden");
}

function showDashboard() {
  $("loginScreen").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
}

// LOGOUT

function logout() {
  adminToken = null;
  allPlans = [];
  localStorage.removeItem(TOKEN_KEY);
  $("adminPassword").value = "";
  showLogin();
}

$("logoutBtn").addEventListener("click", logout);

// NAVIGATION

function openPage(page) {
  const validPages = ["overview", "plans", "pharmacies", "subscriptions", "owners", "payments"];

  if (!validPages.includes(page)) return;

  document.querySelectorAll(".page").forEach((section) => {
    section.classList.add("hidden");
  });

  $(`${page}Page`).classList.remove("hidden");

  document.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  const titles = {
  overview: "Overview",
  plans: "Subscription Plans",
  pharmacies: "Pharmacies",
  subscriptions: "Subscriptions",
  owners: "Registered Owners",
  payments: "Payments"
};
  $("pageTitle").textContent = titles[page];
  $("breadcrumb").textContent = titles[page];

  if (page === "plans") loadPlans();
if (page === "pharmacies") loadPharmacies();
if (page === "subscriptions") loadSubscriptions();
if (page === "owners") loadRegisteredOwners();
if (page === "payments") loadPayments();
}

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => openPage(button.dataset.page));
});

document.querySelectorAll("[data-goto]").forEach((button) => {
  button.addEventListener("click", () => openPage(button.dataset.goto));
});

// LOAD DASHBOARD

async function loadDashboard() {
  try {
    await Promise.all([
      loadPlans(),
      loadDashboardCounts()
    ]);
  } catch (err) {
    console.error("Dashboard loading error:", err);
  }
}

async function loadDashboardCounts() {
  try {
    const [pharmacyResult, subscriptionResult] = await Promise.all([
      apiRequest("/admin/pharmacies"),
      apiRequest("/admin/subscriptions")
    ]);

    $("totalPharmacies").textContent =
      (pharmacyResult.pharmacies || []).length;

    $("totalSubscriptions").textContent =
      (subscriptionResult.subscriptions || []).length;

  } catch (err) {
    console.error("Dashboard counts error:", err);
    $("totalPharmacies").textContent = "Error";
    $("totalSubscriptions").textContent = "Error";
  }
}

// LOAD ALL PLANS (ADMIN)

async function loadPlans() {
  const container = $("planGrid");
  container.innerHTML = '<p class="muted">Loading plans...</p>';

  try {
    const result = await apiRequest("/plans/admin/all");

    allPlans = result.plans || [];

    const activePlans = allPlans.filter((plan) => Number(plan.is_active) === 1);

    $("totalPlans").textContent = activePlans.length;


    renderPlans();
    renderOverviewPlans();
  } catch (err) {
    container.innerHTML = `<p class="muted">${escapeHTML(err.message)}</p>`;
    showMessage(err.message, true);
  }
}

// RENDER PLAN CARDS

function renderPlans() {
  const container = $("planGrid");

  if (!allPlans.length) {
    container.innerHTML = '<p class="muted">No subscription plans found.</p>';
    return;
  }

  container.innerHTML = allPlans.map((plan) => {
    const active = Number(plan.is_active) === 1;

    const features = Array.isArray(plan.features)
      ? plan.features
      : [];

    return `
      <article class="plan-card">
        <span class="plan-status ${active ? "" : "inactive"}">
          ${active ? "ACTIVE" : "INACTIVE"}
        </span>

        <h3 style="margin-top:15px">${escapeHTML(plan.name)}</h3>

        <div class="plan-price">
          ₹${Number(plan.monthly_price).toLocaleString("en-IN")}
          <small>/ month</small>
        </div>

        <ul>
          ${features.map((feature) => `
            <li>✓ ${escapeHTML(feature)}</li>
          `).join("")}
        </ul>

        <div class="plan-actions">
          <button type="button" data-edit="${escapeHTML(plan.id)}">
            Edit plan
          </button>

          <button type="button" data-toggle="${escapeHTML(plan.id)}">
            ${active ? "Deactivate" : "Activate"}
          </button>
        </div>
      </article>
    `;
  }).join("");

  container.querySelectorAll("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => {
      editPlan(button.dataset.edit);
    });
  });

  container.querySelectorAll("[data-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      togglePlan(button.dataset.toggle);
    });
  });
}

// OVERVIEW PLAN LIST

function renderOverviewPlans() {
  const container = $("overviewPlans");

  const activePlans = allPlans.filter(
    (plan) => Number(plan.is_active) === 1
  );

  if (!activePlans.length) {
    container.innerHTML = '<p class="muted">No active plans.</p>';
    return;
  }

  container.innerHTML = activePlans.map((plan) => `
    <div class="plan-list-item">
      <strong>${escapeHTML(plan.name)}</strong>
      <small>₹${Number(plan.monthly_price).toLocaleString("en-IN")} / month</small>
    </div>
  `).join("");
}

// CREATE PLAN

$("addPlanBtn").addEventListener("click", () => {
  resetPlanForm();
  $("planFormCard").classList.remove("hidden");
  $("planFormCard").scrollIntoView({ behavior: "smooth" });
});

function resetPlanForm() {
  $("planForm").reset();
  $("planId").value = "";
  $("formTitle").textContent = "Create subscription plan";
  $("savePlanBtn").textContent = "Save plan";
}

$("closePlanForm").addEventListener("click", () => {
  $("planFormCard").classList.add("hidden");
});

$("cancelPlanForm").addEventListener("click", () => {
  $("planFormCard").classList.add("hidden");
  resetPlanForm();
});

// EDIT PLAN

function editPlan(id) {
  const plan = allPlans.find((item) => item.id === id);

  if (!plan) return;

  $("planId").value = plan.id;
  $("planName").value = plan.name;
  $("planPrice").value = plan.monthly_price;
  $("planFeatures").value = (plan.features || []).join("\n");

  $("formTitle").textContent = "Edit subscription plan";
  $("savePlanBtn").textContent = "Update plan";

  $("planFormCard").classList.remove("hidden");
  $("planFormCard").scrollIntoView({ behavior: "smooth" });
}

// SAVE PLAN

$("planForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const id = $("planId").value;

  const payload = {
    name: $("planName").value.trim(),
    monthly_price: Number($("planPrice").value),
    features: $("planFeatures").value
      .split("\n")
      .map((feature) => feature.trim())
      .filter(Boolean)
  };

  if (!payload.name || payload.monthly_price <= 0 || !payload.features.length) {
    showMessage("Please enter a valid name, price and at least one feature.", true);
    return;
  }

  const button = $("savePlanBtn");
  button.disabled = true;
  button.textContent = "Saving...";

  try {
    if (id) {
      await apiRequest(`/plans/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      showMessage("Plan updated successfully.");
    } else {
      await apiRequest("/plans", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      showMessage("New plan created successfully.");
    }

    $("planFormCard").classList.add("hidden");
    resetPlanForm();
    await loadPlans();
  } catch (err) {
    showMessage(err.message, true);
  } finally {
    button.disabled = false;
    button.textContent = id ? "Update plan" : "Save plan";
  }
});

// ACTIVATE / DEACTIVATE PLAN

async function togglePlan(id) {
  const plan = allPlans.find((item) => item.id === id);

  if (!plan) return;

  const currentlyActive = Number(plan.is_active) === 1;
  const action = currentlyActive ? "deactivate" : "activate";

  if (!confirm(`Are you sure you want to ${action} ${plan.name}?`)) {
    return;
  }

  try {
    await apiRequest(`/plans/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({
        is_active: !currentlyActive
      })
    });

    showMessage(`Plan ${action}d successfully.`);
    await loadPlans();
  } catch (err) {
    showMessage(err.message, true);
  }
}

// NOTIFICATIONS

function showMessage(message, isError = false) {
  const element = $("planMessage");

  element.textContent = message;
  element.classList.remove("hidden");

  element.style.background = isError ? "#fff0ed" : "#e7f8ef";
  element.style.color = isError ? "#c24132" : "#168553";

  window.clearTimeout(showMessage.timer);

  showMessage.timer = window.setTimeout(() => {
    element.classList.add("hidden");
  }, 4000);
}

// HTML ESCAPING

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

// INITIALIZE

// ==========================================
// PHARMACY MANAGEMENT
// ==========================================

async function loadPharmacies(search = "") {
  const table = $("pharmacyTableBody");

  table.innerHTML = `
    <tr><td colspan="6" class="muted">Loading pharmacies...</td></tr>
  `;

  try {
    const endpoint = search
      ? `/admin/pharmacies?search=${encodeURIComponent(search)}`
      : "/admin/pharmacies";

    const result = await apiRequest(endpoint);

    allPharmacies = result.pharmacies || [];

    renderPharmacies();
    updatePharmacyStats();

  } catch (error) {
    table.innerHTML = `
      <tr><td colspan="6" class="muted">${escapeHTML(error.message)}</td></tr>
    `;
    showPharmacyMessage(error.message, true);
  }
}

function updatePharmacyStats() {
  const total = allPharmacies.length;
  const active = allPharmacies.filter(
    pharmacy => Number(pharmacy.is_active) === 1
  ).length;

  $("pharmacyTotal").textContent = total;
  $("pharmacyActive").textContent = active;
  $("pharmacyInactive").textContent = total - active;
  $("pharmacyResultCount").textContent =
    `${total} ${total === 1 ? "pharmacy" : "pharmacies"}`;

  $("totalPharmacies").textContent = total;
}

function renderPharmacies() {
  const table = $("pharmacyTableBody");

  if (!allPharmacies.length) {
    table.innerHTML = `
      <tr>
        <td colspan="6" class="muted">No pharmacies found.</td>
      </tr>
    `;
    return;
  }

  table.innerHTML = allPharmacies.map(pharmacy => {
    const active = Number(pharmacy.is_active) === 1;

    const date = pharmacy.created_at
      ? new Date(pharmacy.created_at.replace(" ", "T") + "Z")
          .toLocaleDateString("en-IN")
      : "—";

    return `
      <tr>
        <td>
          <strong>${escapeHTML(pharmacy.name)}</strong>
          <small class="pharmacy-slug">/${escapeHTML(pharmacy.slug)}</small>
        </td>
        <td>
          ${escapeHTML(pharmacy.owner_name)}
          <small class="pharmacy-slug">${escapeHTML(pharmacy.owner_email)}</small>
        </td>
        <td>${escapeHTML(pharmacy.phone || "—")}</td>
        <td>${escapeHTML(date)}</td>
        <td>
          <span class="pharmacy-status ${active ? "active" : "inactive"}">
            ${active ? "Active" : "Inactive"}
          </span>
        </td>
        <td>
          <div class="pharmacy-actions">
            <button type="button" class="secondary-btn"
              data-view-pharmacy="${escapeHTML(pharmacy.id)}">
              View
            </button>
            <button type="button" class="${active ? "danger-btn" : "primary-btn"}"
              data-toggle-pharmacy="${escapeHTML(pharmacy.id)}">
              ${active ? "Deactivate" : "Activate"}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  table.querySelectorAll("[data-view-pharmacy]").forEach(button => {
    button.addEventListener("click", () => {
      viewPharmacy(button.dataset.viewPharmacy);
    });
  });

  table.querySelectorAll("[data-toggle-pharmacy]").forEach(button => {
    button.addEventListener("click", () => {
      togglePharmacy(button.dataset.togglePharmacy);
    });
  });
}

async function viewPharmacy(id) {
  try {
    const result = await apiRequest(
      `/admin/pharmacies/${encodeURIComponent(id)}`
    );

    const p = result.pharmacy;

    $("pharmacyDetailContent").innerHTML = `
      <div class="pharmacy-detail-grid">
        <div>
          <small>Pharmacy Name</small>
          <strong>${escapeHTML(p.name)}</strong>
        </div>
        <div>
          <small>Website Slug</small>
          <strong>/${escapeHTML(p.slug)}</strong>
        </div>
        <div>
          <small>Owner Name</small>
          <strong>${escapeHTML(p.owner_name)}</strong>
        </div>
        <div>
          <small>Owner Email</small>
          <strong>${escapeHTML(p.owner_email)}</strong>
        </div>
        <div>
          <small>Phone</small>
          <strong>${escapeHTML(p.phone || "Not provided")}</strong>
        </div>
        <div>
          <small>Address</small>
          <strong>${escapeHTML(p.address || "Not provided")}</strong>
        </div>
        <div>
          <small>Description</small>
          <strong>${escapeHTML(p.description || "Not provided")}</strong>
        </div>
        <div>
          <small>Status</small>
          <strong>${Number(p.is_active) === 1 ? "Active" : "Inactive"}</strong>
        </div>
      </div>
    `;

    $("pharmacyDetailCard").classList.remove("hidden");
    $("pharmacyDetailCard").scrollIntoView({ behavior: "smooth" });

  } catch (error) {
    showPharmacyMessage(error.message, true);
  }
}

async function togglePharmacy(id) {
  const pharmacy = allPharmacies.find(item => item.id === id);

  if (!pharmacy) return;

  const active = Number(pharmacy.is_active) === 1;
  const action = active ? "deactivate" : "activate";

  if (!confirm(`Are you sure you want to ${action} ${pharmacy.name}?`)) {
    return;
  }

  try {
    await apiRequest(
      `/admin/pharmacies/${encodeURIComponent(id)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_active: !active })
      }
    );

    showPharmacyMessage(`Pharmacy ${action}d successfully.`);
    await loadPharmacies($("pharmacySearch").value.trim());

  } catch (error) {
    showPharmacyMessage(error.message, true);
  }
}

function showPharmacyMessage(message, isError = false) {
  const element = $("pharmacyMessage");

  element.textContent = message;
  element.classList.remove("hidden");

  element.style.background = isError ? "#fff0ed" : "#e7f8ef";
  element.style.color = isError ? "#c24132" : "#168553";

  window.clearTimeout(showPharmacyMessage.timer);

  showPharmacyMessage.timer = window.setTimeout(() => {
    element.classList.add("hidden");
  }, 4000);
}

// PHARMACY SEARCH

$("pharmacySearch").addEventListener("input", () => {
  window.clearTimeout(pharmacySearchTimer);

  pharmacySearchTimer = window.setTimeout(() => {
    loadPharmacies($("pharmacySearch").value.trim());
  }, 350);
});

// REFRESH

$("refreshPharmaciesBtn").addEventListener("click", () => {
  loadPharmacies($("pharmacySearch").value.trim());
});

// CLOSE DETAILS


// ==========================================
// PHARMACY MANAGEMENT
// ==========================================

async function loadPharmacies(search = "") {
  const table = $("pharmacyTableBody");

  table.innerHTML = `
    <tr><td colspan="6" class="muted">Loading pharmacies...</td></tr>
  `;

  try {
    const endpoint = search
      ? `/admin/pharmacies?search=${encodeURIComponent(search)}`
      : "/admin/pharmacies";

    const result = await apiRequest(endpoint);

    allPharmacies = result.pharmacies || [];

    renderPharmacies();
    updatePharmacyStats();

  } catch (error) {
    table.innerHTML = `
      <tr><td colspan="6" class="muted">${escapeHTML(error.message)}</td></tr>
    `;
    showPharmacyMessage(error.message, true);
  }
}

function updatePharmacyStats() {
  const total = allPharmacies.length;
  const active = allPharmacies.filter(
    pharmacy => Number(pharmacy.is_active) === 1
  ).length;

  $("pharmacyTotal").textContent = total;
  $("pharmacyActive").textContent = active;
  $("pharmacyInactive").textContent = total - active;
  $("pharmacyResultCount").textContent =
    `${total} ${total === 1 ? "pharmacy" : "pharmacies"}`;

  $("totalPharmacies").textContent = total;
}

function renderPharmacies() {
  const table = $("pharmacyTableBody");

  if (!allPharmacies.length) {
    table.innerHTML = `
      <tr>
        <td colspan="6" class="muted">No pharmacies found.</td>
      </tr>
    `;
    return;
  }

  table.innerHTML = allPharmacies.map(pharmacy => {
    const active = Number(pharmacy.is_active) === 1;

    const date = pharmacy.created_at
      ? new Date(pharmacy.created_at.replace(" ", "T") + "Z")
          .toLocaleDateString("en-IN")
      : "—";

    return `
      <tr>
        <td>
          <strong>${escapeHTML(pharmacy.name)}</strong>
          <small class="pharmacy-slug">/${escapeHTML(pharmacy.slug)}</small>
        </td>
        <td>
          ${escapeHTML(pharmacy.owner_name)}
          <small class="pharmacy-slug">${escapeHTML(pharmacy.owner_email)}</small>
        </td>
        <td>${escapeHTML(pharmacy.phone || "—")}</td>
        <td>${escapeHTML(date)}</td>
        <td>
          <span class="pharmacy-status ${active ? "active" : "inactive"}">
            ${active ? "Active" : "Inactive"}
          </span>
        </td>
        <td>
          <div class="pharmacy-actions">
            <button type="button" class="secondary-btn"
              data-view-pharmacy="${escapeHTML(pharmacy.id)}">
              View
            </button>
            <button type="button" class="${active ? "danger-btn" : "primary-btn"}"
              data-toggle-pharmacy="${escapeHTML(pharmacy.id)}">
              ${active ? "Deactivate" : "Activate"}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  table.querySelectorAll("[data-view-pharmacy]").forEach(button => {
    button.addEventListener("click", () => {
      viewPharmacy(button.dataset.viewPharmacy);
    });
  });

  table.querySelectorAll("[data-toggle-pharmacy]").forEach(button => {
    button.addEventListener("click", () => {
      togglePharmacy(button.dataset.togglePharmacy);
    });
  });
}

async function viewPharmacy(id) {
  try {
    const result = await apiRequest(
      `/admin/pharmacies/${encodeURIComponent(id)}`
    );

    const p = result.pharmacy;

    $("pharmacyDetailContent").innerHTML = `
      <div class="pharmacy-detail-grid">
        <div>
          <small>Pharmacy Name</small>
          <strong>${escapeHTML(p.name)}</strong>
        </div>
        <div>
          <small>Website Slug</small>
          <strong>/${escapeHTML(p.slug)}</strong>
        </div>
        <div>
          <small>Owner Name</small>
          <strong>${escapeHTML(p.owner_name)}</strong>
        </div>
        <div>
          <small>Owner Email</small>
          <strong>${escapeHTML(p.owner_email)}</strong>
        </div>
        <div>
          <small>Phone</small>
          <strong>${escapeHTML(p.phone || "Not provided")}</strong>
        </div>
        <div>
          <small>Address</small>
          <strong>${escapeHTML(p.address || "Not provided")}</strong>
        </div>
        <div>
          <small>Description</small>
          <strong>${escapeHTML(p.description || "Not provided")}</strong>
        </div>
        <div>
          <small>Status</small>
          <strong>${Number(p.is_active) === 1 ? "Active" : "Inactive"}</strong>
        </div>
      </div>
    `;

    $("pharmacyDetailCard").classList.remove("hidden");
    $("pharmacyDetailCard").scrollIntoView({ behavior: "smooth" });

  } catch (error) {
    showPharmacyMessage(error.message, true);
  }
}

async function togglePharmacy(id) {
  const pharmacy = allPharmacies.find(item => item.id === id);

  if (!pharmacy) return;

  const active = Number(pharmacy.is_active) === 1;
  const action = active ? "deactivate" : "activate";

  if (!confirm(`Are you sure you want to ${action} ${pharmacy.name}?`)) {
    return;
  }

  try {
    await apiRequest(
      `/admin/pharmacies/${encodeURIComponent(id)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_active: !active })
      }
    );

    showPharmacyMessage(`Pharmacy ${action}d successfully.`);
    await loadPharmacies($("pharmacySearch").value.trim());

  } catch (error) {
    showPharmacyMessage(error.message, true);
  }
}

function showPharmacyMessage(message, isError = false) {
  const element = $("pharmacyMessage");

  element.textContent = message;
  element.classList.remove("hidden");

  element.style.background = isError ? "#fff0ed" : "#e7f8ef";
  element.style.color = isError ? "#c24132" : "#168553";

  window.clearTimeout(showPharmacyMessage.timer);

  showPharmacyMessage.timer = window.setTimeout(() => {
    element.classList.add("hidden");
  }, 4000);
}

// PHARMACY SEARCH

$("pharmacySearch").addEventListener("input", () => {
  window.clearTimeout(pharmacySearchTimer);

  pharmacySearchTimer = window.setTimeout(() => {
    loadPharmacies($("pharmacySearch").value.trim());
  }, 350);
});

// REFRESH

$("refreshPharmaciesBtn").addEventListener("click", () => {
  loadPharmacies($("pharmacySearch").value.trim());
});

// CLOSE DETAILS




// ==========================================
// PHARMACY MANAGEMENT
// ==========================================

async function loadPharmacies(search = "") {
  const table = $("pharmacyTableBody");

  table.innerHTML = `
    <tr><td colspan="6" class="muted">Loading pharmacies...</td></tr>
  `;

  try {
    const endpoint = search
      ? `/admin/pharmacies?search=${encodeURIComponent(search)}`
      : "/admin/pharmacies";

    const result = await apiRequest(endpoint);

    allPharmacies = result.pharmacies || [];

    renderPharmacies();
    updatePharmacyStats();

  } catch (error) {
    table.innerHTML = `
      <tr><td colspan="6" class="muted">${escapeHTML(error.message)}</td></tr>
    `;
    showPharmacyMessage(error.message, true);
  }
}

function updatePharmacyStats() {
  const total = allPharmacies.length;
  const active = allPharmacies.filter(
    pharmacy => Number(pharmacy.is_active) === 1
  ).length;

  $("pharmacyTotal").textContent = total;
  $("pharmacyActive").textContent = active;
  $("pharmacyInactive").textContent = total - active;
  $("pharmacyResultCount").textContent =
    `${total} ${total === 1 ? "pharmacy" : "pharmacies"}`;

  $("totalPharmacies").textContent = total;
}

function renderPharmacies() {
  const table = $("pharmacyTableBody");

  if (!allPharmacies.length) {
    table.innerHTML = `
      <tr>
        <td colspan="6" class="muted">No pharmacies found.</td>
      </tr>
    `;
    return;
  }

  table.innerHTML = allPharmacies.map(pharmacy => {
    const active = Number(pharmacy.is_active) === 1;

    const date = pharmacy.created_at
      ? new Date(pharmacy.created_at.replace(" ", "T") + "Z")
          .toLocaleDateString("en-IN")
      : "—";

    return `
      <tr>
        <td>
          <strong>${escapeHTML(pharmacy.name)}</strong>
          <small class="pharmacy-slug">/${escapeHTML(pharmacy.slug)}</small>
        </td>
        <td>
          ${escapeHTML(pharmacy.owner_name)}
          <small class="pharmacy-slug">${escapeHTML(pharmacy.owner_email)}</small>
        </td>
        <td>${escapeHTML(pharmacy.phone || "—")}</td>
        <td>${escapeHTML(date)}</td>
        <td>
          <span class="pharmacy-status ${active ? "active" : "inactive"}">
            ${active ? "Active" : "Inactive"}
          </span>
        </td>
        <td>
          <div class="pharmacy-actions">
            <button type="button" class="secondary-btn"
              data-view-pharmacy="${escapeHTML(pharmacy.id)}">
              View
            </button>
            <button type="button" class="${active ? "danger-btn" : "primary-btn"}"
              data-toggle-pharmacy="${escapeHTML(pharmacy.id)}">
              ${active ? "Deactivate" : "Activate"}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  table.querySelectorAll("[data-view-pharmacy]").forEach(button => {
    button.addEventListener("click", () => {
      viewPharmacy(button.dataset.viewPharmacy);
    });
  });

  table.querySelectorAll("[data-toggle-pharmacy]").forEach(button => {
    button.addEventListener("click", () => {
      togglePharmacy(button.dataset.togglePharmacy);
    });
  });
}

async function viewPharmacy(id) {
  try {
    const result = await apiRequest(
      `/admin/pharmacies/${encodeURIComponent(id)}`
    );

    const p = result.pharmacy;

    $("pharmacyDetailContent").innerHTML = `
      <div class="pharmacy-detail-grid">
        <div>
          <small>Pharmacy Name</small>
          <strong>${escapeHTML(p.name)}</strong>
        </div>
        <div>
          <small>Website Slug</small>
          <strong>/${escapeHTML(p.slug)}</strong>
        </div>
        <div>
          <small>Owner Name</small>
          <strong>${escapeHTML(p.owner_name)}</strong>
        </div>
        <div>
          <small>Owner Email</small>
          <strong>${escapeHTML(p.owner_email)}</strong>
        </div>
        <div>
          <small>Phone</small>
          <strong>${escapeHTML(p.phone || "Not provided")}</strong>
        </div>
        <div>
          <small>Address</small>
          <strong>${escapeHTML(p.address || "Not provided")}</strong>
        </div>
        <div>
          <small>Description</small>
          <strong>${escapeHTML(p.description || "Not provided")}</strong>
        </div>
        <div>
          <small>Status</small>
          <strong>${Number(p.is_active) === 1 ? "Active" : "Inactive"}</strong>
        </div>
      </div>
    `;

    $("pharmacyDetailCard").classList.remove("hidden");
    $("pharmacyDetailCard").scrollIntoView({ behavior: "smooth" });

  } catch (error) {
    showPharmacyMessage(error.message, true);
  }
}

async function togglePharmacy(id) {
  const pharmacy = allPharmacies.find(item => item.id === id);

  if (!pharmacy) return;

  const active = Number(pharmacy.is_active) === 1;
  const action = active ? "deactivate" : "activate";

  if (!confirm(`Are you sure you want to ${action} ${pharmacy.name}?`)) {
    return;
  }

  try {
    await apiRequest(
      `/admin/pharmacies/${encodeURIComponent(id)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_active: !active })
      }
    );

    showPharmacyMessage(`Pharmacy ${action}d successfully.`);
    await loadPharmacies($("pharmacySearch").value.trim());

  } catch (error) {
    showPharmacyMessage(error.message, true);
  }
}

function showPharmacyMessage(message, isError = false) {
  const element = $("pharmacyMessage");

  element.textContent = message;
  element.classList.remove("hidden");

  element.style.background = isError ? "#fff0ed" : "#e7f8ef";
  element.style.color = isError ? "#c24132" : "#168553";

  window.clearTimeout(showPharmacyMessage.timer);

  showPharmacyMessage.timer = window.setTimeout(() => {
    element.classList.add("hidden");
  }, 4000);
}

// PHARMACY SEARCH

$("pharmacySearch").addEventListener("input", () => {
  window.clearTimeout(pharmacySearchTimer);

  pharmacySearchTimer = window.setTimeout(() => {
    loadPharmacies($("pharmacySearch").value.trim());
  }, 350);
});

// REFRESH

$("refreshPharmaciesBtn").addEventListener("click", () => {
  loadPharmacies($("pharmacySearch").value.trim());
});

// CLOSE DETAILS
// ==========================================
// PHARMACY MANAGEMENT
// ==========================================

async function loadPharmacies(search = "") {
  const table = $("pharmacyTableBody");

  table.innerHTML = `
    <tr><td colspan="6" class="muted">Loading pharmacies...</td></tr>
  `;

  try {
    const endpoint = search
      ? `/admin/pharmacies?search=${encodeURIComponent(search)}`
      : "/admin/pharmacies";

    const result = await apiRequest(endpoint);

    allPharmacies = result.pharmacies || [];

    renderPharmacies();
    updatePharmacyStats();

  } catch (error) {
    table.innerHTML = `
      <tr><td colspan="6" class="muted">${escapeHTML(error.message)}</td></tr>
    `;
    showPharmacyMessage(error.message, true);
  }
}

function updatePharmacyStats() {
  const total = allPharmacies.length;
  const active = allPharmacies.filter(
    pharmacy => Number(pharmacy.is_active) === 1
  ).length;

  $("pharmacyTotal").textContent = total;
  $("pharmacyActive").textContent = active;
  $("pharmacyInactive").textContent = total - active;
  $("pharmacyResultCount").textContent =
    `${total} ${total === 1 ? "pharmacy" : "pharmacies"}`;

  $("totalPharmacies").textContent = total;
}

function renderPharmacies() {
  const table = $("pharmacyTableBody");

  if (!allPharmacies.length) {
    table.innerHTML = `
      <tr>
        <td colspan="6" class="muted">No pharmacies found.</td>
      </tr>
    `;
    return;
  }

  table.innerHTML = allPharmacies.map(pharmacy => {
    const active = Number(pharmacy.is_active) === 1;

    const date = pharmacy.created_at
      ? new Date(pharmacy.created_at.replace(" ", "T") + "Z")
          .toLocaleDateString("en-IN")
      : "—";

    return `
      <tr>
        <td>
          <strong>${escapeHTML(pharmacy.name)}</strong>
          <small class="pharmacy-slug">/${escapeHTML(pharmacy.slug)}</small>
        </td>
        <td>
          ${escapeHTML(pharmacy.owner_name)}
          <small class="pharmacy-slug">${escapeHTML(pharmacy.owner_email)}</small>
        </td>
        <td>${escapeHTML(pharmacy.phone || "—")}</td>
        <td>${escapeHTML(date)}</td>
        <td>
          <span class="pharmacy-status ${active ? "active" : "inactive"}">
            ${active ? "Active" : "Inactive"}
          </span>
        </td>
        <td>
          <div class="pharmacy-actions">
            <button type="button" class="secondary-btn"
              data-view-pharmacy="${escapeHTML(pharmacy.id)}">
              View
            </button>
            <button type="button" class="${active ? "danger-btn" : "primary-btn"}"
              data-toggle-pharmacy="${escapeHTML(pharmacy.id)}">
              ${active ? "Deactivate" : "Activate"}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  table.querySelectorAll("[data-view-pharmacy]").forEach(button => {
    button.addEventListener("click", () => {
      viewPharmacy(button.dataset.viewPharmacy);
    });
  });

  table.querySelectorAll("[data-toggle-pharmacy]").forEach(button => {
    button.addEventListener("click", () => {
      togglePharmacy(button.dataset.togglePharmacy);
    });
  });
}

async function viewPharmacy(id) {
  try {
    const result = await apiRequest(
      `/admin/pharmacies/${encodeURIComponent(id)}`
    );

    const p = result.pharmacy;

    $("pharmacyDetailContent").innerHTML = `
      <div class="pharmacy-detail-grid">
        <div>
          <small>Pharmacy Name</small>
          <strong>${escapeHTML(p.name)}</strong>
        </div>
        <div>
          <small>Website Slug</small>
          <strong>/${escapeHTML(p.slug)}</strong>
        </div>
        <div>
          <small>Owner Name</small>
          <strong>${escapeHTML(p.owner_name)}</strong>
        </div>
        <div>
          <small>Owner Email</small>
          <strong>${escapeHTML(p.owner_email)}</strong>
        </div>
        <div>
          <small>Phone</small>
          <strong>${escapeHTML(p.phone || "Not provided")}</strong>
        </div>
        <div>
          <small>Address</small>
          <strong>${escapeHTML(p.address || "Not provided")}</strong>
        </div>
        <div>
          <small>Description</small>
          <strong>${escapeHTML(p.description || "Not provided")}</strong>
        </div>
        <div>
          <small>Status</small>
          <strong>${Number(p.is_active) === 1 ? "Active" : "Inactive"}</strong>
        </div>
      </div>
    `;

    $("pharmacyDetailCard").classList.remove("hidden");
    $("pharmacyDetailCard").scrollIntoView({ behavior: "smooth" });

  } catch (error) {
    showPharmacyMessage(error.message, true);
  }
}

async function togglePharmacy(id) {
  const pharmacy = allPharmacies.find(item => item.id === id);

  if (!pharmacy) return;

  const active = Number(pharmacy.is_active) === 1;
  const action = active ? "deactivate" : "activate";

  if (!confirm(`Are you sure you want to ${action} ${pharmacy.name}?`)) {
    return;
  }

  try {
    await apiRequest(
      `/admin/pharmacies/${encodeURIComponent(id)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_active: !active })
      }
    );

    showPharmacyMessage(`Pharmacy ${action}d successfully.`);
    await loadPharmacies($("pharmacySearch").value.trim());

  } catch (error) {
    showPharmacyMessage(error.message, true);
  }
}

function showPharmacyMessage(message, isError = false) {
  const element = $("pharmacyMessage");

  element.textContent = message;
  element.classList.remove("hidden");

  element.style.background = isError ? "#fff0ed" : "#e7f8ef";
  element.style.color = isError ? "#c24132" : "#168553";

  window.clearTimeout(showPharmacyMessage.timer);

  showPharmacyMessage.timer = window.setTimeout(() => {
    element.classList.add("hidden");
  }, 4000);
}

// PHARMACY SEARCH

$("pharmacySearch").addEventListener("input", () => {
  window.clearTimeout(pharmacySearchTimer);

  pharmacySearchTimer = window.setTimeout(() => {
    loadPharmacies($("pharmacySearch").value.trim());
  }, 350);
});

// REFRESH

$("refreshPharmaciesBtn").addEventListener("click", () => {
  loadPharmacies($("pharmacySearch").value.trim());
});

// CLOSE DETAILS

$("closePharmacyDetails").addEventListener("click", () => {
  $("pharmacyDetailCard").classList.add("hidden");
});

// ==========================================
// SUBSCRIPTION MANAGEMENT
// ==========================================

async function loadSubscriptions() {
  const table = $("subscriptionTableBody");

  table.innerHTML = `
    <tr><td colspan="8" class="muted">Loading subscriptions...</td></tr>
  `;

  try {
    const result = await apiRequest("/admin/subscriptions");

    allSubscriptions = result.subscriptions || [];

    renderSubscriptions();
    updateSubscriptionStats();

  } catch (error) {
    table.innerHTML = `
      <tr><td colspan="8" class="muted">${escapeHTML(error.message)}</td></tr>
    `;
    showSubscriptionMessage(error.message, true);
  }
}

function updateSubscriptionStats() {
  const total = allSubscriptions.length;
  const active = allSubscriptions.filter(s => s.status === "active").length;
  const trial = allSubscriptions.filter(s => s.status === "trial").length;
  const other = total - active - trial;

  $("subscriptionTotal").textContent = total;
  $("subscriptionActive").textContent = active;
  $("subscriptionTrial").textContent = trial;
  $("subscriptionOther").textContent = other;

  $("subscriptionResultCount").textContent =
    `${total} ${total === 1 ? "subscription" : "subscriptions"}`;

  $("totalSubscriptions").textContent = total;
}

function renderSubscriptions() {
  const table = $("subscriptionTableBody");
  const search = $("subscriptionSearch").value.trim().toLowerCase();

  const filtered = allSubscriptions.filter(s => {
    const text = [
      s.pharmacy_name,
      s.owner_name,
      s.owner_email,
      s.plan_name,
      s.status
    ].join(" ").toLowerCase();

    return text.includes(search);
  });

  if (!filtered.length) {
    table.innerHTML = `
      <tr>
        <td colspan="8" class="muted">
          No subscriptions found.
        </td>
      </tr>
    `;
    return;
  }

  table.innerHTML = filtered.map(s => {
    const status = s.status || "trial";
    const displayStatus = s.effective_status || status;

    const formatDate = value => {
      if (!value) return "—";
      const date = new Date(value.replace(" ", "T") + (value.endsWith("Z") ? "" : "Z"));
      return Number.isNaN(date.getTime())
        ? escapeHTML(value)
        : date.toLocaleDateString("en-IN");
    };

    const price = s.monthly_price == null
      ? "—"
      : `₹${Number(s.monthly_price).toLocaleString("en-IN")}/mo`;

    return `
      <tr>
        <td>
          <strong>${escapeHTML(s.pharmacy_name || "—")}</strong>
          <small class="pharmacy-slug">/${escapeHTML(s.pharmacy_slug || "")}</small>
        </td>
        <td>
          ${escapeHTML(s.owner_name || "—")}
          <small class="pharmacy-slug">${escapeHTML(s.owner_email || "")}</small>
        </td>
        <td>${escapeHTML(s.plan_name || "No plan")}</td>
        <td>${escapeHTML(price)}</td>
        <td>${formatDate(s.starts_at)}</td>
        <td>${formatDate(s.ends_at)}</td>
        <td>
          <span class="pharmacy-status ${displayStatus === "active" ? "active" : "inactive"}">
            ${escapeHTML(displayStatus.replace("_", " ").toUpperCase())}
          </span>
        </td>
        <td>
          <select data-subscription-status="${escapeHTML(s.id)}">
            <option value="trial" ${status === "trial" ? "selected" : ""}>Trial</option>
            <option value="active" ${status === "active" ? "selected" : ""}>Active</option>
            <option value="past_due" ${status === "past_due" ? "selected" : ""}>Past Due</option>
            <option value="cancelled" ${status === "cancelled" ? "selected" : ""}>Cancelled</option>
          </select>
          <button type="button" class="secondary-btn"
            data-save-subscription="${escapeHTML(s.id)}">
            Save
          </button>
        </td>
      </tr>
    `;
  }).join("");

  table.querySelectorAll("[data-save-subscription]").forEach(button => {
    button.addEventListener("click", () => {
      const id = button.dataset.saveSubscription;
      const select = table.querySelector(
        `[data-subscription-status="${CSS.escape(id)}"]`
      );

      updateSubscriptionStatus(id, select.value);
    });
  });
}

async function updateSubscriptionStatus(id, status) {
  try {
    await apiRequest(
      `/admin/subscriptions/${encodeURIComponent(id)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status })
      }
    );

    showSubscriptionMessage("Subscription status updated successfully.");
    await loadSubscriptions();

  } catch (error) {
    showSubscriptionMessage(error.message, true);
  }
}

function showSubscriptionMessage(message, isError = false) {
  const element = $("subscriptionMessage");

  element.textContent = message;
  element.classList.remove("hidden");

  element.style.background = isError ? "#fff0ed" : "#e7f8ef";
  element.style.color = isError ? "#c24132" : "#168553";

  window.clearTimeout(showSubscriptionMessage.timer);

  showSubscriptionMessage.timer = window.setTimeout(() => {
    element.classList.add("hidden");
  }, 4000);
}

// SUBSCRIPTION SEARCH

$("subscriptionSearch").addEventListener("input", () => {
  renderSubscriptions();
});

// REFRESH SUBSCRIPTIONS

$("refreshSubscriptionsBtn").addEventListener("click", () => {
  loadSubscriptions();
});
// REGISTERED OWNERS

let allRegisteredOwners = [];

async function loadRegisteredOwners() {
  const table = $("ownersTableBody");

  table.innerHTML = `
    <tr>
      <td colspan="5" class="muted">Loading registered owners...</td>
    </tr>
  `;

  try {
    const result = await apiRequest("/admin/owners");

    if (!result.success) {
      throw new Error(result.message || "Unable to load owners.");
    }

    allRegisteredOwners = result.owners || [];

    $("ownersTotal").textContent = result.total ?? allRegisteredOwners.length;

    renderRegisteredOwners();

  } catch (error) {
    table.innerHTML = `
      <tr>
        <td colspan="5">Failed to load owners: ${escapeHTML(error.message)}</td>
      </tr>
    `;
  }
}

function renderRegisteredOwners() {
  const table = $("ownersTableBody");

  const search = $("ownersSearch").value.trim().toLowerCase();

  const filtered = allRegisteredOwners.filter(owner => {
    return (
      (owner.name || "").toLowerCase().includes(search) ||
      (owner.email || "").toLowerCase().includes(search) ||
      (owner.pharmacy_name || "").toLowerCase().includes(search)
    );
  });

  $("ownersResultCount").textContent =
    `${filtered.length} owner${filtered.length === 1 ? "" : "s"}`;

  if (!filtered.length) {
    table.innerHTML = `
      <tr>
        <td colspan="5" class="muted">No registered owners found.</td>
      </tr>
    `;
    return;
  }

  table.innerHTML = filtered.map(owner => {
    const pharmacy = owner.pharmacy_name
      ? escapeHTML(owner.pharmacy_name)
      : "Not created yet";

    const status = owner.pharmacy_id
      ? (Number(owner.pharmacy_active) === 1 ? "Active" : "Inactive")
      : "—";

    const date = owner.created_at
      ? new Date(owner.created_at).toLocaleDateString("en-IN")
      : "—";

    return `
      <tr>
        <td>${escapeHTML(owner.name || "—")}</td>
        <td>${escapeHTML(owner.email || "—")}</td>
        <td>${pharmacy}</td>
        <td>${status}</td>
        <td>${escapeHTML(date)}</td>
      </tr>
    `;
  }).join("");
}

// OWNER SEARCH

$("ownersSearch").addEventListener("input", () => {
  renderRegisteredOwners();
});

// REFRESH OWNERS

$("refreshOwnersBtn").addEventListener("click", () => {
  loadRegisteredOwners();
});

// ==========================================
// ADMIN PAYMENT TRANSACTIONS
// ==========================================

let allPayments = [];

async function loadPayments() {
  const table = $("paymentTableBody");
  const message = $("paymentMessage");

  table.innerHTML = '<tr><td colspan="8" class="muted">Loading payments...</td></tr>';
  message.classList.add("hidden");

  try {
    const result = await apiRequest("/admin/payments");

    if (!result.success) {
      throw new Error(result.message || "Unable to load payments.");
    }

    allPayments = result.payments || [];
    renderPayments();
  } catch (error) {
    table.innerHTML = `<tr><td colspan="8">Failed to load payments: ${escapeHTML(error.message)}</td></tr>`;
    message.textContent = error.message;
    message.classList.remove("hidden");
  }
}

function renderPayments() {
  const table = $("paymentTableBody");
  const search = $("paymentSearch").value.trim().toLowerCase();

  const filtered = allPayments.filter(payment => {
    const searchable = [
      payment.pharmacy_name,
      payment.owner_name,
      payment.owner_email,
      payment.plan_name,
      payment.razorpay_order_id,
      payment.razorpay_payment_id,
      payment.status
    ].join(" ").toLowerCase();

    return searchable.includes(search);
  });

  const successful = allPayments.filter(p => p.status === "paid").length;
  const failed = allPayments.filter(p => p.status === "failed").length;
  const pending = allPayments.filter(p => !["paid", "failed"].includes(p.status)).length;

  $("paymentTotal").textContent = allPayments.length;
  $("paymentSuccessful").textContent = successful;
  $("paymentFailed").textContent = failed;
  $("paymentPending").textContent = pending;

  $("paymentResultCount").textContent =
    `${filtered.length} payment${filtered.length === 1 ? "" : "s"}`;

  if (!filtered.length) {
    table.innerHTML = '<tr><td colspan="8" class="muted">No payment transactions found.</td></tr>';
    return;
  }

  table.innerHTML = filtered.map(payment => {
    const amount = (Number(payment.amount_paise || 0) / 100)
      .toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const currency = payment.currency || "INR";
    const status = payment.status === "paid"
      ? '<span class="pharmacy-status active">Success</span>'
      : payment.status === "failed"
        ? '<span class="pharmacy-status inactive">Failed</span>'
        : '<span class="muted">Pending</span>';

    const date = payment.created_at
      ? new Date(payment.created_at.replace(" ", "T") + (payment.created_at.endsWith("Z") ? "" : "Z")).toLocaleString("en-IN")
      : "—";

    return `
      <tr>
        <td>${escapeHTML(payment.pharmacy_name || "—")}</td>
        <td>${escapeHTML(payment.owner_email || "—")}</td>
        <td>${escapeHTML(payment.plan_name || "—")}</td>
        <td>${escapeHTML(currency)} ${amount}</td>
        <td>${escapeHTML(payment.razorpay_order_id || "—")}</td>
        <td>${escapeHTML(payment.razorpay_payment_id || "—")}</td>
        <td>${escapeHTML(date)}</td>
        <td>${status}</td>
      </tr>
    `;
  }).join("");
}

$("paymentSearch").addEventListener("input", renderPayments);

$("refreshPaymentsBtn").addEventListener("click", loadPayments);
verifyAdmin();
