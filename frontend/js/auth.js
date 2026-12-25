document.addEventListener("DOMContentLoaded", () => {
  const form = document.querySelector("[data-auth-form]");
  if (!form) return;
  const message = document.querySelector(".form-message");
  const setMessage = (text, type = "error") => { message.textContent = text; message.className = `form-message ${type}`; };
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const isRegister = form.dataset.authForm === "register";
    try {
      const result = await api.post(isRegister ? "/auth/register" : "/auth/login", values);
      localStorage.setItem("mediweb_token", result.token);
      localStorage.setItem("mediweb_user", JSON.stringify(result.user));
      setMessage("Success! Opening your dashboard…", "success");
      window.location.href = "./dashboard.html";
    } catch (error) { setMessage(error.message); }
  });
});
