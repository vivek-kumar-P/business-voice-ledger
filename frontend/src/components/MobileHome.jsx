import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUp, Camera, Mic, Package, Plus, Wallet } from "lucide-react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import {
  dashboardApi,
  expensesApi,
  forecastApi,
  purchasesApi,
  salesApi,
} from "../api/client";
import { formatLocalDate, formatMoney } from "../utils/format";

const MOBILE_PERIODS = [
  { id: "7days", label: "7 days" },
  { id: "30days", label: "30 days" },
  { id: "month", label: "This month" },
  { id: "3months", label: "3 months" },
  { id: "year", label: "Year" },
];

const PERIOD_TITLES = {
  "7days": "Last 7 days",
  "30days": "Last 30 days",
  month: "This month",
  "3months": "Last 3 months",
  year: "This year",
  custom: "Custom range",
};

const REQUEST_TIMEOUT_MS = 30000;
const MIN_PROFIT_FOR_PERCENT = 1000;

const EXPENSE_LABELS = {
  rent: "Rent",
  salary: "Salary",
  electricity: "Electricity",
  transport: "Transport",
  packing: "Packing",
  tea_snacks: "Tea & Snacks",
  repairs: "Repairs",
  other: "Other",
};

function Money({ value, className = "" }) {
  return (
    <span className={`font-semibold tabular-nums ${className}`}>{formatMoney(value)}</span>
  );
}

function AmountSkeleton({ large = false }) {
  return (
    <span
      role="status"
      aria-label="Loading amount"
      className={`block animate-pulse rounded bg-slate-200 ${large ? "h-7 w-32" : "h-4 w-24"}`}
    />
  );
}

function RetryPrompt({ error, onRetry, label, align = "right" }) {
  return (
    <div role="alert" className={align === "right" ? "text-right" : "text-left"}>
      <button
        type="button"
        onClick={onRetry}
        aria-label={`Retry loading ${label}`}
        className="min-h-11 text-sm font-semibold text-red-700"
      >
        Couldn't load · Retry
      </button>
      <span className="block text-xs text-red-700">{error}</span>
    </div>
  );
}

function formatMonth(month) {
  if (!month) return "Next month";
  const [year, value] = month.split("-").map(Number);
  return new Date(year, value - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

function formatEntryDate(date) {
  if (!date) return "";
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function dateDaysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return formatLocalDate(date);
}

function summarizeEntries([purchases, sales, expenses]) {
  return [
    ...purchases.map((row) => ({
      id: `purchase-${row.id}`,
      type: "Purchase",
      description: row.supplier_name || "Purchase",
      amount: row.bill_total,
      date: row.purchase_date,
    })),
    ...sales.map((row) => ({
      id: `sale-${row.id}`,
      type: "Sale",
      description: `${row.period_type === "weekly" ? "Weekly" : "Daily"} sales`,
      amount: row.total_sales,
      date: row.entry_date,
    })),
    ...expenses.map((row) => ({
      id: `expense-${row.id}`,
      type: "Expense",
      description: EXPENSE_LABELS[row.category] || row.category,
      amount: row.amount,
      date: row.expense_date,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
}

function SalesTrend({ params }) {
  const [points, setPoints] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const days = params.from && params.to
      ? Math.round((new Date(params.to) - new Date(params.from)) / 86400000)
      : 0;
    const group = days <= 31 ? "day" : days <= 90 ? "week" : "month";
    dashboardApi.salesTrend({ from: params.from, to: params.to, group })
      .then((rows) => setPoints((rows || []).map((row) => ({
        label: row.month || row.week_start || row.date,
        total_sales: row.total_sales,
      }))))
      .catch((err) => setError(err.message || "Could not load sales trend."));
  }, [params.from, params.to]);

  const labelInterval = Math.max(0, Math.ceil(points.length / 4) - 1);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-2 text-base font-semibold text-slate-900">Sales trend</h2>
      {error ? (
        <p role="alert" className="text-sm text-red-700">{error}</p>
      ) : points.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">No sales recorded for this period.</p>
      ) : (
        <ResponsiveContainer width="100%" height={160}>
          <AreaChart data={points} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <XAxis
              dataKey="label"
              interval={labelInterval}
              tick={{ fontSize: 12, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => [formatMoney(value), "Sales"]}
              contentStyle={{ borderRadius: 12, fontSize: 14 }}
            />
            <Area
              type="monotone"
              dataKey="total_sales"
              stroke="#4f46e5"
              strokeWidth={2}
              fill="#c7d2fe"
              fillOpacity={0.55}
              activeDot={{ r: 5 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </section>
  );
}

export default function MobileHome({
  params,
  summary,
  previousSummary,
  changes,
  loading,
  summaryError,
  retrySummary,
  period,
  setPeriod,
  customFrom,
  setCustomFrom,
  customTo,
  setCustomTo,
  suppliers,
  supplierId,
  setSupplierId,
  category,
  setCategory,
  openSpeak,
  openScan,
  openCreate,
}) {
  const navigate = useNavigate();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [entries, setEntries] = useState([]);
  const [entriesError, setEntriesError] = useState("");
  const [supplierDues, setSupplierDues] = useState(null);
  const [duesLoading, setDuesLoading] = useState(true);
  const [duesError, setDuesError] = useState("");
  const [duesRetry, setDuesRetry] = useState(0);
  const [forecast, setForecast] = useState(null);
  const [forecastError, setForecastError] = useState("");
  const [glance, setGlance] = useState("");
  const [glanceError, setGlanceError] = useState("");
  const [glanceLoading, setGlanceLoading] = useState(true);
  const [glanceRetry, setGlanceRetry] = useState(0);
  const [glanceExpanded, setGlanceExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([purchasesApi.list(), salesApi.list(), expensesApi.list()])
      .then((rows) => {
        if (active) setEntries(summarizeEntries(rows));
      })
      .catch((err) => {
        if (active) setEntriesError(err.message || "Could not load recent entries.");
      });
    const reload = () => {
      Promise.all([purchasesApi.list(), salesApi.list(), expensesApi.list()])
        .then((rows) => {
          if (active) setEntries(summarizeEntries(rows));
        })
        .catch((err) => {
          if (active) setEntriesError(err.message || "Could not load recent entries.");
        });
    };
    window.addEventListener("ledger:entry-saved", reload);
    return () => {
      active = false;
      window.removeEventListener("ledger:entry-saved", reload);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    setDuesLoading(true);
    setDuesError("");
    dashboardApi.supplierDues({}, { signal: controller.signal })
      .then((rows) => {
        if (active) {
          setSupplierDues((rows || []).reduce(
            (total, row) => total + Math.max(0, Number(row.amount_due || 0)), 0
          ));
        }
      })
      .catch((err) => {
        if (active) setDuesError(err.message || "Could not load supplier dues.");
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (active) setDuesLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [duesRetry]);

  useEffect(() => {
    forecastApi.nextMonth()
      .then(setForecast)
      .catch((err) => setForecastError(err.message || "Could not load forecast."));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    setGlanceLoading(true);
    setGlanceError("");
    dashboardApi.insights(params, { signal: controller.signal })
      .then((data) => {
        if (active) setGlance(data?.summary_text || data?.sentences?.join(" ") || "");
      })
      .catch((err) => {
        if (active) setGlanceError(err.message || "Could not load summary.");
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (active) setGlanceLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [params.from, params.to, params.supplier_id, params.category, glanceRetry]);

  const profitChange = changes.net_profit;
  const currentProfit = Number(summary?.net_profit || 0);
  const previousProfit = previousSummary?.net_profit;
  const showProfitPercent = profitChange != null
    && previousProfit != null
    && Math.abs(Number(previousProfit)) >= MIN_PROFIT_FOR_PERCENT
    && Math.sign(Number(previousProfit)) === Math.sign(currentProfit);
  const profitPositive = Number(summary?.net_profit || 0) >= 0;
  const activeFilters = Boolean(supplierId || category);
  const selectedPeriod = PERIOD_TITLES[period] || "Custom range";
  const filterDateValue = useMemo(() => ({
    from: customFrom || dateDaysAgo(29),
    to: customTo || formatLocalDate(new Date()),
  }), [customFrom, customTo]);

  function applyCustomDates() {
    setCustomFrom(filterDateValue.from);
    setCustomTo(filterDateValue.to);
    setPeriod("custom");
    setFiltersOpen(false);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="mobile-period-chips flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
          {MOBILE_PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPeriod(item.id)}
              className={`min-h-11 shrink-0 rounded-full px-3 text-sm font-medium ${
                period === item.id ? "bg-indigo-600 text-white" : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          aria-label="Open dashboard filters"
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
            activeFilters ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <path d="M4 6h16M7 12h10m-7 6h4" />
          </svg>
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-slate-500">Net profit · {selectedPeriod}</p>
            {loading ? (
              <AmountSkeleton large />
            ) : summaryError ? (
              <RetryPrompt error={summaryError} onRetry={retrySummary} label="profit summary" align="left" />
            ) : (
              <Money
                value={summary?.net_profit}
                className={`mt-1 text-2xl ${profitPositive ? "text-emerald-700" : "text-red-600"}`}
              />
            )}
          </div>
          {!loading && !summaryError && (
            <p className={`pt-1 text-sm font-semibold ${
              !showProfitPercent ? "text-slate-500" : profitChange >= 0 ? "text-emerald-700" : "text-red-600"
            }`}>
              {showProfitPercent
                ? `${profitChange >= 0 ? "↑" : "↓"} ${Math.abs(profitChange).toFixed(1)}%`
                : `vs ${formatMoney(previousProfit ?? 0)} last period`}
            </p>
          )}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
          {[
            ["Sales", summary?.total_sales],
            ["Purchases", summary?.total_purchases],
            ["Expenses", summary?.total_expenses],
          ].map(([label, amount]) => (
            <div key={label} className="min-w-0">
              <p className="text-xs text-slate-500">{label}</p>
              {loading ? <AmountSkeleton />
                : summaryError ? <span className="text-sm text-slate-500">—</span>
                  : <Money value={amount} className="mt-1 text-sm text-slate-900" />}
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Quick actions" className="grid grid-cols-3 gap-2">
        {[
          { label: "Speak", icon: Mic, action: openSpeak, style: "bg-indigo-600 text-white" },
          { label: "Scan", icon: Camera, action: openScan, style: "border border-slate-200 bg-white text-slate-800" },
          { label: "Add", icon: Plus, action: openCreate, style: "border border-slate-200 bg-white text-slate-800" },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.action}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold ${item.style}`}
          >
            <item.icon aria-hidden="true" size={18} strokeWidth={2} />
            {item.label}
          </button>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold text-slate-900">Money owed</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-slate-600">You owe suppliers</span>
            {duesError ? (
              <span className="min-w-0 max-w-[55%]">
                <RetryPrompt
                  error={duesError}
                  onRetry={() => setDuesRetry((count) => count + 1)}
                  label="supplier dues"
                />
              </span>
            ) : duesLoading ? <AmountSkeleton /> : (
              <Money value={supplierDues} className="text-right text-sm text-slate-900" />
            )}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="text-sm text-slate-600">Customers owe you</span>
            {summaryError ? (
              <span className="min-w-0 max-w-[55%]">
                <RetryPrompt error={summaryError} onRetry={retrySummary} label="customer dues" />
              </span>
            ) : loading ? <AmountSkeleton /> : (
              <Money value={summary?.customer_dues} className="text-right text-sm text-slate-900" />
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
        <h2 className="text-base font-semibold text-indigo-950">At a glance</h2>
        {glanceError ? (
          <RetryPrompt
            error={glanceError}
            onRetry={() => setGlanceRetry((count) => count + 1)}
            label="business summary"
            align="left"
          />
        ) : glanceLoading ? (
          <div role="status" aria-label="Loading business summary" className="mt-3 space-y-2">
            <span className="block h-4 w-full animate-pulse rounded bg-indigo-100" />
            <span className="block h-4 w-3/4 animate-pulse rounded bg-indigo-100" />
          </div>
        ) : (
          <>
            <p className={`mt-1.5 text-sm leading-5 text-indigo-950 ${glanceExpanded ? "" : "line-clamp-2"}`}>
              {glance || "Your business summary will appear here."}
            </p>
            {glance.length > 100 && (
              <button
                type="button"
                onClick={() => setGlanceExpanded((expanded) => !expanded)}
                className="mt-2 min-h-11 text-sm font-semibold text-indigo-700"
              >
                {glanceExpanded ? "Less" : "more"}
              </button>
            )}
          </>
        )}
      </section>

      <SalesTrend params={params} />

      <button
        type="button"
        onClick={() => navigate("/forecast")}
        className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left"
      >
        {forecastError ? (
          <span role="alert" className="text-sm text-red-700">{forecastError}</span>
        ) : forecast ? (
          <>
            <span className="block text-base font-semibold text-slate-900">
              {formatMonth(forecast.month)} · {formatMoney(forecast.predicted_total)} expected
            </span>
            <span className="mt-1 block text-xs text-slate-500">
              Expected range: {formatMoney(forecast.lower)} – {formatMoney(forecast.upper)}
            </span>
          </>
        ) : (
          <span className="text-sm text-slate-500">Loading forecast…</span>
        )}
      </button>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-base font-semibold text-slate-900">Recent entries</h2>
          <Link to="/entries" className="flex min-h-11 items-center text-sm font-semibold text-indigo-700">
            See all
          </Link>
        </div>
        {entriesError ? (
          <p role="alert" className="p-4 text-sm text-red-700">{entriesError}</p>
        ) : entries.length ? (
          <ul className="divide-y divide-slate-100">
            {entries.map((entry) => (
              <li key={entry.id} className="flex min-h-16 items-center gap-3 px-4 py-2">
                <span
                  role="img"
                  aria-label={`${entry.type} entry`}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                    entry.type === "Sale" ? "bg-emerald-50 text-emerald-700"
                      : entry.type === "Purchase" ? "bg-blue-50 text-blue-700"
                        : "bg-orange-50 text-orange-700"
                  }`}
                >
                  {entry.type === "Sale" ? <ArrowUp aria-hidden="true" size={18} />
                    : entry.type === "Purchase" ? <Package aria-hidden="true" size={18} />
                      : <Wallet aria-hidden="true" size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{entry.description}</p>
                  <p className="text-xs text-slate-500">{entry.type} · {formatEntryDate(entry.date)}</p>
                </div>
                <Money value={entry.amount} className="text-right text-sm text-slate-900" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-sm text-slate-500">No entries recorded yet.</p>
        )}
      </section>

      {filtersOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/40"
          onClick={() => setFiltersOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Dashboard filters"
            className="w-full space-y-4 rounded-t-2xl bg-white p-4"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)" }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Filters</h2>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Close filters"
                className="flex h-11 w-11 items-center justify-center rounded-full text-xl text-slate-500"
              >×</button>
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Supplier
              <select
                value={supplierId}
                onChange={(event) => setSupplierId(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">All suppliers</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={String(supplier.id)}>{supplier.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Category
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">All categories</option>
                {["shirt", "saree", "kurta", "fabric", "jeans", "other"].map((item) => (
                  <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>
                ))}
              </select>
            </label>
            <fieldset className="grid grid-cols-2 gap-3">
              <legend className="mb-1 text-sm font-medium text-slate-700">Custom date range</legend>
              <label className="text-xs text-slate-600">
                From
                <input
                  type="date"
                  value={filterDateValue.from}
                  max={filterDateValue.to}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-2 text-sm"
                />
              </label>
              <label className="text-xs text-slate-600">
                To
                <input
                  type="date"
                  value={filterDateValue.to}
                  min={filterDateValue.from}
                  max={formatLocalDate(new Date())}
                  onChange={(event) => setCustomTo(event.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-2 text-sm"
                />
              </label>
            </fieldset>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setSupplierId("");
                  setCategory("");
                  setPeriod("30days");
                  setCustomFrom("");
                  setCustomTo(formatLocalDate(new Date()));
                }}
                className="min-h-12 flex-1 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={applyCustomDates}
                className="min-h-12 flex-1 rounded-lg bg-indigo-600 text-sm font-semibold text-white"
              >
                Apply
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
