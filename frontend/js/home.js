document.addEventListener("DOMContentLoaded", async () => {
  const plansContainer = document.querySelector("[data-public-plans]");

  if (!plansContainer || !window.api) return;

  try {
    const response = await window.api.get("/plans");
    const plans = Array.isArray(response.plans) ? response.plans : [];

    plansContainer.replaceChildren();

    if (plans.length === 0) {
      plansContainer.textContent = "No subscription plans are currently available.";
      return;
    }

    plans.forEach((plan) => {
      const card = document.createElement("article");
      card.className = "price-card";
      card.tabIndex = 0;
      card.setAttribute("role", "link");
      card.setAttribute("aria-label", `Choose ${plan.name || "subscription plan"}`);

      card.addEventListener("click", (event) => {
        if (event.target.closest("a")) return;
        window.location.href = "./pages/register.html";
      });

      card.addEventListener("keydown", (event) => {
        if (event.target !== card) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          window.location.href = "./pages/register.html";
        }
      });

      const name = document.createElement("span");
      name.className = "plan-name";
      name.textContent = plan.name || "Subscription plan";

      const price = document.createElement("h3");
      const amount = Number(plan.monthly_price);

      price.textContent = Number.isFinite(amount)
        ? `₹${amount.toLocaleString("en-IN")}`
        : "Contact us";

      const period = document.createElement("span");
      period.textContent = "/month";
      price.appendChild(period);

      const description = document.createElement("p");
      description.textContent = "Subscription plan for your pharmacy.";

      const featuresList = document.createElement("ul");
      const features = Array.isArray(plan.features) ? plan.features : [];

      features.forEach((feature) => {
        const item = document.createElement("li");
        item.textContent = String(feature);
        featuresList.appendChild(item);
      });

      if (features.length === 0) {
        const item = document.createElement("li");
        item.textContent = "Features will be shared during setup.";
        featuresList.appendChild(item);
      }

      const link = document.createElement("a");
      link.className = "button button-outline";
      link.href = "./pages/register.html";
      link.textContent = "Get started";

      card.append(name, price, description, featuresList, link);
      plansContainer.appendChild(card);
    });

  } catch (error) {
    console.error("Unable to load subscription plans:", error);
    plansContainer.textContent =
      "Unable to load plans right now. Please try again later.";
  }
});
