document.addEventListener("DOMContentLoaded", async () => {
  const $ = (selector) => document.querySelector(selector);

  const profileForm = $("[data-pharmacy-form]");
  const productForm = $("[data-product-form]");
  const productList = $("[data-product-list]");
  const planField = $("[data-plan-field]");
  const planSelect = $("[data-plan-select]");
  const productSearch = $("[data-product-search]");

  const token = localStorage.getItem("mediweb_token");
  const user = JSON.parse(localStorage.getItem("mediweb_user") || "null");

  if (!token) {
    location.href = "./login.html";
    return;
  }

  const userName = user?.name || "Pharmacy owner";

  // Populate owner account details immediately
  const accountOwner = document.querySelector("[data-account-owner]");
  const accountEmail = document.querySelector("[data-account-email]");
  const accountRole = document.querySelector("[data-account-role]");

  if (accountOwner) accountOwner.textContent = user?.name || "Not provided";
  if (accountEmail) accountEmail.textContent = user?.email || "Not provided";
  if (accountRole) accountRole.textContent = user?.role || "owner";

  document.querySelectorAll("[data-user-name]").forEach(el => {
    el.textContent = userName;
  });

  const welcomeName = $("[data-welcome-name]");
  if (welcomeName) welcomeName.textContent = ` ${userName}`;

  // LOGOUT
  const logout = $("[data-logout]");

  logout?.addEventListener("click", event => {
    event.preventDefault();
    localStorage.removeItem("mediweb_token");
    localStorage.removeItem("mediweb_user");
    location.href = "./login.html";
  });

  // NAVIGATION
  document.querySelectorAll("[data-nav], [data-jump]").forEach(link => {
    link.addEventListener("click", event => {
      const target = link.dataset.nav || link.dataset.jump;
      if (!target) return;

      event.preventDefault();

      document.getElementById(target)?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

      document.querySelectorAll("[data-nav]").forEach(item => {
        item.classList.toggle("active", item.dataset.nav === target);
      });

      history.replaceState(null, "", `#${target}`);
    });
  });

  let isNewPharmacy = false;
  let currentProducts = [];
  let editingProductId = null;

  // HELPERS
  const setMessage = (form, message, type = "") => {
    const el = form?.querySelector(".form-message");
    if (!el) return;

    el.textContent = message;
    el.className = `form-message ${type}`;
  };

  const setValue = (form, name, value) => {
    const field = form?.elements[name];
    if (field) field.value = value ?? "";
  };

  const getProductId = product => product.id || product._id;

  // PUBLIC WEBSITE LINK
  const updatePublicLink = slug => {
    const link = $("[data-public-link]");
    if (!link || !slug) return;

    link.href = `../pharmacy/?slug=${encodeURIComponent(slug)}`;
    link.hidden = false;
  };

  // LOAD SUBSCRIPTION PLANS
  const loadPlans = async () => {
    try {
      const { plans } = await api.get("/plans");

      if (!plans?.length) {
        throw new Error("No subscription plans are currently available.");
      }

      planSelect.innerHTML = `
        <option value="">Select a plan</option>
        ${plans.map(plan => `
          <option value="${escapeHtml(plan.id)}">
            ${escapeHtml(plan.name)} - ₹${Number(plan.monthly_price)}/month
          </option>
        `).join("")}
      `;
    } catch (error) {
      planSelect.innerHTML = '<option value="">Unable to load plans</option>';
      throw error;
    }
  };

  // ACCOUNT DETAILS
  const setAccountValue = (selector, value, fallback = "Not provided") => {
    const element = $(selector);
    if (element) element.textContent = value || fallback;
  };

  const formatAccountDate = value => {
    if (!value) return "Not available";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  };

  const loadAccountOwner = () => {
    setAccountValue("[data-account-owner]", user?.name);
    setAccountValue("[data-account-email]", user?.email);
    setAccountValue("[data-account-role]", user?.role || "owner");
  };

  const loadAccountPharmacy = pharmacy => {
    setAccountValue("[data-account-pharmacy]", pharmacy.name);
    setAccountValue("[data-account-slug]", pharmacy.slug);
    setAccountValue("[data-account-phone]", pharmacy.phone);
    setAccountValue("[data-account-address]", pharmacy.address);
    setAccountValue("[data-account-gstin]", pharmacy.gstin);
    setAccountValue("[data-account-license]", pharmacy.drug_license_number);
    setAccountValue("[data-account-license-type]", pharmacy.drug_license_type);
    setAccountValue("[data-account-license-holder]", pharmacy.license_holder_name);
    setAccountValue("[data-account-pharmacist]", pharmacy.pharmacist_name);
    setAccountValue(
      "[data-account-pharmacist-registration]",
      pharmacy.pharmacist_registration_number
    );

    setAccountValue(
      "[data-account-plan]",
      pharmacy.subscription_plan_name,
      "No plan assigned"
    );

    const price = pharmacy.subscription_monthly_price;
    setAccountValue(
      "[data-account-price]",
      price !== null && price !== undefined
        ? `₹${Number(price).toLocaleString("en-IN")}/month`
        : "",
      "Not available"
    );

    setAccountValue(
      "[data-account-subscription-status]",
      pharmacy.subscription_status,
      "Not available"
    );

    setAccountValue(
      "[data-account-start-date]",
      formatAccountDate(pharmacy.subscription_starts_at),
      "Not available"
    );

    setAccountValue(
      "[data-account-end-date]",
      formatAccountDate(pharmacy.subscription_ends_at),
      "Not available"
    );

    let trialRemaining = "Not applicable";
    if (pharmacy.subscription_status === "trial") {
      const expiryValue = pharmacy.subscription_ends_at || pharmacy.subscription_starts_at;
      if (expiryValue) {
        const expiry = new Date(expiryValue.replace(" ", "T") + (expiryValue.endsWith("Z") ? "" : "Z"));
        if (!pharmacy.subscription_ends_at) expiry.setUTCDate(expiry.getUTCDate() + 7);
        const days = Math.ceil((expiry.getTime() - Date.now()) / 86400000);
        trialRemaining = days > 0 ? `${days} days left` : "Expired";
      } else {
        trialRemaining = "Not available";
      }
    }

    setAccountValue("[data-account-trial-remaining]", trialRemaining, "Not available");
  };

  // LOAD PHARMACY PROFILE
  const loadProfile = async () => {
    const message = profileForm?.querySelector(".form-message");

    loadAccountOwner();

    if (!profileForm) return;

    planSelect.disabled = true;
    planSelect.required = false;

    try {
      const { pharmacy } = await api.get("/pharmacy/me");

      if (pharmacy) {
        const fields = [
          "name",
          "slug",
          "phone",
          "whatsapp",
          "address",
          "description",
          "logo_url",
          "gstin",
          "drug_license_number",
          "drug_license_type",
          "license_holder_name",
          "pharmacist_name",
          "pharmacist_registration_number",
          "pharmacist_photo_url",
          "google_maps_url",
          "opening_hours"
        ];

        fields.forEach(key => setValue(profileForm, key, pharmacy[key]));

        if (pharmacy.pharmacist_photo_url) {
          const photoPreview = profileForm.querySelector("[data-pharmacist-photo-preview]");
          const photoPreviewWrap = profileForm.querySelector("[data-pharmacist-photo-preview-wrap]");

          if (photoPreview && photoPreviewWrap) {
            photoPreview.src = pharmacy.pharmacist_photo_url;
            photoPreviewWrap.hidden = false;
          }
        }

        if (pharmacy.logo_url && logoPreview && logoPreviewWrap) {
          logoPreview.src = pharmacy.logo_url;
          logoPreviewWrap.hidden = false;
        }

        loadAccountPharmacy(pharmacy);
        await loadPaymentPlans();
        await loadPaymentHistory();

        isNewPharmacy = false;

        if (planField) planField.hidden = true;

        const status = $("[data-store-status]");
        if (status) status.textContent = "Profile active";

        updatePublicLink(pharmacy.slug);
      }
    } catch (error) {
      if (error.message === "Pharmacy profile not found.") {
        isNewPharmacy = true;

        if (planField) planField.hidden = false;

        planSelect.disabled = false;
        planSelect.required = true;

        const status = $("[data-store-status]");
        if (status) status.textContent = "Setup required";

        try {
          await loadPlans();
        } catch (planError) {
          if (message) {
            message.textContent = planError.message;
            message.className = "form-message error";
          }
        }
      } else {
        if (message) {
          message.textContent = error.message;
          message.className = "form-message error";
        }
      }
    }
  };

  // MULTIPLE PHARMACIST MANAGEMENT
  const pharmacistList = $("[data-multi-pharmacist-list]");
  const pharmacistNameInput = $("[data-multi-pharmacist-name]");
  const pharmacistRegistrationInput = $("[data-multi-pharmacist-registration]");
  const pharmacistPhotoInput = $("[data-multi-pharmacist-photo]");
  const pharmacistSaveButton = $("[data-multi-pharmacist-save]");
  const pharmacistCancelButton = $("[data-multi-pharmacist-cancel]");
  const pharmacistStatus = $("[data-multi-pharmacist-status]");

  let currentPharmacists = [];
  let editingPharmacist = null;

  const resetPharmacistForm = () => {
    editingPharmacist = null;
    if (pharmacistNameInput) pharmacistNameInput.value = "";
    if (pharmacistRegistrationInput) pharmacistRegistrationInput.value = "";
    if (pharmacistPhotoInput) pharmacistPhotoInput.value = "";
    if (pharmacistSaveButton) pharmacistSaveButton.textContent = "Add pharmacist";
    if (pharmacistCancelButton) pharmacistCancelButton.hidden = true;
    if (pharmacistStatus) pharmacistStatus.textContent = "";
  };

  const renderPharmacists = () => {
    if (!pharmacistList) return;

    if (!currentPharmacists.length) {
      pharmacistList.innerHTML = '<p class="muted">No additional pharmacist profiles added yet.</p>';
      return;
    }

    pharmacistList.innerHTML = currentPharmacists.map(person => {
      const photo = person.photo_url
        ? `<img class="product-thumb" src="${escapeHtml(person.photo_url)}" alt="" onerror="this.style.display='none'">`
        : '<div class="product-thumb"></div>';

      return `
        <div class="product-row">
          <div class="product-row-info">
            ${photo}
            <div>
              <strong>${escapeHtml(person.name)}</strong>
              <small>Registration: ${escapeHtml(person.registration_number || "Not provided")}</small>
            </div>
          </div>
          <div class="product-row-actions">
            <button class="button button-outline" type="button" data-pharmacist-edit="${escapeHtml(person.id)}">Edit</button>
            <button class="button button-outline" type="button" data-pharmacist-delete="${escapeHtml(person.id)}">Delete</button>
          </div>
        </div>
      `;
    }).join("");
  };

  const loadPharmacists = async () => {
    if (!pharmacistList) return;

    pharmacistList.innerHTML = '<p class="muted">Loading pharmacist profiles...</p>';

    try {
      const result = await api.get("/pharmacy/pharmacists");
      currentPharmacists = result.pharmacists || [];
      renderPharmacists();
    } catch (error) {
      pharmacistList.innerHTML = `<p class="form-message error">${escapeHtml(error.message)}</p>`;
    }
  };

  pharmacistSaveButton?.addEventListener("click", async () => {
    const name = pharmacistNameInput?.value.trim() || "";
    const registration_number = pharmacistRegistrationInput?.value.trim() || "";
    const file = pharmacistPhotoInput?.files?.[0];

    if (!name) {
      if (pharmacistStatus) pharmacistStatus.textContent = "Please enter the pharmacist's name.";
      pharmacistNameInput?.focus();
      return;
    }

    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024 || file.size === 0)) {
      if (pharmacistStatus) pharmacistStatus.textContent = "Choose a JPG, PNG or WebP image up to 5 MB.";
      return;
    }

    pharmacistSaveButton.disabled = true;
    pharmacistSaveButton.textContent = "Saving...";
    if (pharmacistStatus) pharmacistStatus.textContent = "";

    try {
      let photo_url = editingPharmacist?.photo_url || "";

      if (file) {
        const formData = new FormData();
        formData.append("photo", file);
        const uploadResult = await api.upload("/pharmacy/pharmacist-photo-upload", formData);
        photo_url = uploadResult.url;
      }

      const payload = { name, registration_number, photo_url };

      if (editingPharmacist) {
        await api.put(`/pharmacy/pharmacists/${encodeURIComponent(editingPharmacist.id)}`, payload);
      } else {
        await api.post("/pharmacy/pharmacists", payload);
      }

      resetPharmacistForm();
      await loadPharmacists();

      if (pharmacistStatus) pharmacistStatus.textContent = "Pharmacist profile saved successfully.";
    } catch (error) {
      if (pharmacistStatus) pharmacistStatus.textContent = error.message;
    } finally {
      pharmacistSaveButton.disabled = false;
      if (!editingPharmacist) pharmacistSaveButton.textContent = "Add pharmacist";
    }
  });

  pharmacistCancelButton?.addEventListener("click", resetPharmacistForm);

  pharmacistList?.addEventListener("click", async event => {
    const editButton = event.target.closest("[data-pharmacist-edit]");
    const deleteButton = event.target.closest("[data-pharmacist-delete]");

    if (editButton) {
      const person = currentPharmacists.find(item => item.id === editButton.dataset.pharmacistEdit);
      if (!person) return;

      editingPharmacist = person;
      pharmacistNameInput.value = person.name || "";
      pharmacistRegistrationInput.value = person.registration_number || "";
      pharmacistPhotoInput.value = "";
      pharmacistSaveButton.textContent = "Update pharmacist";
      pharmacistCancelButton.hidden = false;
      if (pharmacistStatus) pharmacistStatus.textContent = "Leave photo empty to keep the existing photo.";
      pharmacistNameInput.focus();
      return;
    }

    if (deleteButton) {
      const person = currentPharmacists.find(item => item.id === deleteButton.dataset.pharmacistDelete);
      if (!person || !confirm(`Delete pharmacist "${person.name}"?`)) return;

      deleteButton.disabled = true;

      try {
        await api.delete(`/pharmacy/pharmacists/${encodeURIComponent(person.id)}`);
        if (editingPharmacist?.id === person.id) resetPharmacistForm();
        await loadPharmacists();
      } catch (error) {
        if (pharmacistStatus) pharmacistStatus.textContent = error.message;
        deleteButton.disabled = false;
      }
    }
  });

  // RAZORPAY SUBSCRIPTION PAYMENT
  const paymentControls = $("[data-payment-controls]");
  const paymentPlanSelect = $("[data-payment-plan]");
  const paySubscriptionButton = $("[data-pay-subscription]");
  const paymentMessage = $("[data-payment-message]");

  const setPaymentMessage = (message, type = "") => {
    if (!paymentMessage) return;
    paymentMessage.textContent = message;
    paymentMessage.className = `form-message ${type}`;
  };

  const loadPaymentPlans = async () => {
    if (!paymentPlanSelect) return;

    try {
      const { plans } = await api.get("/plans");

      if (!plans?.length) {
        throw new Error("No subscription plans are currently available.");
      }

      paymentPlanSelect.innerHTML = `
        <option value="">Select a plan</option>
        ${plans.map(plan => `
          <option value="${escapeHtml(plan.id)}">
            ${escapeHtml(plan.name)} - ₹${Number(plan.monthly_price).toLocaleString("en-IN")}/month
          </option>
        `).join("")}
      `;

      paymentControls.hidden = false;
    } catch (error) {
      paymentPlanSelect.innerHTML = '<option value="">Unable to load plans</option>';
      setPaymentMessage(error.message, "error");
    }
  };

  // LOAD OWNER SUBSCRIPTION PAYMENT HISTORY
  const paymentHistoryContainer = $("[data-payment-history]");

  const loadPaymentHistory = async () => {
    if (!paymentHistoryContainer) return;

    paymentHistoryContainer.innerHTML =
      '<p class="muted">Loading payment history...</p>';

    try {
      const result = await api.get("/payments/history");
      const payments = result.payments || [];

      if (!payments.length) {
        paymentHistoryContainer.innerHTML =
          '<p class="muted payment-history-empty">No subscription payments found yet.</p>';
        return;
      }

      const statusLabels = {
        paid: "Success",
        created: "Pending",
        failed: "Failed"
      };

      paymentHistoryContainer.innerHTML = `
        <div class="payment-history-list">
          ${payments.map(payment => {
            const status = ["paid", "created", "failed"].includes(payment.status)
              ? payment.status
              : "pending";
            const amount = (Number(payment.amount_paise || 0) / 100)
              .toLocaleString("en-IN", {
                style: "currency",
                currency: payment.currency || "INR",
                maximumFractionDigits: 2
              });
            const date = payment.created_at
              ? new Date(payment.created_at.replace(" ", "T") + "Z")
                  .toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                  })
              : "Date unavailable";

            return `
              <div class="payment-history-item">
                <div class="payment-history-main">
                  <strong>${escapeHtml(payment.plan_name || "Subscription plan")}</strong>
                  <small>${escapeHtml(date)}</small>
                  <small>Order ID: ${escapeHtml(payment.razorpay_order_id || "—")}</small>
                  ${payment.razorpay_payment_id
                    ? `<small>Payment ID: ${escapeHtml(payment.razorpay_payment_id)}</small>`
                    : ""}
                </div>
                <div class="payment-history-meta">
                  <strong>${escapeHtml(amount)}</strong>
                  <span class="payment-status ${status}">
                    ${statusLabels[status] || "Pending"}
                  </span>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;
    } catch (error) {
      paymentHistoryContainer.innerHTML =
        `<p class="form-message error">${escapeHtml(error.message || "Unable to load payment history.")}</p>`;
    }
  };

  paySubscriptionButton?.addEventListener("click", async () => {
    const planId = paymentPlanSelect?.value;

    if (!planId) {
      setPaymentMessage("Please select a subscription plan.", "error");
      return;
    }

    if (typeof window.Razorpay !== "function") {
      setPaymentMessage("Razorpay Checkout could not be loaded. Please refresh the page.", "error");
      return;
    }

    paySubscriptionButton.disabled = true;
    setPaymentMessage("Creating secure payment order...");

    try {
      const order = await api.post("/payments/create-order", {
        plan_id: planId
      });

      if (!order?.order_id || !order?.key_id) {
        throw new Error("Unable to initialize Razorpay payment.");
      }

      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: "MediWeb",
        description: `${order.plan_name} subscription`,
        order_id: order.order_id,
        prefill: {
          name: user?.name || "",
          email: user?.email || ""
        },
        theme: {
          color: "#13866c"
        },
        handler: async response => {
          setPaymentMessage("Payment received. Verifying with Razorpay...");

          try {
            const verification = await api.post("/payments/verify", response);

            if (!verification.success) {
              throw new Error(verification.message || "Payment verification failed.");
            }

            const result = await api.get("/pharmacy/me");

            if (!result.pharmacy) {
              throw new Error("Payment verified, but pharmacy details could not be refreshed.");
            }

            loadAccountPharmacy(result.pharmacy);
            await loadPaymentHistory();
            setPaymentMessage(
              "Payment verified! Your subscription is now active.",
              "success"
            );
          } catch (error) {
            setPaymentMessage(
              `Payment verification needs attention: ${error.message}`,
              "error"
            );
          } finally {
            paySubscriptionButton.disabled = false;
          }
        },
        modal: {
          ondismiss: () => {
            paySubscriptionButton.disabled = false;
            setPaymentMessage("Payment window closed. No success has been confirmed.");
          }
        }
      });

      checkout.on("payment.failed", async response => {
        const error = response.error || {};
        const description = error.description || "Payment failed. Please try again.";
        const orderId = error.metadata?.order_id;
        const paymentId = error.metadata?.payment_id;

        if (orderId && paymentId) {
          try {
            const result = await api.post("/payments/mark-failed", {
              razorpay_order_id: orderId,
              razorpay_payment_id: paymentId
            });

            if (result.success) {
              await loadPaymentHistory();
            }
          } catch (trackingError) {
            console.error("Failed payment tracking error:", trackingError);
          }
        }

        setPaymentMessage(description, "error");
        paySubscriptionButton.disabled = false;
      });

      setPaymentMessage("Complete your payment in the Razorpay window.");
      checkout.open();

    } catch (error) {
      setPaymentMessage(error.message, "error");
      paySubscriptionButton.disabled = false;
    }
  });

  // PHARMACY LOGO UPLOAD + PREVIEW
  const logoFileInput = profileForm?.querySelector("[data-logo-file]");
  const logoUrlInput = profileForm?.querySelector('[name="logo_url"]');
  const logoPreviewWrap = profileForm?.querySelector("[data-logo-preview-wrap]");
  const logoPreview = profileForm?.querySelector("[data-logo-preview]");
  const logoUploadStatus = profileForm?.querySelector("[data-logo-upload-status]");
  let logoPreviewObjectUrl = null;

  if (logoFileInput) {
    logoFileInput.addEventListener("change", () => {
      const file = logoFileInput.files?.[0];

      if (logoPreviewObjectUrl) {
        URL.revokeObjectURL(logoPreviewObjectUrl);
        logoPreviewObjectUrl = null;
      }

      if (!file) return;

      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size <= 0 ||
        file.size > 5 * 1024 * 1024
      ) {
        logoFileInput.value = "";
        if (logoUploadStatus) {
          logoUploadStatus.textContent = "Choose JPG, PNG or WebP image up to 5 MB.";
        }
        return;
      }

      logoPreviewObjectUrl = URL.createObjectURL(file);

      if (logoPreview) logoPreview.src = logoPreviewObjectUrl;
      if (logoPreviewWrap) logoPreviewWrap.hidden = false;
      if (logoUploadStatus) logoUploadStatus.textContent = `Selected: ${file.name}`;
    });
  }

  // PHARMACIST PHOTO UPLOAD + PREVIEW
  const pharmacistPhotoFileInput = profileForm?.querySelector("[data-pharmacist-photo-file]");
  const pharmacistPhotoUrlInput = profileForm?.querySelector('[name="pharmacist_photo_url"]');
  const pharmacistPhotoPreviewWrap = profileForm?.querySelector("[data-pharmacist-photo-preview-wrap]");
  const pharmacistPhotoPreview = profileForm?.querySelector("[data-pharmacist-photo-preview]");
  const pharmacistPhotoUploadStatus = profileForm?.querySelector("[data-pharmacist-photo-upload-status]");
  let pharmacistPhotoPreviewObjectUrl = null;

  if (pharmacistPhotoFileInput) {
    pharmacistPhotoFileInput.addEventListener("change", () => {
      const file = pharmacistPhotoFileInput.files?.[0];

      if (pharmacistPhotoPreviewObjectUrl) {
        URL.revokeObjectURL(pharmacistPhotoPreviewObjectUrl);
        pharmacistPhotoPreviewObjectUrl = null;
      }

      if (!file) return;

      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size <= 0 ||
        file.size > 5 * 1024 * 1024
      ) {
        pharmacistPhotoFileInput.value = "";
        if (pharmacistPhotoUploadStatus) {
          pharmacistPhotoUploadStatus.textContent = "Choose JPG, PNG or WebP image up to 5 MB.";
        }
        return;
      }

      pharmacistPhotoPreviewObjectUrl = URL.createObjectURL(file);
      if (pharmacistPhotoPreview) pharmacistPhotoPreview.src = pharmacistPhotoPreviewObjectUrl;
      if (pharmacistPhotoPreviewWrap) pharmacistPhotoPreviewWrap.hidden = false;
      if (pharmacistPhotoUploadStatus) {
        pharmacistPhotoUploadStatus.textContent = `Selected: ${file.name}`;
      }
    });
  }

  // SAVE PHARMACY PROFILE
  profileForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const data = Object.fromEntries(
      new FormData(profileForm).entries()
    );

    if (isNewPharmacy && !data.plan_id) {
      setMessage(profileForm, "Please select a subscription plan.", "error");
      return;
    }

    try {
      let result;

      const selectedLogoFile = logoFileInput?.files?.[0];
      const selectedPharmacistPhotoFile = pharmacistPhotoFileInput?.files?.[0];

      const uploadSelectedPharmacistPhoto = async () => {
        if (!selectedPharmacistPhotoFile) return;

        if (pharmacistPhotoUploadStatus) {
          pharmacistPhotoUploadStatus.textContent = "Uploading pharmacist photo...";
        }

        const uploadForm = new FormData();
        uploadForm.append("photo", selectedPharmacistPhotoFile);

        const uploadResult = await api.upload(
          "/pharmacy/pharmacist-photo-upload",
          uploadForm
        );

        if (!uploadResult.url) {
          throw new Error("Pharmacist photo uploaded but no image URL was returned.");
        }

        data.pharmacist_photo_url = uploadResult.url;
        if (pharmacistPhotoUrlInput) pharmacistPhotoUrlInput.value = uploadResult.url;
        if (pharmacistPhotoPreview) pharmacistPhotoPreview.src = uploadResult.url;
        if (pharmacistPhotoPreviewWrap) pharmacistPhotoPreviewWrap.hidden = false;
        if (pharmacistPhotoUploadStatus) {
          pharmacistPhotoUploadStatus.textContent = "Pharmacist photo uploaded successfully.";
        }
        pharmacistPhotoFileInput.value = "";
      };

      const uploadSelectedLogo = async () => {
        if (!selectedLogoFile) return;

        if (logoUploadStatus) logoUploadStatus.textContent = "Uploading logo...";

        const uploadForm = new FormData();
        uploadForm.append("logo", selectedLogoFile);

        const uploadResult = await api.upload("/pharmacy/logo-upload", uploadForm);

        if (!uploadResult.url) {
          throw new Error("Logo uploaded but no image URL was returned.");
        }

        data.logo_url = uploadResult.url;
        if (logoUrlInput) logoUrlInput.value = uploadResult.url;
        if (logoPreview) logoPreview.src = uploadResult.url;
        if (logoPreviewWrap) logoPreviewWrap.hidden = false;
        if (logoUploadStatus) logoUploadStatus.textContent = "Logo uploaded successfully.";
        logoFileInput.value = "";
      };

      if (isNewPharmacy) {
        // Create the pharmacy first because logo upload requires an existing pharmacy.
        result = await api.post("/pharmacy", data);

        isNewPharmacy = false;

        if (planField) planField.hidden = true;

        planSelect.disabled = true;
        planSelect.required = false;

        if (selectedLogoFile) {
          await uploadSelectedLogo();
        }
        if (selectedPharmacistPhotoFile) {
          await uploadSelectedPharmacistPhoto();
        }
        if (selectedLogoFile || selectedPharmacistPhotoFile) {
          await api.put("/pharmacy/me", data);
        }

        setMessage(
          profileForm,
          `${result.message} Plan: ${result.subscription?.plan_name || ""} (₹${result.subscription?.monthly_price || ""}/month).`,
          "success"
        );
      } else {
        if (selectedLogoFile) {
          await uploadSelectedLogo();
        }
        if (selectedPharmacistPhotoFile) {
          await uploadSelectedPharmacistPhoto();
        }

        result = await api.put("/pharmacy/me", data);
        setMessage(
          profileForm,
          result.message || "Pharmacy profile saved successfully.",
          "success"
        );
      }

      updatePublicLink(data.slug);
      await loadPharmacists();

      const status = $("[data-store-status]");
      if (status) status.textContent = "Profile active";

    } catch (error) {
      setMessage(profileForm, error.message, "error");
    }
  });

  // RENDER PRODUCTS
  const renderProducts = () => {
    if (!productList) return;

    const query = (productSearch?.value || "").trim().toLowerCase();

    const filtered = currentProducts.filter(product => {
      const text = [
        product.name,
        product.category,
        product.brand,
        product.generic_name
      ].join(" ").toLowerCase();

      return text.includes(query);
    });

    const count = $("[data-product-count]");
    if (count) count.textContent = currentProducts.length;

    const overviewCount = $("[data-total-products]");
    if (overviewCount) overviewCount.textContent = currentProducts.length;

    if (!filtered.length) {
      productList.innerHTML = `
        <p class="muted">
          ${currentProducts.length
            ? "No matching products found."
            : "No products yet. Add your first product above."}
        </p>
      `;
      return;
    }

    productList.innerHTML = filtered.map(product => {
      const id = getProductId(product);
      const image = product.image_url
        ? `<img class="product-thumb" src="${escapeHtml(product.image_url)}" alt="" onerror="this.style.display='none'">`
        : `<div class="product-thumb"></div>`;

      return `
        <div class="product-row">
          <div class="product-row-info">
            ${image}
            <div>
              <strong>${escapeHtml(product.name)}</strong>
              <small>
                ${escapeHtml(product.category || "Uncategorised")}
                ${product.brand ? ` · ${escapeHtml(product.brand)}` : ""}
                · ₹${Number(product.price || 0).toFixed(2)}
                ${product.mrp ? ` · MRP ₹${Number(product.mrp).toFixed(2)}` : ""}
                · ${product.is_available ? "Available" : "Unavailable"}
              </small>
            </div>
          </div>

          <div class="product-row-actions">
            <button class="button button-outline" type="button" data-edit="${escapeHtml(id)}">
              Edit
            </button>
            <button class="button button-outline" type="button" data-delete="${escapeHtml(id)}">
              Delete
            </button>
          </div>
        </div>
      `;
    }).join("");

    productList.querySelectorAll("[data-edit]").forEach(button => {
      button.addEventListener("click", () => {
        editProduct(button.dataset.edit);
      });
    });

    productList.querySelectorAll("[data-delete]").forEach(button => {
      button.addEventListener("click", async () => {
        const id = button.dataset.delete;

        if (!confirm("Are you sure you want to delete this product?")) return;

        try {
          await api.delete(`/products/${encodeURIComponent(id)}`);
          await loadProducts();
        } catch (error) {
          alert(error.message);
        }
      });
    });
  };

  // LOAD PRODUCTS
  const loadProducts = async () => {
    if (!productList) return;

    try {
      const { products } = await api.get("/products");
      currentProducts = Array.isArray(products) ? products : [];
      renderProducts();
    } catch (error) {
      productList.textContent = error.message;
    }
  };
  // PRODUCT IMAGE UPLOAD & PREVIEW
  const productImageInput = productForm?.querySelector("[data-product-image-file]");
  const productImagePreview = productForm?.querySelector("[data-product-image-preview]");
  const productImageStatus = productForm?.querySelector("[data-product-image-upload-status]");

  let productImagePreviewUrl = null;

  const clearProductImagePreview = () => {
    if (productImagePreviewUrl) {
      URL.revokeObjectURL(productImagePreviewUrl);
      productImagePreviewUrl = null;
    }
  };

  const showProductImagePreview = (url) => {
    if (!productImagePreview) return;

    if (url) {
      productImagePreview.src = url;
      productImagePreview.hidden = false;
    } else {
      productImagePreview.removeAttribute("src");
      productImagePreview.hidden = true;
    }
  };

  productImageInput?.addEventListener("change", () => {
    const file = productImageInput.files?.[0];

    clearProductImagePreview();

    if (!file) {
      if (productImageStatus) productImageStatus.textContent = "";
      showProductImagePreview(productForm.elements.image_url?.value);
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (
      !allowedTypes.includes(file.type) ||
      file.size <= 0 ||
      file.size > 5 * 1024 * 1024
    ) {
      productImageInput.value = "";

      if (productImageStatus) {
        productImageStatus.textContent = "Choose JPG, PNG or WebP image up to 5 MB.";
      }

      showProductImagePreview(productForm.elements.image_url?.value);
      return;
    }

    productImagePreviewUrl = URL.createObjectURL(file);
    showProductImagePreview(productImagePreviewUrl);

    if (productImageStatus) {
      productImageStatus.textContent = `Selected: ${file.name}`;
    }
  });
  // EDIT PRODUCT
  const editProduct = id => {
    const product = currentProducts.find(
      item => String(getProductId(item)) === String(id)
    );

    if (!product || !productForm) return;

    editingProductId = id;

    [
      "name",
      "category",
      "brand",
      "generic_name",
      "strength",
      "dosage_form",
      "pack_size",
      "price",
      "mrp",
      "image_url",
      "description"
    ].forEach(key => setValue(productForm, key, product[key]));
    clearProductImagePreview();
    showProductImagePreview(product.image_url || "");

    if (productImageInput) productImageInput.value = "";
    if (productImageStatus) productImageStatus.textContent = "Current product image";
    const checkbox = productForm.elements.is_available;
    if (checkbox) checkbox.checked = product.is_available !== 0 && product.is_available !== false;

    setValue(productForm, "product_id", id);

    $("[data-product-form-title]").textContent = "Edit product";
    $("[data-product-submit]").textContent = "Update product";
    $("[data-cancel-edit]").hidden = false;

    productForm.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // CANCEL PRODUCT EDIT
  const cancelEdit = () => {
    editingProductId = null;
    productForm?.reset();
    clearProductImagePreview();
    showProductImagePreview("");

    if (productImageStatus) productImageStatus.textContent = "";
    if (productImageInput) productImageInput.value = "";
    setValue(productForm, "product_id", "");

    if ($("[data-product-form-title]")) {
      $("[data-product-form-title]").textContent = "Add a new product";
    }

    if ($("[data-product-submit]")) {
      $("[data-product-submit]").textContent = "Add product";
    }

    if ($("[data-cancel-edit]")) {
      $("[data-cancel-edit]").hidden = true;
    }

    setMessage(productForm, "");
  };

  $("[data-cancel-edit]")?.addEventListener("click", cancelEdit);


  // ADD OR UPDATE PRODUCT
  productForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const submitButton = $("[data-product-submit]");

    const data = Object.fromEntries(
      new FormData(productForm).entries()
    );

    data.is_available = Boolean(
      productForm.elements.is_available?.checked
    );

    delete data.product_id;

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Saving...";
    }

    try {
      // Upload selected product image first
      const selectedImage = productImageInput?.files?.[0];

      if (selectedImage) {
        if (productImageStatus) {
          productImageStatus.textContent = "Uploading product image...";
        }

        const uploadForm = new FormData();
        uploadForm.append("image", selectedImage);

        const uploadResult = await api.upload(
          "/products/upload-image",
          uploadForm
        );

        if (!uploadResult.url) {
          throw new Error("Image uploaded but no image URL was returned.");
        }

        data.image_url = uploadResult.url;

        if (productImageStatus) {
          productImageStatus.textContent = "Image uploaded successfully.";
        }
      }

      // Update existing product
      if (editingProductId) {
        await api.put(
          `/products/${encodeURIComponent(editingProductId)}`,
          data
        );

      } else {
        // Create new product
        await api.post("/products", data);
      }

      const successMessage = editingProductId
        ? "Product updated successfully."
        : "Product added successfully.";

      cancelEdit();
      await loadProducts();

      setMessage(productForm, successMessage, "success");

    } catch (error) {
      setMessage(productForm, error.message, "error");

    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = editingProductId
          ? "Update product"
          : "Add product";
      }
    }
  });

  // PRODUCT SEARCH
  productSearch?.addEventListener("input", renderProducts);

  // ANALYTICS
  const loadAnalytics = async () => {
    try {
      const { stats, popular_products, daily_visits } = await api.get("/pharmacy/analytics");

      const values = {
        "[data-total-visits]": stats?.total_visits,
        "[data-unique-visitors]": stats?.unique_visitors,
        "[data-today-visits]": stats?.today_visits,
        "[data-product-views]": stats?.product_views,
        "[data-analytics-visits]": stats?.total_visits,
        "[data-analytics-unique-visitors]": stats?.unique_visitors,
        "[data-analytics-product-views]": stats?.product_views,
        "[data-whatsapp-enquiries]": stats?.whatsapp_enquiries
      };

      Object.entries(values).forEach(([selector, value]) => {
        const el = $(selector);
        if (el) el.textContent = Number(value || 0).toLocaleString("en-IN");
      });

      const chart = $("[data-analytics-chart]");

      if (chart) {
        const today = new Date();

        const days = Array.from({ length: 7 }, (_, i) => {
          const date = new Date(Date.UTC(
            today.getUTCFullYear(),
            today.getUTCMonth(),
            today.getUTCDate() - (6 - i)
          ));

          const key = date.toISOString().slice(0, 10);
          const record = daily_visits?.find(item => item.visit_date === key);

          return {
            label: date.toLocaleDateString("en-IN", {
              weekday: "short",
              timeZone: "UTC"
            }),
            visits: Number(record?.visits || 0)
          };
        });

        const maxVisits = Math.max(...days.map(day => day.visits), 1);

        chart.innerHTML = days.map(day => `
          <div class="analytics-bar-item">
            <div class="analytics-bar-value">${day.visits.toLocaleString("en-IN")}</div>
            <div class="analytics-bar-track">
              <div class="analytics-bar-fill"
                   style="height: ${day.visits ? Math.max(day.visits / maxVisits * 100, 4) : 0}%"></div>
            </div>
            <div class="analytics-bar-label">${day.label}</div>
          </div>
        `).join("");
      }

      const renderPopular = container => {
        if (!container) return;

        if (!popular_products?.length) {
          container.innerHTML = '<p class="muted">No product activity recorded yet.</p>';
          return;
        }

        container.innerHTML = popular_products.map(product => `
          <div class="popular-row">
            <strong>${escapeHtml(product.name || "Product")}</strong>
            <small>${Number(product.views || product.product_views || 0).toLocaleString("en-IN")} views</small>
          </div>
        `).join("");
      };

      renderPopular($("[data-popular-products]"));
      renderPopular($("[data-analytics-popular]"));

    } catch (error) {
      const message = '<p class="muted">Analytics are currently unavailable.</p>';

      if ($("[data-popular-products]")) {
        $("[data-popular-products]").innerHTML = message;
      }

      if ($("[data-analytics-popular]")) {
        $("[data-analytics-popular]").innerHTML = message;
      }

      console.error("Analytics error:", error.message);
    }
  };

  // WEBSITE CUSTOMIZER
  const customizerForm = $("[data-customizer-form]");

  if (customizerForm) {
    const preview = $("[data-customizer-preview]");
    const bannerFileInput = customizerForm.querySelector("[data-banner-file]");
    const bannerUploadStatus = customizerForm.querySelector("[data-banner-upload-status]");

    let savedHeroBannerUrl = "";
    let bannerPreviewObjectUrl = null;

    const updateCustomizerPreview = () => {
      if (!preview) return;

      const getValue = (name, fallback = "") => {
        const field = customizerForm.elements.namedItem(name);
        return field ? field.value.trim() : fallback;
      };

      const selectedTheme = customizerForm.querySelector(
        'input[name="theme"]:checked'
      )?.value || "classic";

      const themeColors = {
        classic: ["#13866c", "#0d6654", "#e9f7f2"],
        ocean: ["#1677b8", "#105780", "#e7f3fc"],
        lavender: ["#8064b5", "#59427f", "#f1ebfa"]
      };

      const defaults = themeColors[selectedTheme] || themeColors.classic;
      const primary = getValue("primary_color", defaults[0]);
      const secondary = getValue("secondary_color", defaults[1]);
      const accent = getValue("accent_color", defaults[2]);

      preview.style.setProperty("--preview-primary", primary);
      preview.style.setProperty("--preview-secondary", secondary);
      preview.style.setProperty("--preview-accent", accent);

      const title = getValue("hero_title", "Healthcare you can trust.");
      const subtitle = getValue(
        "hero_subtitle",
        "Your trusted neighbourhood pharmacy."
      );
      const about = getValue(
        "about_text",
        "We are committed to helping our community access everyday healthcare products and pharmacy services."
      );

      const setPreviewText = (selector, value, fallback) => {
        const element = preview.querySelector(selector);
        if (element) element.textContent = value || fallback;
      };

      setPreviewText("[data-preview-title]", title, "Healthcare you can trust.");
      setPreviewText("[data-preview-subtitle]", subtitle, "Your trusted neighbourhood pharmacy.");
      setPreviewText(
        "[data-preview-about]",
        about,
        "We are committed to helping our community access everyday healthcare products and pharmacy services."
      );

      const banner = bannerPreviewObjectUrl || savedHeroBannerUrl;
      const hero = preview.querySelector("[data-preview-hero]");

      if (hero) {
        hero.style.backgroundImage = "";

        if (banner) {
          hero.style.backgroundImage =
            `linear-gradient(90deg, ${accent}e8, ${accent}99), url("${banner}")`;
        }
      }
    };

    if (bannerFileInput) {
      bannerFileInput.addEventListener("change", () => {
        const file = bannerFileInput.files?.[0];

        if (bannerPreviewObjectUrl) {
          URL.revokeObjectURL(bannerPreviewObjectUrl);
          bannerPreviewObjectUrl = null;
        }

        if (!file) {
          if (bannerUploadStatus) bannerUploadStatus.textContent = "";
          updateCustomizerPreview();
          return;
        }

        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

        if (!allowedTypes.includes(file.type) || file.size <= 0 || file.size > 5 * 1024 * 1024) {
          bannerFileInput.value = "";
          if (bannerUploadStatus) {
            bannerUploadStatus.textContent = "Choose JPG, PNG or WebP image up to 5 MB.";
          }
          updateCustomizerPreview();
          return;
        }

        bannerPreviewObjectUrl = URL.createObjectURL(file);

        if (bannerUploadStatus) {
          bannerUploadStatus.textContent = `Selected: ${file.name}`;
        }

        updateCustomizerPreview();
      });
    }

    // Apply the selected theme palette to all colour fields.
    const applySelectedTheme = () => {
      const selectedTheme = customizerForm.querySelector(
        'input[name="theme"]:checked'
      )?.value || "classic";

      const themeColors = {
        classic: ["#13866c", "#0d6654", "#e9f7f2"],
        ocean: ["#1677b8", "#105780", "#e7f3fc"],
        lavender: ["#8064b5", "#59427f", "#f1ebfa"]
      };

      const palette = themeColors[selectedTheme] || themeColors.classic;

      ["primary_color", "secondary_color", "accent_color"].forEach(
        (name, index) => {
          const field = customizerForm.elements.namedItem(name);
          if (field) field.value = palette[index];
        }
      );

      updateCustomizerPreview();
    };

    customizerForm.querySelectorAll('input[name="theme"]').forEach(radio => {
      radio.addEventListener("change", applySelectedTheme);
    });

    customizerForm.addEventListener("input", updateCustomizerPreview);
    customizerForm.addEventListener("change", updateCustomizerPreview);

    const loadWebsiteSettings = async () => {
      try {
        const { settings } = await api.get("/pharmacy/website-settings");

        if (!settings) return;

        Object.entries(settings).forEach(([key, value]) => {
          if (value == null) return;

          if (key === "hero_banner_url") {
            savedHeroBannerUrl = value || "";
            return;
          }

          if (key === "theme") {
            const radio = customizerForm.querySelector(
              `input[name="theme"][value="${value}"]`
            );
            if (radio) radio.checked = true;
          } else {
            const field = customizerForm.elements.namedItem(key);
            if (field && typeof field.value !== "undefined") {
              field.value = value;
            }
          }
        });
      } catch (error) {
        setMessage(customizerForm, error.message, "error");
      }
    };

    customizerForm.addEventListener("submit", async event => {
      event.preventDefault();

      const settings = Object.fromEntries(new FormData(customizerForm).entries());
      settings.hero_banner_url = savedHeroBannerUrl;

      const selectedBannerFile = bannerFileInput?.files?.[0];
      const saveButton = customizerForm.querySelector("[data-save-customizer]");

      if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = "Saving...";
      }

      try {
        if (selectedBannerFile) {
          if (bannerUploadStatus) {
            bannerUploadStatus.textContent = "Uploading banner...";
          }

          const uploadForm = new FormData();
          uploadForm.append("banner", selectedBannerFile);

          const uploadResult = await api.upload(
            "/pharmacy/website-banner",
            uploadForm
          );

          if (!uploadResult.url) {
            throw new Error("Banner uploaded but no image URL was returned.");
          }

          settings.hero_banner_url = uploadResult.url;
          savedHeroBannerUrl = uploadResult.url;

          if (bannerUploadStatus) {
            bannerUploadStatus.textContent = "Banner uploaded successfully.";
          }
        }

        await api.put("/pharmacy/website-settings", settings);
        setMessage(customizerForm, "Website design saved successfully.", "success");
      } catch (error) {
        setMessage(customizerForm, error.message, "error");
      } finally {
        if (saveButton) {
          saveButton.disabled = false;
          saveButton.textContent = "Save website design";
        }
      }
    });

    await loadWebsiteSettings();
    updateCustomizerPreview();
  }

  // HELP CENTRE: OWNER COMPLAINTS
  const complaintForm = $("[data-complaint-form]");
  const complaintList = $("[data-my-complaints]");

  const loadMyComplaints = async () => {
    if (!complaintList) return;
    complaintList.innerHTML = '<p class="muted">Loading complaints...</p>';

    try {
      const result = await api.get("/support");
      const complaints = result.complaints || [];

      if (!complaints.length) {
        complaintList.innerHTML = '<p class="muted">You have not submitted any complaints yet.</p>';
        return;
      }

      complaintList.innerHTML = complaints.map(item => {
        const statusLabel = {
          open: "Open",
          in_progress: "In Progress",
          resolved: "Resolved"
        }[item.status] || item.status;

        const date = item.created_at
          ? new Date(item.created_at.replace(" ", "T") + (item.created_at.endsWith("Z") ? "" : "Z")).toLocaleString("en-IN")
          : "—";

        return `
          <div class="complaint-item">
            <div class="complaint-item-top">
              <strong>${escapeHtml(item.subject)}</strong>
              <span class="complaint-status ${escapeHtml(item.status)}">${escapeHtml(statusLabel)}</span>
            </div>
            <small>${escapeHtml(item.category)} · ${escapeHtml(date)}</small>
            <p>${escapeHtml(item.message)}</p>
            ${item.admin_reply ? `<div class="complaint-reply"><strong>MediWeb Support Reply</strong><p>${escapeHtml(item.admin_reply)}</p></div>` : ""}
            <small>Complaint ID: ${escapeHtml(item.id)}</small>
          </div>
        `;
      }).join("");
    } catch (error) {
      complaintList.innerHTML = `<p class="form-message error">${escapeHtml(error.message)}</p>`;
    }
  };

  complaintForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const button = complaintForm.querySelector("[data-complaint-submit]");
    const message = complaintForm.querySelector("[data-complaint-message]");
    const formData = new FormData(complaintForm);

    button.disabled = true;
    button.textContent = "Submitting...";
    message.textContent = "";

    try {
      const result = await api.post("/support", Object.fromEntries(formData.entries()));
      message.textContent = result.message || "Complaint submitted successfully.";
      message.className = "form-message success";
      complaintForm.reset();
      await loadMyComplaints();
    } catch (error) {
      message.textContent = error.message;
      message.className = "form-message error";
    } finally {
      button.disabled = false;
      button.textContent = "Submit Complaint";
    }
  });

  $("[data-refresh-complaints]")?.addEventListener("click", loadMyComplaints);

  // INITIAL LOAD
  await loadPharmacists();
  await loadProfile();
  await loadMyComplaints();
  await loadProducts();
  await loadAnalytics();
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}
