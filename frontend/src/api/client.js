import { queryClient } from "../queryClient";
import { queryKeys } from "../queryKeys";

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

async function mutate(path, options, affectedQueries) {
  const data = await request(path, options);
  affectedQueries.forEach((queryKey) => {
    queryClient.invalidateQueries({ queryKey });
  });
  return data;
}

// --- Suppliers ---
export const suppliersApi = {
  list:   ()             => request("/suppliers"),
  create: async (payload) => {
    const created = await mutate("/suppliers", { method: "POST", body: JSON.stringify(payload) }, [queryKeys.suppliers, queryKeys.dashboard.all]);
    queryClient.setQueryData(queryKeys.suppliers, (current) =>
      current && !current.some((supplier) => supplier.id === created.id)
        ? [...current, created]
        : current
    );
    return created;
  },
  update: (id, payload)  => mutate(`/suppliers/${id}`, { method: "PUT",  body: JSON.stringify(payload) }, [queryKeys.suppliers, queryKeys.entries, queryKeys.purchases, queryKeys.dashboard.all]),
  remove: (id)           => mutate(`/suppliers/${id}`, { method: "DELETE" }, [queryKeys.suppliers, queryKeys.dashboard.all]),
};

// --- Date query helper ---
function buildDateQuery(params = {}) {
  const qs = new URLSearchParams();
  if (params.from) qs.set("from", params.from);
  if (params.to)   qs.set("to",   params.to);
  if (params.supplier_id) qs.set("supplier_id", String(params.supplier_id));
  if (params.limit) qs.set("limit", String(params.limit));
  const query = qs.toString();
  return query ? `?${query}` : "";
}

// --- Purchases ---
export const purchasesApi = {
  list:   (params)       => request(`/purchases${buildDateQuery(params)}`),
  create: (payload)      => mutate("/purchases",     { method: "POST",   body: JSON.stringify(payload) }, [queryKeys.purchases, queryKeys.entries, queryKeys.dashboard.all]),
  update: (id, payload)  => mutate(`/purchases/${id}`, { method: "PUT",  body: JSON.stringify(payload) }, [queryKeys.purchases, queryKeys.entries, queryKeys.dashboard.all]),
  remove: (id)           => mutate(`/purchases/${id}`, { method: "DELETE" }, [queryKeys.purchases, queryKeys.entries, queryKeys.dashboard.all]),
};

// --- Sales ---
export const salesApi = {
  list:   (params)       => request(`/sales${buildDateQuery(params)}`),
  create: (payload)      => mutate("/sales",         { method: "POST",   body: JSON.stringify(payload) }, [queryKeys.sales, queryKeys.entries, queryKeys.dashboard.all, queryKeys.forecast]),
  update: (id, payload)  => mutate(`/sales/${id}`,   { method: "PUT",    body: JSON.stringify(payload) }, [queryKeys.sales, queryKeys.entries, queryKeys.dashboard.all, queryKeys.forecast]),
  remove: (id)           => mutate(`/sales/${id}`,   { method: "DELETE" }, [queryKeys.sales, queryKeys.entries, queryKeys.dashboard.all, queryKeys.forecast]),
};

// --- Expenses ---
export const expensesApi = {
  list:   (params)       => request(`/expenses${buildDateQuery(params)}`),
  create: (payload)      => mutate("/expenses",      { method: "POST",   body: JSON.stringify(payload) }, [queryKeys.expenses, queryKeys.entries, queryKeys.dashboard.all]),
  update: (id, payload)  => mutate(`/expenses/${id}`, { method: "PUT",  body: JSON.stringify(payload) }, [queryKeys.expenses, queryKeys.entries, queryKeys.dashboard.all]),
  remove: (id)           => mutate(`/expenses/${id}`, { method: "DELETE" }, [queryKeys.expenses, queryKeys.entries, queryKeys.dashboard.all]),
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
  parseImage: (file, options = {}) => {
    const formData = new FormData();
    formData.append("file", file, file.name || "bill.jpg");
    return request("/scan/parse-image", { method: "POST", body: formData, signal: options.signal });
  },
};

// --- Forecast ---
export const forecastApi = {
  nextMonth: ()  => request("/forecast/next-month"),
  retrain:   ()  => mutate("/forecast/retrain", { method: "POST" }, [queryKeys.forecast]),
};

export default { request, suppliersApi, purchasesApi, salesApi, expensesApi, dashboardApi, voiceApi, scanApi, forecastApi };
