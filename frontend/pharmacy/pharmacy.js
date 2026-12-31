const API_BASE = window.MEDIWEB_API_BASE || ((window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") ? "http://localhost:8791/api" : "https://mediweb-api.shauryabolgerr.workers.dev/api");

const params = new URLSearchParams(window.location.search);
const slug = params.get("slug");

const productGrid = document.getElementById("productGrid");
const searchInput = document.getElementById("productSearch");
const categoryFilter = document.getElementById("categoryFilter");
const emptyMessage = document.getElementById("emptyMessage");

let pharmacyProducts = [];
let pharmacyWhatsAppNumber = "";
let trackedProductViews = new Set();

function getVisitorId() {
  const key = "mediweb_visitor_id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

const visitorId = getVisitorId();

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showError(message) {
  productGrid.innerHTML = `
    <div class="loading-message">${escapeHTML(message)}</div>
  `;
  document.querySelector("[data-product-count]").textContent = "Unavailable";
}

function setText(selector, value) {
  document.querySelectorAll(selector).forEach((element) => {
    element.textContent = value || "";
  });
}

function showSection(selector, visible) {
  const element = document.querySelector(selector);
  if (element) element.hidden = !visible;
}

function normalizePhone(value) {
  let number = String(value || "").replace(/\D/g, "");

  if (number.startsWith("0")) {
    number = number.slice(1);
  }

  if (number.length === 10) {
    number = "91" + number;
  }

  return number;
}

async function trackEvent(eventType, productId = null) {
  if (!slug) return;

  try {
    await fetch(
      `${API_BASE}/public/pharmacy/${encodeURIComponent(slug)}/analytics`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          event_type: eventType,
          product_id: productId,
          visitor_id: visitorId
        })
      }
    );
  } catch (error) {
    console.error("Analytics tracking error:", error);
  }
}

function setupPharmacy(pharmacy, pharmacists = []) {
  document.title = `${pharmacy.name} | MediWeb`;

  setText("[data-pharmacy-name]", pharmacy.name);
  setText("[data-footer-name]", pharmacy.name);

  setText(
    "[data-description]",
    pharmacy.description || "Your trusted neighbourhood pharmacy."
  );

  setText(
    "[data-about-description]",
    pharmacy.description || "We are committed to helping our community access everyday healthcare products."
  );

  setText("[data-address]", pharmacy.address || "Contact pharmacy for address.");
  setText("[data-phone]", pharmacy.phone || "Contact details unavailable.");

  // Pharmacy logo
  const logo = document.querySelector("[data-pharmacy-logo]");
  const brandIcon = document.querySelector("[data-brand-icon]");

  if (pharmacy.logo_url && logo) {
    logo.src = pharmacy.logo_url;
    logo.hidden = false;

    logo.onerror = () => {
      logo.hidden = true;
      if (brandIcon) brandIcon.hidden = false;
    };

    if (brandIcon) brandIcon.hidden = true;
  }

  // WhatsApp contact
  pharmacyWhatsAppNumber = normalizePhone(
    pharmacy.whatsapp || pharmacy.phone
  );

  const whatsapp = document.querySelector("[data-whatsapp]");

  if (pharmacyWhatsAppNumber && whatsapp) {
    whatsapp.href = `https://wa.me/${pharmacyWhatsAppNumber}?text=${encodeURIComponent(
      `Hello ${pharmacy.name}, I would like to enquire about your products.`
    )}`;

    whatsapp.hidden = false;
  }

  // Drug licence details
  const hasLicense = Boolean(
    pharmacy.drug_license_number ||
    pharmacy.license_holder_name ||
    pharmacy.drug_license_type
  );

  showSection("[data-license-section]", hasLicense);

  setText(
    "[data-drug-license]",
    pharmacy.drug_license_number
      ? `Licence Number: ${pharmacy.drug_license_number}`
      : ""
  );

  setText(
    "[data-license-type]",
    pharmacy.drug_license_type
      ? `Licence Type: ${pharmacy.drug_license_type}`
      : ""
  );

  setText(
    "[data-license-holder]",
    pharmacy.license_holder_name
      ? `Licence Holder: ${pharmacy.license_holder_name}`
      : ""
  );

  // Multiple registered pharmacists (legacy profile fallback supported)
  const pharmacistList = document.querySelector("[data-pharmacists-list]");
  const pharmacistSection = document.querySelector("[data-pharmacist-section]");

  const pharmacistProfiles = Array.isArray(pharmacists) && pharmacists.length
    ? pharmacists
    : (
        pharmacy.pharmacist_name ||
        pharmacy.pharmacist_registration_number ||
        pharmacy.pharmacist_photo_url
      )
      ? [{
          name: pharmacy.pharmacist_name || "",
          registration_number: pharmacy.pharmacist_registration_number || "",
          photo_url: pharmacy.pharmacist_photo_url || ""
        }]
      : [];

  if (pharmacistList) {
    pharmacistList.replaceChildren();

    pharmacistProfiles.forEach((person) => {
      const card = document.createElement("div");
      card.className = "pharmacist-profile";

      if (person.photo_url) {
        const photo = document.createElement("img");
        photo.src = person.photo_url;
        photo.alt = person.name || "Registered pharmacist";
        photo.loading = "lazy";
        photo.onerror = () => photo.remove();
        card.appendChild(photo);
      }

      const name = document.createElement("h4");
      name.textContent = person.name || "Registered Pharmacist";
      card.appendChild(name);

      if (person.registration_number) {
        const registration = document.createElement("p");
        registration.textContent = `Registration Number: ${person.registration_number}`;
        card.appendChild(registration);
      }

      pharmacistList.appendChild(card);
    });
  }

  if (pharmacistSection) {
    pharmacistSection.hidden = pharmacistProfiles.length === 0;
  }

  // GSTIN
  showSection("[data-gstin-section]", Boolean(pharmacy.gstin));
  setText("[data-gstin]", pharmacy.gstin ? `GSTIN: ${pharmacy.gstin}` : "");

  // Opening hours
  showSection("[data-hours-section]", Boolean(pharmacy.opening_hours));
  setText("[data-opening-hours]", pharmacy.opening_hours || "");

  // Google Maps
  const mapLink = document.querySelector("[data-map-link]");

  if (pharmacy.google_maps_url && mapLink) {
    mapLink.href = pharmacy.google_maps_url;
    showSection("[data-map-section]", true);
  }

  const year = document.getElementById("currentYear");
  if (year) year.textContent = new Date().getFullYear();
}


function setupWebsiteSettings(settings = {}) {
  if (!settings) return;

  const root = document.documentElement;

  const themes = ["classic", "ocean", "lavender"];
  const theme = themes.includes(settings.theme) ? settings.theme : "classic";

  root.dataset.theme = theme;

  if (settings.primary_color) {
    root.style.setProperty("--primary", settings.primary_color);
  }

  if (settings.secondary_color) {
    root.style.setProperty("--primary-dark", settings.secondary_color);
  }

  if (settings.accent_color) {
    root.style.setProperty("--primary-light", settings.accent_color);
  }

  const heroTitle = document.querySelector(".hero h1");

  if (heroTitle && settings.hero_title) {
    heroTitle.textContent = settings.hero_title;
  }

  if (settings.hero_subtitle) {
    setText("[data-description]", settings.hero_subtitle);
  }

  if (settings.about_text) {
    setText("[data-about-description]", settings.about_text);
  }

  const hero = document.querySelector(".hero");

  if (hero && settings.hero_banner_url) {
    try {
      const bannerUrl = new URL(settings.hero_banner_url);

      if (["http:", "https:"].includes(bannerUrl.protocol)) {
        hero.style.backgroundImage =
          `linear-gradient(rgba(255,255,255,.82), rgba(255,255,255,.82)), url("${bannerUrl.href}")`;
        hero.style.backgroundSize = "cover";
        hero.style.backgroundPosition = "center";
      }
    } catch (error) {
      console.warn("Invalid hero banner URL:", error);
    }
  }
}

function setupCategories(products) {
  const categories = [...new Set(
    products.map((product) => product.category).filter(Boolean)
  )].sort();

  categoryFilter.innerHTML = '<option value="">All categories</option>';

  categories.forEach((category) => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categoryFilter.appendChild(option);
  });
}

function trackProductView(productId) {
  if (!productId || trackedProductViews.has(productId)) return;

  trackedProductViews.add(productId);
  trackEvent("product_view", productId);
}

function renderProducts(products) {
  document.querySelector("[data-product-count]").textContent =
    `${products.length} products`;

  if (!products.length) {
    productGrid.innerHTML = "";
    emptyMessage.hidden = false;
    return;
  }

  emptyMessage.hidden = true;

  productGrid.innerHTML = products.map((product) => {
    const image = product.image_url
      ? `<img src="${escapeHTML(product.image_url)}" alt="${escapeHTML(product.name)}" loading="lazy" onerror="this.parentElement.innerHTML='✚'">`
      : `<div class="product-placeholder">✚</div>`;

    const message = encodeURIComponent(
      `Hello, I would like to enquire about ${product.name}. Please confirm availability and price.`
    );

    const whatsappLink = pharmacyWhatsAppNumber
      ? `https://wa.me/${pharmacyWhatsAppNumber}?text=${message}`
      : "";

    const productDetails = [
      product.brand,
      product.strength,
      product.dosage_form,
      product.pack_size
    ].filter(Boolean).join(" • ");

    const price = Number(product.price || 0);
    const mrp = product.mrp === null || product.mrp === undefined
      ? null
      : Number(product.mrp);

    return `
      <article class="product-card" data-product-id="${escapeHTML(product.id)}">
        <div class="product-image">
          ${image}
          <span class="product-badge">Available</span>
        </div>

        <div class="product-info">
          <span class="product-category">
            ${escapeHTML(product.category || "Healthcare")}
          </span>

          <h3>${escapeHTML(product.name)}</h3>

          ${productDetails
            ? `<p class="product-details">${escapeHTML(productDetails)}</p>`
            : ""}

          <p>
            ${escapeHTML(product.description || "Contact pharmacy for more information.")}
          </p>

          <div class="product-bottom">
            <span class="product-price">
              ₹${price.toFixed(2)}
            </span>

            ${mrp !== null && Number.isFinite(mrp) && mrp > price
              ? `<span class="product-mrp">MRP ₹${mrp.toFixed(2)}</span>`
              : ""}
          </div>

          ${
            whatsappLink
              ? `<a class="product-whatsapp" href="${whatsappLink}" data-whatsapp-product="${escapeHTML(product.id)}" target="_blank" rel="noopener noreferrer">
                   <span>☏</span> Enquire on WhatsApp
                 </a>`
              : `<p class="product-contact-note">Contact pharmacy for enquiries.</p>`
          }
        </div>
      </article>
    `;
  }).join("");
}

function filterProducts() {
  const search = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;

  const filtered = pharmacyProducts.filter((product) => {
    const searchableText = [
      product.name,
      product.category,
      product.description,
      product.brand,
      product.generic_name,
      product.strength,
      product.dosage_form,
      product.pack_size
    ].filter(Boolean).join(" ").toLowerCase();

    const matchesSearch = searchableText.includes(search);
    const matchesCategory = !category || product.category === category;

    return matchesSearch && matchesCategory;
  });

  renderProducts(filtered);
}

// Product details modal and product interaction tracking.
const productModal = document.getElementById("productModal");
const modalProductContent = document.getElementById("modalProductContent");

function closeProductModal() {
  if (!productModal) return;
  productModal.classList.remove("is-open");
  productModal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

function openProductModal(product) {
  if (!productModal || !modalProductContent || !product) return;

  const price = Number(product.price);
  const imageUrl = product.image_url || product.image || "";
  const imageMarkup = imageUrl
    ? `<img class="product-modal-image" src="${escapeHTML(imageUrl)}" alt="${escapeHTML(product.name || "Product")}">`
    : `<div class="product-modal-image" aria-label="No product image available"></div>`;

  const whatsappNumber = String(pharmacyWhatsAppNumber || "").replace(/\D/g, "");
  const message = encodeURIComponent(
    `Hello, I want to enquire about ${product.name || "this product"}.`
  );
  const whatsappLink = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${message}`
    : "";

  const details = [
    product.brand,
    product.generic_name,
    product.strength,
    product.dosage_form,
    product.pack_size
  ].filter(Boolean).join(" • ");

  modalProductContent.innerHTML = `
    <div class="product-modal-layout">
      <div>${imageMarkup}</div>
      <div class="product-modal-info">
        <span class="product-category">${escapeHTML(product.category || "Healthcare")}</span>
        <h2 id="modalProductName">${escapeHTML(product.name || "Product details")}</h2>
        ${details ? `<p>${escapeHTML(details)}</p>` : ""}
        <p>${escapeHTML(product.description || "Contact pharmacy for more information.")}</p>
        ${Number.isFinite(price) ? `<div class="product-modal-price">₹${price.toFixed(2)}</div>` : ""}
        ${whatsappLink
          ? `<a class="product-whatsapp" href="${whatsappLink}" target="_blank" rel="noopener noreferrer" data-modal-whatsapp="${escapeHTML(product.id)}">☏ Enquire on WhatsApp</a>`
          : `<p>Contact pharmacy for enquiries.</p>`}
      </div>
    </div>
  `;

  productModal.classList.add("is-open");
  productModal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

productGrid.addEventListener("click", (event) => {
  const whatsappLink = event.target.closest("[data-whatsapp-product]");

  if (whatsappLink) {
    trackEvent("whatsapp_click", whatsappLink.dataset.whatsappProduct);
    return;
  }

  const card = event.target.closest("[data-product-id]");
  if (!card) return;

  const product = pharmacyProducts.find(
    (item) => String(item.id) === String(card.dataset.productId)
  );

  if (product) {
    trackProductView(product.id);
    openProductModal(product);
  }
});

if (productModal) {
  productModal.addEventListener("click", (event) => {
    if (event.target.closest("[data-modal-close]")) {
      closeProductModal();
      return;
    }

    const whatsappLink = event.target.closest("[data-modal-whatsapp]");
    if (whatsappLink) {
      trackEvent("whatsapp_click", whatsappLink.dataset.modalWhatsapp);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeProductModal();
  });
}

// Track general pharmacy WhatsApp enquiries.
const generalWhatsApp = document.querySelector("[data-whatsapp]");

if (generalWhatsApp) {
  generalWhatsApp.addEventListener("click", () => {
    trackEvent("whatsapp_click");
  });
}

async function loadPharmacy() {
  if (!slug) {
    showError("Pharmacy website URL is missing its slug. Please add ?slug=your-pharmacy-slug");
    return;
  }

  try {
    const response = await fetch(
      `${API_BASE}/public/pharmacy/${encodeURIComponent(slug)}?visitor_id=${encodeURIComponent(visitorId)}`
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Unable to load pharmacy website.");
    }

    setupPharmacy(data.pharmacy, data.pharmacists || []);
    setupWebsiteSettings(data.website_settings);

    pharmacyProducts = data.products || [];

    setupCategories(pharmacyProducts);
    renderProducts(pharmacyProducts);

  } catch (error) {
    console.error("Pharmacy loading error:", error);
    showError(error.message || "Unable to connect to pharmacy server.");
  }
}

searchInput.addEventListener("input", filterProducts);
categoryFilter.addEventListener("change", filterProducts);

loadPharmacy();
