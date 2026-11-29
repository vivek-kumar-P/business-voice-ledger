import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  LineChart,
  Line,
} from "recharts";
import { dashboardApi } from "../api/client";
import { formatINR, formatLocalDate } from "../utils/format";

// ─── Colour palette ───────────────────────────────────────────────────────────
const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#f97316", "#84cc16"];
const PROFIT_POS = "#10b981";
const PROFIT_NEG = "#ef4444";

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
  if (days <= 31)  return "day";
  if (days <= 90)  return "week";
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

function WidgetCard({ title, children, className = "" }) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white shadow-xs ${className}`}>
      {title && (
        <div className="border-b border-slate-100 px-5 py-3">
          <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

// INR tooltip formatter for Recharts
function inrFormatter(value) {
  return [formatINR(value), ""];
}

function inrTickFormatter(value) {
  if (value >= 1_00_000) return `₹${(value / 1_00_000).toFixed(1)}L`;
  if (value >= 1_000)   return `₹${(value / 1_000).toFixed(0)}K`;
  return `₹${value}`;
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({ label, value, loading, colorClass = "text-slate-900" }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      {loading ? (
        <div className="mt-2 h-7 w-28 animate-pulse rounded-md bg-slate-100" />
      ) : (
        <p className={`mt-1 text-2xl font-bold ${colorClass}`}>{formatINR(value)}</p>
      )}
    </div>
  );
}

// ─── Period Selector ──────────────────────────────────────────────────────────

const PERIODS = [
  { id: "week",    label: "This week" },
  { id: "month",   label: "This month" },
  { id: "3months", label: "Last 3 months" },
  { id: "year",    label: "This year" },
  { id: "custom",  label: "Custom" },
];

function PeriodSelector({ period, setPeriod, customFrom, setCustomFrom, customTo, setCustomTo }) {
  return (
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
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          />
          <span className="text-slate-400">→</span>
          <input
            type="date"
            value={customTo}
            min={customFrom}
            max={todayStr()}
            onChange={(e) => setCustomTo(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}

// ─── Widget: Sales Trend ──────────────────────────────────────────────────────

function SalesTrendWidget({ params }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const group = autoGroup(params.from, params.to);
    dashboardApi.salesTrend({ ...params, group })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params.from, params.to]);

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

function PaymentSplitWidget({ summary, loading }) {
  const data = useMemo(() => {
    if (!summary) return [];
    const entries = [
      { name: "Cash",   value: summary.cash_total   },
      { name: "Online", value: summary.online_total  },
      { name: "Card",   value: summary.card_total    },
    ].filter((d) => d.value > 0);
    return entries;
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

function TopSuppliersWidget({ params }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    dashboardApi.topSuppliers({ ...params, limit: 5 })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params.from, params.to]);

  const chartData = useMemo(() => {
    if (!data) return [];
    // Shorten names for axis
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

function TopCategoriesWidget({ params }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    dashboardApi.topItems({ ...params, limit: 10 })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params.from, params.to]);

  const chartData = useMemo(() => {
    if (!data?.category_totals) return [];
    return data.category_totals.map((r) => ({
      name: r.category ? (r.category.charAt(0).toUpperCase() + r.category.slice(1)) : "Other",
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

function ExpenseBreakdownWidget({ params }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    dashboardApi.expenseBreakdown(params)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params.from, params.to]);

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

function SupplierDuesWidget() {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    dashboardApi.supplierDues()
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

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

// ─── Main Dashboard Page ──────────────────────────────────────────────────────

export default function Dashboard() {
  const [period, setPeriod]         = useState("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo]     = useState(todayStr());
  const [summary, setSummary]       = useState(null);
  const [sumLoading, setSumLoading] = useState(true);

  // Resolve effective from/to from selected period
  const { from, to } = useMemo(() => {
    if (period === "custom") return { from: customFrom, to: customTo };
    return periodRange(period);
  }, [period, customFrom, customTo]);

  // Params object passed to all child widgets
  const params = useMemo(() => ({ from, to }), [from, to]);

  // Summary fetch (drives KPI cards + payment split)
  const fetchSummary = useCallback(() => {
    if (period === "custom" && (!customFrom || !customTo)) return;
    setSumLoading(true);
    dashboardApi.summary({ from, to })
      .then(setSummary)
      .catch(() => setSummary(null))
      .finally(() => setSumLoading(false));
  }, [from, to]);

  useEffect(() => { fetchSummary(); }, [fetchSummary]);

  const profitColor = summary
    ? summary.net_profit >= 0 ? "text-emerald-600" : "text-red-600"
    : "text-slate-900";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="mt-0.5 text-sm text-slate-500">Business at a glance</p>
      </div>

      {/* Period selector */}
      <PeriodSelector
        period={period} setPeriod={setPeriod}
        customFrom={customFrom} setCustomFrom={setCustomFrom}
        customTo={customTo} setCustomTo={setCustomTo}
      />

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard label="Total Sales"     value={summary?.total_sales}     loading={sumLoading} />
        <KpiCard label="Total Purchases" value={summary?.total_purchases} loading={sumLoading} />
        <KpiCard label="Total Expenses"  value={summary?.total_expenses}  loading={sumLoading} />
        <KpiCard
          label="Net Profit"
          value={summary?.net_profit}
          loading={sumLoading}
          colorClass={profitColor}
        />
        <KpiCard label="Customer Dues"   value={summary?.customer_dues}   loading={sumLoading} colorClass="text-amber-600" />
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
        <SupplierDuesWidget />
      </div>
    </div>
  );
}
