
// Shared MediWeb API helper
const API_BASE =
  window.MEDIWEB_API_BASE ||
  ((window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1")
    ? "http://localhost:8791/api"
    : "https://mediweb-api.shauryabolgerr.workers.dev/api");

const api = {
  async request(path, options = {}) {
    const token = localStorage.getItem("mediweb_token");

    const headers = {
      "Content-Type": "application/json",
      ...(options.headers || {})
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "Something went wrong");
    }

    return data;
  },

  get(path) {
    return this.request(path);
  },

  post(path, body) {
    return this.request(path, {
      method: "POST",
      body: JSON.stringify(body)
    });
  },

  put(path, body) {
    return this.request(path, {
      method: "PUT",
      body: JSON.stringify(body)
    });
  },

  upload(path, formData) {
    const token = localStorage.getItem("mediweb_token");
    const headers = {};

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    return fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers,
      body: formData
    }).then(async response => {
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "Image upload failed.");
      }

      return data;
    });
  },

  delete(path) {
    return this.request(path, {
      method: "DELETE"
    });
  }
};

window.api = api;
