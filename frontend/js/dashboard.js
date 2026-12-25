document.addEventListener("DOMContentLoaded", async () => {
  const nameEl = document.querySelector("[data-user-name]");
  const profileForm = document.querySelector("[data-pharmacy-form]");
  const productForm = document.querySelector("[data-product-form]");
  const productList = document.querySelector("[data-product-list]");
  const user = JSON.parse(localStorage.getItem("mediweb_user") || "null");
  if (nameEl) nameEl.textContent = user?.name || "Pharmacy owner";
  const logout = document.querySelector("[data-logout]");
  if (logout) logout.addEventListener("click", () => { localStorage.removeItem("mediweb_token"); localStorage.removeItem("mediweb_user"); location.href = "./login.html"; });
  const loadProducts = async () => {
    if (!productList) return;
    try {
      const { products } = await api.get("/products");
      productList.innerHTML = products.length ? products.map(p => `<div class="product-row"><span><strong>${escapeHtml(p.name)}</strong><br><small>${escapeHtml(p.category || "Uncategorised")} · ₹${Number(p.price).toFixed(2)}</small></span><button class="button button-outline" data-delete="${p._id}">Delete</button></div>`).join("") : '<p class="muted">No products yet. Add your first product above.</p>';
      productList.querySelectorAll("[data-delete]").forEach(btn => btn.addEventListener("click", async () => { if (confirm("Delete this product?")) { await api.delete(`/products/${btn.dataset.delete}`); loadProducts(); } }));
    } catch (e) { productList.textContent = e.message; }
  };
  if (profileForm) {
    try {
      const { pharmacy } = await api.get("/pharmacy/me");
      if (pharmacy) ["name","slug","phone","address","description"].forEach(k => { if (profileForm.elements[k]) profileForm.elements[k].value = pharmacy[k] || ""; });
    } catch (e) { /* New account may not have a pharmacy profile yet. */ }
    profileForm.addEventListener("submit", async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(profileForm).entries());
      const msg = profileForm.querySelector(".form-message");
      try { await api.put("/pharmacy/me", data); msg.textContent = "Pharmacy profile saved."; msg.className = "form-message success"; }
      catch (err) { msg.textContent = err.message; msg.className = "form-message error"; }
    });
  }
  if (productForm) productForm.addEventListener("submit", async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(productForm).entries());
    const msg = productForm.querySelector(".form-message");
    try { await api.post("/products", data); productForm.reset(); msg.textContent = "Product added."; msg.className = "form-message success"; loadProducts(); }
    catch (err) { msg.textContent = err.message; msg.className = "form-message error"; }
  });
  loadProducts();
});
function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
