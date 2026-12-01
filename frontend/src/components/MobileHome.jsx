import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowUp, Camera, Mic, Package, Plus, Wallet } from "lucide-react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  dashboardApi,
  forecastApi,
} from "../api/client";
import { fetchLedgerEntries } from "../data/entries";
import usePullToRefresh from "../hooks/usePullToRefresh";
import { queryKeys } from "../queryKeys";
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

const PREVIOUS_PERIOD_LABELS = {
  "7days": "7 days",
  "30days": "30 days",
  month: "month",
  "3months": "3 months",
  year: "year",
  custom: "period",
};

const MIN_PROFIT_FOR_PERCENT = 1000;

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

function formatTrendDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month) return value;
  return new Date(year, month - 1, day || 1).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function dateDaysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return formatLocalDate(date);
}

function SalesTrend({ params }) {
  const days = params.from && params.to
    ? Math.round((new Date(params.to) - new Date(params.from)) / 86400000)
    : 0;
  const group = days <= 31 ? "day" : days <= 90 ? "week" : "month";
  const trendQuery = useQuery({
    queryKey: queryKeys.dashboard.salesTrend({ from: params.from, to: params.to, group }),
    queryFn: () => dashboardApi.salesTrend({ from: params.from, to: params.to, group }),
    enabled: Boolean(params.from && params.to),
  });
  const points = (trendQuery.data || []).map((row) => ({
    label: row.date || row.week_start || row.month,
    total_sales: row.total_sales,
  }));
  const error = trendQuery.isError && !trendQuery.data ? trendQuery.error.message : "";

  const labelInterval = Math.max(0, Math.ceil(points.length / 4) - 1);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-2 text-base font-semibold text-slate-900">Sales trend</h2>
      {trendQuery.isPending ? (
        <div role="status" aria-label="Loading sales trend" className="h-40 animate-pulse rounded-lg bg-slate-100" />
      ) : error ? (
        <div role="alert" className="text-sm text-red-700">
          <button type="button" onClick={() => trendQuery.refetch()} className="min-h-11 font-medium">
            Couldn’t load · Retry
          </button>
          <p>{error}</p>
        </div>
      ) : points.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">No sales recorded for this period.</p>
      ) : (
        <ResponsiveContainer width="100%" height={160}>
          <AreaChart data={points} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <XAxis
              dataKey="label"
              interval={labelInterval}
              minTickGap={18}
              tickFormatter={formatTrendDate}
              tick={{ fontSize: 12, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, (max) => max * 1.15]}
              hide
              allowDataOverflow={false}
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
  suppliersError,
  retrySuppliers,
  supplierId,
  setSupplierId,
  category,
  setCategory,
  openSpeak,
  openScan,
  openCreate,
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [glanceExpanded, setGlanceExpanded] = useState(false);
  const entriesQuery = useQuery({ queryKey: queryKeys.entries, queryFn: fetchLedgerEntries });
  const entries = (entriesQuery.data || []).slice(0, 5).map((entry) => ({
    ...entry,
    type: entry.type === "sale" ? "Sale" : entry.type === "purchase" ? "Purchase" : "Expense",
  }));
  const duesQuery = useQuery({
    queryKey: queryKeys.dashboard.supplierDues({}),
    queryFn: ({ signal }) => dashboardApi.supplierDues({}, { signal }),
  });
  const supplierDues = (duesQuery.data || []).reduce(
    (total, row) => total + Math.max(0, Number(row.amount_due || 0)), 0
  );
  const duesError = duesQuery.isError && !duesQuery.data ? duesQuery.error.message : "";
  const duesLoading = duesQuery.isPending;
  const forecastQuery = useQuery({
    queryKey: queryKeys.forecast,
    queryFn: forecastApi.nextMonth,
  });
  const forecast = forecastQuery.data;
  const forecastError = forecastQuery.isError && !forecastQuery.data ? forecastQuery.error.message : "";
  const glanceQuery = useQuery({
    queryKey: queryKeys.dashboard.insights(params),
    queryFn: ({ signal }) => dashboardApi.insights(params, { signal }),
    enabled: Boolean(params.from && params.to),
  });
  const glance = glanceQuery.data?.summary_text || glanceQuery.data?.sentences?.join(" ") || "";
  const glanceError = glanceQuery.isError && !glanceQuery.data ? glanceQuery.error.message : "";
  const glanceLoading = glanceQuery.isPending;
  const entriesError = entriesQuery.isError && !entriesQuery.data ? entriesQuery.error.message : "";
  const pullToRefresh = usePullToRefresh([
    queryKeys.dashboard.all,
    queryKeys.entries,
    queryKeys.forecast,
  ]);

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
    <div className="space-y-3" {...pullToRefresh.handlers}>
      {(pullToRefresh.pullDistance > 0 || pullToRefresh.refreshing) && (
        <p role="status" className="text-center text-xs font-medium text-indigo-700">
          {pullToRefresh.refreshing || pullToRefresh.pullDistance >= 72 ? "Refreshing…" : "Pull to refresh"}
        </p>
      )}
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
            <p className="font-sans text-[13px] font-medium text-slate-600" style={{ fontFamily: 'Roboto, "Noto Sans", sans-serif' }}>Net profit · {selectedPeriod}</p>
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
            <p className={`flex flex-wrap items-center gap-x-1 pt-1 text-sm font-semibold ${
              !showProfitPercent ? "text-slate-500" : profitChange >= 0 ? "text-emerald-700" : "text-red-600"
            }`}>
              {showProfitPercent
                ? <><span>{profitChange >= 0 ? "↑" : "↓"} {Math.abs(profitChange).toFixed(1)}%</span><span className="font-normal text-slate-500">vs prev {PREVIOUS_PERIOD_LABELS[period] || "period"}</span></>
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
              <p className="font-sans text-[13px] text-slate-500">{label}</p>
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
                  onRetry={() => duesQuery.refetch()}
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
            onRetry={() => glanceQuery.refetch()}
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

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <Link to="/forecast" className="flex min-h-11 items-center justify-between gap-2">
          <span className="min-w-0">
            {forecastError ? (
              <span role="alert" className="text-sm text-red-700">Couldn’t load forecast: {forecastError}</span>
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
              <span role="status" aria-label="Loading forecast" className="block h-5 w-48 animate-pulse rounded bg-slate-200" />
            )}
          </span>
          <span aria-hidden="true" className="text-xl text-slate-400">›</span>
        </Link>
        {forecastError && (
          <button type="button" onClick={() => forecastQuery.refetch()} className="mt-1 min-h-11 text-sm font-semibold text-indigo-700">
            Retry
          </button>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-base font-semibold text-slate-900">Recent entries</h2>
          <Link to="/entries" className="flex min-h-11 items-center text-sm font-semibold text-indigo-700">
            See all
          </Link>
        </div>
        {entriesError ? (
          <p role="alert" className="p-4 text-sm text-red-700">
            Couldn’t load entries · <button type="button" onClick={() => entriesQuery.refetch()} className="font-semibold underline">Retry</button>
            <span className="block text-xs">{entriesError}</span>
          </p>
        ) : entriesQuery.isPending ? (
          <div role="status" aria-label="Loading recent entries" className="space-y-3 p-4">
            {[1, 2, 3].map((row) => <div key={row} className="h-12 animate-pulse rounded-lg bg-slate-100" />)}
          </div>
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
              {suppliersError && (
                <span role="alert" className="my-1 block text-xs text-red-700">
                  Couldn’t load suppliers · <button type="button" onClick={retrySuppliers} className="font-semibold underline">Retry</button>
                </span>
              )}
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
