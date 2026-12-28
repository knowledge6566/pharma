document.addEventListener("DOMContentLoaded", () => {
  const form = document.querySelector("[data-auth-form]");

  if (!form) return;

  const formType = form.dataset.authForm;
  const message = form.querySelector(".form-message");
  const button = form.querySelector('button[type="submit"]');

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const email = String(formData.get("email") || "").trim().toLowerCase();
    const password = String(formData.get("password") || "");

    const payload = { email, password };

    if (formType === "register") {
      payload.name = String(formData.get("name") || "").trim();
    }

    if (formType !== "login" && formType !== "register") return;

    message.textContent = "";
    message.className = "form-message";

    button.disabled = true;
    button.textContent = formType === "login" ? "Logging in..." : "Creating account...";

    try {
      const endpoint = formType === "login" ? "/auth/login" : "/auth/register";
      const result = await window.api.post(endpoint, payload);

      if (!result.token || !result.user) {
        throw new Error("Invalid server response.");
      }

      localStorage.setItem("mediweb_token", result.token);
      localStorage.setItem("mediweb_user", JSON.stringify(result.user));

      message.textContent = "Success! Redirecting...";
      message.classList.add("success");

      window.location.href = "./dashboard.html";

    } catch (error) {
      message.textContent = error.message || "Unable to continue. Please try again.";
      message.classList.add("error");

    } finally {
      button.disabled = false;
      button.textContent = formType === "login" ? "Log in →" : "Create account →";
    }
  });
});
