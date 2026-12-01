import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useOutletContext } from "react-router-dom";
import { dashboardApi, suppliersApi } from "../api/client";
import { queryKeys } from "../queryKeys";
import ForecastWidget from "../components/ForecastWidget";
import MobileHome from "../components/MobileHome";
import { formatINR, formatLocalDate } from "../utils/format";

// ─── Colour palette ───────────────────────────────────────────────────────────
const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#f97316", "#84cc16"];

const CATEGORIES = ["shirt", "saree", "kurta", "fabric", "jeans", "other"];

// ─── Period helpers ───────────────────────────────────────────────────────────
function todayStr() {
  return formatLocalDate(new Date());
}

function isoDate(d) {
  return formatLocalDate(d);
}

function periodRange(period) {
  const today = new Date();
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();

  if (period === "7days" || period === "30days") {
    const start = new Date(today);
    start.setDate(d - (period === "7days" ? 6 : 29));
    return { from: isoDate(start), to: todayStr() };
  }
  if (period === "week") {
    const dow = today.getDay(); // 0=Sun
    const monday = new Date(today);
    monday.setDate(d - ((dow + 6) % 7));
    return { from: isoDate(monday), to: todayStr() };
  }
  if (period === "month") {
    return { from: `${y}-${String(m + 1).padStart(2, "0")}-01`, to: todayStr() };
  }
  if (period === "3months") {
    const start = new Date(today);
    start.setMonth(m - 2);
    start.setDate(1);
    return { from: isoDate(start), to: todayStr() };
  }
  if (period === "year") {
    return { from: `${y}-01-01`, to: todayStr() };
  }
  return { from: "", to: "" }; // custom
}

function daysBetween(from, to) {
  if (!from || !to) return 0;
  return Math.round((new Date(to) - new Date(from)) / 86_400_000);
}

function autoGroup(from, to) {
  const days = daysBetween(from, to);
  if (days <= 31) return "day";
  if (days <= 90) return "week";
  return "month";
}

// ─── Shared sub-components ────────────────────────────────────────────────────

function Spinner() {
  return (
    <div className="flex items-center justify-center py-12">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
    </div>
  );
}

function Empty({ text = "No data for this period." }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-slate-400">
      <svg className="mb-2 h-10 w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M9 17v-6m3 6V7m3 10v-4M3 20h18" />
      </svg>
      <p className="text-sm">{text}</p>
    </div>
  );
}

function WidgetCard({ title, action, children, className = "" }) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white shadow-xs ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
          {title && <h3 className="text-sm font-semibold text-slate-700">{title}</h3>}
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

function inrFormatter(value) {
  return [formatINR(value), ""];
}

function inrTickFormatter(value) {
  if (value >= 1_00_000) return `₹${(value / 1_00_000).toFixed(1)}L`;
  if (value >= 1_000) return `₹${(value / 1_000).toFixed(0)}K`;
  return `₹${value}`;
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({ label, value, change, loading, colorClass = "text-slate-900" }) {
  const renderDelta = () => {
    if (change === null || change === undefined) {
      return <span className="text-xs text-slate-400">No prior data</span>;
    }
    if (change === 0) {
      return <span className="text-xs font-medium text-slate-500">0.0% vs prev</span>;
    }
    const isUp = change > 0;
    return (
      <span className={`text-xs font-semibold ${isUp ? "text-emerald-600" : "text-red-600"}`}>
        {isUp ? "↑" : "↓"} {Math.abs(change).toFixed(1)}%{" "}
        <span className="font-normal text-slate-400">vs prev</span>
      </span>
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      {loading ? (
        <div className="mt-2 space-y-2">
          <div className="h-7 w-28 animate-pulse rounded-md bg-slate-100" />
          <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
        </div>
      ) : (
        <>
          <p className={`mt-1 text-2xl font-bold ${colorClass}`}>{formatINR(value)}</p>
          <div className="mt-1">{renderDelta()}</div>
        </>
      )}
    </div>
  );
}

// ─── Insights Card ────────────────────────────────────────────────────────────

function InsightsCard({ params }) {
  const query = useQuery({
    queryKey: queryKeys.dashboard.insights(params),
    queryFn: () => dashboardApi.insights(params),
    enabled: Boolean(params.from && params.to),
  });
  const data = query.data;
  const loading = query.isPending;

  return (
    <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-5 py-4">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-indigo-900">This period at a glance</span>
      </div>
      {loading ? (
        <div className="mt-2 h-5 w-3/4 animate-pulse rounded bg-indigo-100" />
      ) : query.isError && !data ? (
        <button type="button" onClick={() => query.refetch()} className="mt-2 min-h-11 text-left text-sm font-medium text-red-700">
          Couldn’t load insights · Retry ({query.error.message})
        </button>
      ) : data?.sentences?.length ? (
        <p className="mt-1.5 text-sm leading-relaxed text-indigo-950">
          {data.summary_text}
        </p>
      ) : (
        <p className="mt-1.5 text-sm text-indigo-700/70">Select a date range to view insights.</p>
      )}
    </div>
  );
}

// ─── Period + Filter Bar ──────────────────────────────────────────────────────

const PERIODS = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "3months", label: "Last 3 months" },
  { id: "year", label: "This year" },
  { id: "custom", label: "Custom" },
];

function FilterBar({
  period,
  setPeriod,
  customFrom,
  setCustomFrom,
  customTo,
  setCustomTo,
  suppliers,
  suppliersError,
  retrySuppliers,
  supplierId,
  setSupplierId,
  category,
  setCategory,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            onClick={() => setPeriod(p.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              period === p.id
                ? "bg-indigo-600 text-white"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {p.label}
          </button>
        ))}
        {period === "custom" && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customFrom}
              max={customTo || todayStr()}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
            />
            <span className="text-slate-400">→</span>
            <input
              type="date"
              value={customTo}
              min={customFrom}
              max={todayStr()}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Supplier & Category dropdowns */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter by supplier"
          value={supplierId}
          onChange={(e) => setSupplierId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Suppliers</option>
          {suppliers.map((s) => (
            <option key={s.id} value={String(s.id)}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c.charAt(0).toUpperCase() + c.slice(1)}
            </option>
          ))}
        </select>
      </div>
      {suppliersError && (
        <p role="alert" className="w-full text-sm text-red-700">
          Couldn’t load suppliers ·{" "}
          <button type="button" onClick={retrySuppliers} className="font-semibold underline">Retry</button>
          <span className="block text-xs">{suppliersError}</span>
        </p>
      )}
    </div>
  );
}

// ─── Widget: Sales Trend ──────────────────────────────────────────────────────

function SalesTrendWidget({ params }) {
  const group = autoGroup(params.from, params.to);
  const trendParams = { from: params.from, to: params.to, group };
  const query = useQuery({
    queryKey: queryKeys.dashboard.salesTrend(trendParams),
    queryFn: () => dashboardApi.salesTrend(trendParams),
    enabled: Boolean(params.from && params.to),
  });
  const data = query.data;
  const loading = query.isPending;
  const error = query.isError && !query.data ? query.error.message : null;

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((row) => ({
      label: row.month || row.week_start || row.date,
      total_sales: row.total_sales,
    }));
  }, [data]);

  return (
    <WidgetCard title="Sales Trend">
      {loading ? <Spinner /> : error ? <Empty text={error} /> : chartData.length === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={chartData} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
            <YAxis tickFormatter={inrTickFormatter} tick={{ fontSize: 11, fill: "#64748b" }} width={64} />
            <Tooltip formatter={inrFormatter} labelStyle={{ color: "#1e293b", fontWeight: 600 }} />
            <Line
              type="monotone" dataKey="total_sales" name="Sales"
              stroke="#6366f1" strokeWidth={2.5} dot={{ r: 3, fill: "#6366f1" }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </WidgetCard>
  );
}

// ─── Widget: Payment Split Donut ──────────────────────────────────────────────

export function PaymentSplitWidget({ summary, loading }) {
  const data = useMemo(() => {
    if (!summary) return [];
    return [
      { name: "Cash", value: summary.cash_total },
      { name: "Online", value: summary.online_total },
      { name: "Card", value: summary.card_total },
    ].filter((d) => d.value > 0);
  }, [summary]);

  return (
    <WidgetCard title="Payment Split">
      {loading ? <Spinner /> : data.length === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height={240}>
          <PieChart>
            <Pie
              data={data} dataKey="value" nameKey="name"
              cx="50%" cy="50%" innerRadius={60} outerRadius={95}
              paddingAngle={3}
            >
              {data.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => formatINR(v)} />
            <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      )}
    </WidgetCard>
  );
}

// ─── Widget: Top Suppliers Bar ────────────────────────────────────────────────

export function TopSuppliersWidget({ params }) {
  const topSupplierParams = { ...params, limit: 5 };
  const query = useQuery({
    queryKey: queryKeys.dashboard.topSuppliers(topSupplierParams),
    queryFn: () => dashboardApi.topSuppliers(topSupplierParams),
    enabled: Boolean(params.from && params.to),
  });
  const data = query.data;
  const loading = query.isPending;
  const error = query.isError && !query.data ? query.error.message : null;

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((r) => ({
      name: r.supplier_name.length > 18 ? r.supplier_name.slice(0, 16) + "…" : r.supplier_name,
      amount: r.total_amount,
    }));
  }, [data]);

  return (
    <WidgetCard title="Top Suppliers (by purchase ₹)">
      {loading ? <Spinner /> : error ? <Empty text={error} /> : chartData.length === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
            <XAxis type="number" tickFormatter={inrTickFormatter} tick={{ fontSize: 11, fill: "#64748b" }} />
            <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: "#64748b" }} />
            <Tooltip formatter={(v) => formatINR(v)} />
            <Bar dataKey="amount" name="Purchases" radius={[0, 4, 4, 0]}>
              {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </WidgetCard>
  );
}

// ─── Widget: Top Categories Bar ───────────────────────────────────────────────

export function TopCategoriesWidget({ params }) {
  const topItemParams = { ...params, limit: 10 };
  const query = useQuery({
    queryKey: queryKeys.dashboard.topItems(topItemParams),
    queryFn: () => dashboardApi.topItems(topItemParams),
    enabled: Boolean(params.from && params.to),
  });
  const data = query.data;
  const loading = query.isPending;
  const error = query.isError && !query.data ? query.error.message : null;

  const chartData = useMemo(() => {
    if (!data?.category_totals) return [];
    return data.category_totals.map((r) => ({
      name: r.category ? r.category.charAt(0).toUpperCase() + r.category.slice(1) : "Other",
      amount: r.total_amount,
    }));
  }, [data]);

  return (
    <WidgetCard title="Top Categories Bought">
      {loading ? <Spinner /> : error ? <Empty text={error} /> : chartData.length === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ top: 4, right: 16, left: 0, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} angle={-20} textAnchor="end" />
            <YAxis tickFormatter={inrTickFormatter} tick={{ fontSize: 11, fill: "#64748b" }} width={64} />
            <Tooltip formatter={(v) => formatINR(v)} />
            <Bar dataKey="amount" name="Purchases" radius={[4, 4, 0, 0]}>
              {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </WidgetCard>
  );
}

// ─── Widget: Expense Breakdown Donut ─────────────────────────────────────────

export function ExpenseBreakdownWidget({ params }) {
  const breakdownParams = { from: params.from, to: params.to };
  const query = useQuery({
    queryKey: queryKeys.dashboard.expenseBreakdown(breakdownParams),
    queryFn: () => dashboardApi.expenseBreakdown(breakdownParams),
    enabled: Boolean(params.from && params.to),
  });
  const data = query.data;
  const loading = query.isPending;
  const error = query.isError && !query.data ? query.error.message : null;

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((r) => ({
      name: r.category.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      value: r.total_amount,
    }));
  }, [data]);

  return (
    <WidgetCard title="Expense Breakdown">
      {loading ? <Spinner /> : error ? <Empty text={error} /> : chartData.length === 0 ? <Empty /> : (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie
              data={chartData} dataKey="value" nameKey="name"
              cx="50%" cy="50%" innerRadius={55} outerRadius={90}
              paddingAngle={3}
            >
              {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip formatter={(v) => formatINR(v)} />
            <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      )}
    </WidgetCard>
  );
}

// ─── Widget: Supplier Dues Table ──────────────────────────────────────────────

export function SupplierDuesWidget({ supplierId, category }) {
  const duesParams = { supplier_id: supplierId, category };
  const query = useQuery({
    queryKey: queryKeys.dashboard.supplierDues(duesParams),
    queryFn: ({ signal }) => dashboardApi.supplierDues(duesParams, { signal }),
  });
  const data = query.data;
  const loading = query.isPending;
  const error = query.isError && !query.data ? query.error.message : null;

  return (
    <WidgetCard title="Supplier Dues (all-time)">
      {loading ? <Spinner /> : error ? <Empty text={error} /> : !data || data.length === 0 ? <Empty /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="pb-2 pr-4">Supplier</th>
                <th className="pb-2 pr-4 text-right">Total Billed</th>
                <th className="pb-2 pr-4 text-right">Paid</th>
                <th className="pb-2 text-right">Amount Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {data.map((row) => (
                <tr key={row.supplier_id} className="hover:bg-slate-50">
                  <td className="py-2 pr-4 font-medium text-slate-800">{row.supplier_name}</td>
                  <td className="py-2 pr-4 text-right text-slate-600">{formatINR(row.total_billed)}</td>
                  <td className="py-2 pr-4 text-right text-slate-600">{formatINR(row.total_paid)}</td>
                  <td className={`py-2 text-right font-semibold ${row.amount_due > 0 ? "text-red-600" : "text-emerald-600"}`}>
                    {formatINR(row.amount_due)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WidgetCard>
  );
}

// ─── Widget: Item Price History ───────────────────────────────────────────────

export function ItemPriceHistoryWidget() {
  const itemNamesQuery = useQuery({
    queryKey: queryKeys.dashboard.itemNames,
    queryFn: dashboardApi.itemNames,
  });
  const itemNames = itemNamesQuery.data || [];
  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState("");
  const historyQuery = useQuery({
    queryKey: queryKeys.dashboard.itemPriceHistory(selectedItem),
    queryFn: () => dashboardApi.itemPriceHistory(selectedItem),
    enabled: Boolean(selectedItem),
  });
  const history = historyQuery.data || [];
  const loading = historyQuery.isPending;

  useEffect(() => {
    if (itemNames.length && !selectedItem) setSelectedItem(itemNames[0]);
  }, [itemNames, selectedItem]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return itemNames;
    return itemNames.filter((name) => name.toLowerCase().includes(q));
  }, [itemNames, search]);

  // Keep selectedItem in sync when search narrows down options
  useEffect(() => {
    if (filteredItems.length > 0 && !filteredItems.includes(selectedItem)) {
      setSelectedItem(filteredItems[0]);
    }
  }, [filteredItems, selectedItem]);

  // Pivot history into [{ date, [supplierName]: price_per_unit }]
  const { chartData, supplierNames } = useMemo(() => {
    const supSet = new Set();
    const byDate = {};
    for (const row of history) {
      supSet.add(row.supplier_name);
      if (!byDate[row.date]) byDate[row.date] = { date: row.date };
      byDate[row.date][row.supplier_name] = row.price_per_unit;
    }
    const sorted = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
    return { chartData: sorted, supplierNames: Array.from(supSet) };
  }, [history]);

  const selectorControls = (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search item…"
        aria-label="Search purchased item"
        className="w-44 rounded-lg border border-slate-300 px-3 py-1 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
      />
      <select
        aria-label="Select item for price history"
        value={selectedItem}
        onChange={(e) => setSelectedItem(e.target.value)}
        className="max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
      >
        {filteredItems.length === 0 ? (
          <option value="">No matching items</option>
        ) : (
          filteredItems.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))
        )}
      </select>
    </div>
  );

  return (
    <WidgetCard title="Item Price History (₹ / unit)" action={selectorControls}>
      {itemNamesQuery.isError && !itemNamesQuery.data ? (
        <button type="button" onClick={() => itemNamesQuery.refetch()} className="min-h-11 text-sm font-medium text-red-700">
          Couldn’t load items · Retry ({itemNamesQuery.error.message})
        </button>
      ) : loading ? <Spinner /> : historyQuery.isError && !historyQuery.data ? (
        <button type="button" onClick={() => historyQuery.refetch()} className="min-h-11 text-sm font-medium text-red-700">
          Couldn’t load price history · Retry ({historyQuery.error.message})
        </button>
      ) : chartData.length === 0 ? (
        <Empty text="No purchase price history for this item." />
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={chartData} margin={{ top: 8, right: 20, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
            <YAxis tickFormatter={inrTickFormatter} tick={{ fontSize: 11, fill: "#64748b" }} width={64} />
            <Tooltip formatter={(v, name) => [formatINR(v), name]} labelStyle={{ color: "#1e293b", fontWeight: 600 }} />
            <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
            {supplierNames.map((supName, i) => (
              <Line
                key={supName}
                type="monotone"
                dataKey={supName}
                name={supName}
                stroke={COLORS[i % COLORS.length]}
                strokeWidth={2.5}
                dot={{ r: 4 }}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </WidgetCard>
  );
}

// ─── Main Dashboard Page ──────────────────────────────────────────────────────

export default function Dashboard() {
  const { openSpeak, openScan, openCreate } = useOutletContext();
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const [period, setPeriod] = useState(() =>
    window.matchMedia("(max-width: 767px)").matches ? "30days" : "month"
  );
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState(todayStr());

  const suppliersQuery = useQuery({
    queryKey: queryKeys.suppliers,
    queryFn: suppliersApi.list,
  });
  const suppliers = suppliersQuery.data || [];
  const suppliersError = suppliersQuery.isError && !suppliersQuery.data
    ? suppliersQuery.error.message
    : "";
  const [supplierId, setSupplierId] = useState("");
  const [category, setCategory] = useState("");

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const updateViewport = (event) => {
      setIsMobile(event.matches);
      if (event.matches) setPeriod((current) => current === "week" ? "7days" : current);
      else setPeriod((current) => ["7days", "30days"].includes(current) ? "month" : current);
    };
    mediaQuery.addEventListener("change", updateViewport);
    return () => mediaQuery.removeEventListener("change", updateViewport);
  }, []);

  // Resolve effective from/to from selected period
  const { from, to } = useMemo(() => {
    if (period === "custom") return { from: customFrom, to: customTo };
    return periodRange(period);
  }, [period, customFrom, customTo]);

  // Unified filter params passed to widgets
  const params = useMemo(
    () => ({
      from,
      to,
      supplier_id: supplierId ? Number(supplierId) : undefined,
      category: category || undefined,
    }),
    [from, to, supplierId, category]
  );

  const compareQuery = useQuery({
    queryKey: queryKeys.dashboard.compare(params),
    queryFn: ({ signal }) => dashboardApi.compare(params, { signal }),
    enabled: period !== "custom" || Boolean(customFrom && customTo),
  });
  const compareData = compareQuery.data;
  const compareError = compareQuery.isError && !compareData
    ? compareQuery.error.message
    : "";
  const sumLoading = compareQuery.isPending;

  const summary = compareData?.current || null;
  const changes = compareData?.changes || {};

  const profitColor = summary
    ? summary.net_profit >= 0 ? "text-emerald-600" : "text-red-600"
    : "text-slate-900";

  if (isMobile) {
    return (
      <MobileHome
        params={params}
        summary={summary}
        previousSummary={compareData?.previous}
        changes={changes}
        loading={sumLoading}
        summaryError={compareError}
        retrySummary={() => compareQuery.refetch()}
        period={period}
        setPeriod={setPeriod}
        customFrom={customFrom}
        setCustomFrom={setCustomFrom}
        customTo={customTo}
        setCustomTo={setCustomTo}
        suppliers={suppliers}
        suppliersError={suppliersError}
        retrySuppliers={() => suppliersQuery.refetch()}
        supplierId={supplierId}
        setSupplierId={setSupplierId}
        category={category}
        setCategory={setCategory}
        openSpeak={openSpeak}
        openScan={openScan}
        openCreate={openCreate}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="mt-0.5 text-sm text-slate-500">Business at a glance</p>
      </div>

      {/* Period selector + Supplier/Category filters */}
      <FilterBar
        period={period} setPeriod={setPeriod}
        customFrom={customFrom} setCustomFrom={setCustomFrom}
        customTo={customTo} setCustomTo={setCustomTo}
        suppliers={suppliers}
        suppliersError={suppliersError}
        retrySuppliers={() => suppliersQuery.refetch()}
        supplierId={supplierId} setSupplierId={setSupplierId}
        category={category} setCategory={setCategory}
      />

      {/* Rule-based summary insights */}
      <InsightsCard params={params} />

      {/* Next month sales forecast (ignores dashboard filters) */}
      <ForecastWidget />

      {/* KPI cards with period comparison */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard
          label="Total Sales"
          value={summary?.total_sales}
          change={changes.total_sales}
          loading={sumLoading}
        />
        <KpiCard
          label="Total Purchases"
          value={summary?.total_purchases}
          change={changes.total_purchases}
          loading={sumLoading}
        />
        <KpiCard
          label="Total Expenses"
          value={summary?.total_expenses}
          change={changes.total_expenses}
          loading={sumLoading}
        />
        <KpiCard
          label="Net Profit"
          value={summary?.net_profit}
          change={changes.net_profit}
          loading={sumLoading}
          colorClass={profitColor}
        />
        <KpiCard
          label="Customer Dues"
          value={summary?.customer_dues}
          change={changes.customer_dues}
          loading={sumLoading}
          colorClass="text-amber-600"
        />
      </div>

      {/* Row 1: Sales trend (wide) + Payment split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SalesTrendWidget params={params} />
        </div>
        <PaymentSplitWidget summary={summary} loading={sumLoading} />
      </div>

      {/* Row 2: Top suppliers + Top categories */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TopSuppliersWidget params={params} />
        <TopCategoriesWidget params={params} />
      </div>

      {/* Row 3: Expense breakdown + Supplier dues table */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ExpenseBreakdownWidget params={params} />
        <SupplierDuesWidget supplierId={params.supplier_id} category={params.category} />
      </div>

      {/* Row 4: Item price history */}
      <ItemPriceHistoryWidget />
    </div>
  );
}
