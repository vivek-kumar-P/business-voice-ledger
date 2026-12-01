export const API_BASE = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

// --- 401 handler ---
// Set by AuthProvider at startup; called when any API request returns 401.
let _on401 = null;
export function set401Handler(fn) { _on401 = fn; }

// --- Token accessor ---
// Reads from localStorage so the client is always up-to-date even after
// expiry/logout events that happen in another tab.
function getToken() {
  return localStorage.getItem("bvl_token");
}

// --- Error formatting ---
function formatErrorDetail(detail) {
  if (!detail) return "Request failed.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((err) => {
        const loc = Array.isArray(err.loc) ? err.loc.slice(1).join(".") : "";
        return loc ? `${loc}: ${err.msg}` : err.msg;
      })
      .join("; ");
  }
  return "Request failed.";
}

// --- Core fetch wrapper ---
async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };

  // Attach JSON content-type for non-FormData bodies
  if (options.body && !(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  // Attach auth token
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("The request timed out. Please try again.");
    }
    throw new Error(`Could not reach the backend API at ${API_BASE}.`);
  }

  // Handle session expiry globally
  if (res.status === 401) {
    if (_on401) _on401();
    throw new Error("Session expired. Please log in again.");
  }

  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(formatErrorDetail(data?.detail));
  }
  return data;
}

// --- Suppliers ---
export const suppliersApi = {
  list:   ()             => request("/suppliers"),
  create: (payload)      => request("/suppliers",     { method: "POST",   body: JSON.stringify(payload) }),
  update: (id, payload)  => request(`/suppliers/${id}`, { method: "PUT",  body: JSON.stringify(payload) }),
  remove: (id)           => request(`/suppliers/${id}`, { method: "DELETE" }),
};

// --- Date query helper ---
function buildDateQuery(params = {}) {
  const qs = new URLSearchParams();
  if (params.from) qs.set("from", params.from);
  if (params.to)   qs.set("to",   params.to);
  const query = qs.toString();
  return query ? `?${query}` : "";
}

// --- Purchases ---
export const purchasesApi = {
  list:   (params)       => request(`/purchases${buildDateQuery(params)}`),
  create: (payload)      => request("/purchases",     { method: "POST",   body: JSON.stringify(payload) }),
  update: (id, payload)  => request(`/purchases/${id}`, { method: "PUT",  body: JSON.stringify(payload) }),
  remove: (id)           => request(`/purchases/${id}`, { method: "DELETE" }),
};

// --- Sales ---
export const salesApi = {
  list:   (params)       => request(`/sales${buildDateQuery(params)}`),
  create: (payload)      => request("/sales",         { method: "POST",   body: JSON.stringify(payload) }),
  update: (id, payload)  => request(`/sales/${id}`,   { method: "PUT",    body: JSON.stringify(payload) }),
  remove: (id)           => request(`/sales/${id}`,   { method: "DELETE" }),
};

// --- Expenses ---
export const expensesApi = {
  list:   (params)       => request(`/expenses${buildDateQuery(params)}`),
  create: (payload)      => request("/expenses",      { method: "POST",   body: JSON.stringify(payload) }),
  update: (id, payload)  => request(`/expenses/${id}`, { method: "PUT",   body: JSON.stringify(payload) }),
  remove: (id)           => request(`/expenses/${id}`, { method: "DELETE" }),
};

// --- Dashboard ---
function buildDashboardQuery(params = {}) {
  const qs = new URLSearchParams();
  if (params.from)        qs.set("from",        params.from);
  if (params.to)          qs.set("to",           params.to);
  if (params.group)       qs.set("group",        params.group);
  if (params.limit)       qs.set("limit",        String(params.limit));
  if (params.item_name)   qs.set("item_name",    params.item_name);
  if (params.supplier_id) qs.set("supplier_id",  String(params.supplier_id));
  if (params.category)    qs.set("category",     params.category);
  const query = qs.toString();
  return query ? `?${query}` : "";
}

export const dashboardApi = {
  summary:          (params) => request(`/dashboard/summary${buildDashboardQuery(params)}`),
  compare:          (params, options = {}) => request(`/dashboard/compare${buildDashboardQuery(params)}`, { signal: options.signal }),
  salesTrend:       (params) => request(`/dashboard/sales-trend${buildDashboardQuery(params)}`),
  topSuppliers:     (params) => request(`/dashboard/top-suppliers${buildDashboardQuery(params)}`),
  topItems:         (params) => request(`/dashboard/top-items${buildDashboardQuery(params)}`),
  supplierDues:     (params, options = {}) => request(`/dashboard/supplier-dues${buildDashboardQuery(params)}`, { signal: options.signal }),
  expenseBreakdown: (params) => request(`/dashboard/expense-breakdown${buildDashboardQuery(params)}`),
  itemNames:        ()       => request("/dashboard/item-names"),
  itemPriceHistory: (item)   => request(`/dashboard/item-price-history${buildDashboardQuery({ item_name: item })}`),
  insights:         (params, options = {}) => request(`/dashboard/insights${buildDashboardQuery(params)}`, { signal: options.signal }),
};

// --- Voice ---
export const voiceApi = {
  parse: (text) =>
    request("/voice/parse", { method: "POST", body: JSON.stringify({ text }) }),
  parseAudio: (audioBlob, filename = "recording.webm") => {
    const formData = new FormData();
    formData.append("file", audioBlob, filename);
    return request("/voice/parse-audio", { method: "POST", body: formData });
  },
};

// --- Scan ---
export const scanApi = {
  parseImage: (file) => {
    const formData = new FormData();
    formData.append("file", file, file.name || "bill.jpg");
    return request("/scan/parse-image", { method: "POST", body: formData });
  },
};

// --- Forecast ---
export const forecastApi = {
  nextMonth: ()  => request("/forecast/next-month"),
  retrain:   ()  => request("/forecast/retrain", { method: "POST" }),
};

export default { request, suppliersApi, purchasesApi, salesApi, expensesApi, dashboardApi, voiceApi, scanApi, forecastApi };
