
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("forgotPasswordForm");
  const message = document.getElementById("formMessage");

  if (!form || !message) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = form.querySelector('button[type="submit"]');
    const email = form.elements.email.value.trim();

    button.disabled = true;
    button.textContent = "Sending...";

    message.textContent = "";
    message.className = "form-message";

    try {
      const result = await api.post("/auth/forgot-password", { email });

      message.textContent =
        result.message ||
        "If an account exists with this email, a reset link will be sent.";

      message.classList.add("success");

      form.reset();

    } catch (error) {
      message.textContent =
        error.message || "Unable to send reset link. Please try again.";

      message.classList.add("error");

    } finally {
      button.disabled = false;
      button.textContent = "Send reset link →";
    }
  });
});
