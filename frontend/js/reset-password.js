
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("resetPasswordForm");
  const message = document.getElementById("formMessage");

  if (!form || !message) return;

  const params = new URLSearchParams(window.location.search);
  const resetToken = params.get("token");

  const button = form.querySelector('button[type="submit"]');

  if (!resetToken || resetToken.length !== 64) {
    message.textContent = "Invalid or missing reset link. Please request a new one.";
    message.classList.add("error");
    button.disabled = true;
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const password = form.elements.password.value;
    const confirmPassword = form.elements.confirmPassword.value;

    if (password.length < 8 || password.length > 128) {
      message.textContent = "Password must be between 8 and 128 characters.";
      message.className = "form-message error";
      return;
    }

    if (password !== confirmPassword) {
      message.textContent = "Passwords do not match.";
      message.className = "form-message error";
      return;
    }

    button.disabled = true;
    button.textContent = "Updating...";

    message.textContent = "";
    message.className = "form-message";

    try {
      const result = await api.post("/auth/reset-password", {
        token: resetToken,
        password
      });

      message.textContent = result.message || "Password reset successfully.";
      message.classList.add("success");

      form.reset();

      // Remove the sensitive token from the address bar.
      window.history.replaceState({}, document.title, window.location.pathname);

      setTimeout(() => {
        window.location.href = "./login.html";
      }, 2000);

    } catch (error) {
      message.textContent = error.message || "Password reset failed. Request a new link.";
      message.classList.add("error");

    } finally {
      button.disabled = false;
      button.textContent = "Update password →";
    }
  });
});
