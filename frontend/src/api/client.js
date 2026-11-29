const API_BASE = "http://127.0.0.1:8000";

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

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error("Could not reach the backend API at http://127.0.0.1:8000.");
  }

  if (res.status === 204) {
    return null;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(formatErrorDetail(data?.detail));
  }
  return data;
}

export const suppliersApi = {
  list: () => request("/suppliers"),
  create: (payload) =>
    request("/suppliers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id, payload) =>
    request(`/suppliers/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  remove: (id) =>
    request(`/suppliers/${id}`, {
      method: "DELETE",
    }),
};

function buildDateQuery(params = {}) {
  const qs = new URLSearchParams();
  if (params.from) qs.set("from", params.from);
  if (params.to) qs.set("to", params.to);
  const query = qs.toString();
  return query ? `?${query}` : "";
}

export const purchasesApi = {
  list: (params) => request(`/purchases${buildDateQuery(params)}`),
  create: (payload) =>
    request("/purchases", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id, payload) =>
    request(`/purchases/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  remove: (id) =>
    request(`/purchases/${id}`, {
      method: "DELETE",
    }),
};

export const salesApi = {
  list: (params) => request(`/sales${buildDateQuery(params)}`),
  create: (payload) =>
    request("/sales", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id, payload) =>
    request(`/sales/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  remove: (id) =>
    request(`/sales/${id}`, {
      method: "DELETE",
    }),
};

export const expensesApi = {
  list: (params) => request(`/expenses${buildDateQuery(params)}`),
  create: (payload) =>
    request("/expenses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id, payload) =>
    request(`/expenses/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  remove: (id) =>
    request(`/expenses/${id}`, {
      method: "DELETE",
    }),
};

function buildDashboardQuery(params = {}) {
  const qs = new URLSearchParams();
  if (params.from)  qs.set("from", params.from);
  if (params.to)    qs.set("to",   params.to);
  if (params.group) qs.set("group", params.group);
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.item_name) qs.set("item_name", params.item_name);
  if (params.supplier_id) qs.set("supplier_id", String(params.supplier_id));
  if (params.category) qs.set("category", params.category);
  const query = qs.toString();
  return query ? `?${query}` : "";
}

export const dashboardApi = {
  summary:          (params) => request(`/dashboard/summary${buildDashboardQuery(params)}`),
  compare:          (params) => request(`/dashboard/compare${buildDashboardQuery(params)}`),
  salesTrend:       (params) => request(`/dashboard/sales-trend${buildDashboardQuery(params)}`),
  topSuppliers:     (params) => request(`/dashboard/top-suppliers${buildDashboardQuery(params)}`),
  topItems:         (params) => request(`/dashboard/top-items${buildDashboardQuery(params)}`),
  supplierDues:     (params) => request(`/dashboard/supplier-dues${buildDashboardQuery(params)}`),
  expenseBreakdown: (params) => request(`/dashboard/expense-breakdown${buildDashboardQuery(params)}`),
  itemNames:        ()       => request("/dashboard/item-names"),
  itemPriceHistory: (item)   => request(`/dashboard/item-price-history${buildDashboardQuery({ item_name: item })}`),
  insights:         (params) => request(`/dashboard/insights${buildDashboardQuery(params)}`),
};

export const voiceApi = {
  parse: (text) =>
    request("/voice/parse", {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  parseAudio: (audioBlob, filename = "recording.webm") => {
    const formData = new FormData();
    formData.append("file", audioBlob, filename);
    return request("/voice/parse-audio", {
      method: "POST",
      body: formData,
    });
  },
};

export const forecastApi = {
  nextMonth: () => request("/forecast/next-month"),
  retrain: () =>
    request("/forecast/retrain", {
      method: "POST",
    }),
};

export default {
  request,
  suppliersApi,
  purchasesApi,
  salesApi,
  expensesApi,
  dashboardApi,
  voiceApi,
  forecastApi,
};
