import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal, X } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { dashboardApi, suppliersApi } from "../api/client";
import { queryKeys } from "../queryKeys";
import { formatLocalDate, formatMoney } from "../utils/format";

const PERIODS = [
  { id: "7days", label: "7 days" },
  { id: "30days", label: "30 days" },
  { id: "month", label: "This month" },
  { id: "3months", label: "3 months" },
  { id: "year", label: "Year" },
];

const CATEGORIES = ["shirt", "saree", "kurti", "kurta", "fabric", "jeans", "other"];
const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];

function getPeriodRange(period) {
  const today = new Date();
  const to = formatLocalDate(today);
  if (period === "7days") {
    const d = new Date(today);
    d.setDate(d.getDate() - 6);
    return { from: formatLocalDate(d), to };
  }
  if (period === "30days") {
    const d = new Date(today);
    d.setDate(d.getDate() - 29);
    return { from: formatLocalDate(d), to };
  }
  if (period === "month") {
    return { from: formatLocalDate(new Date(today.getFullYear(), today.getMonth(), 1)), to };
  }
  if (period === "3months") {
    const d = new Date(today);
    d.setMonth(d.getMonth() - 3);
    return { from: formatLocalDate(d), to };
  }
  const d = new Date(today);
  d.setFullYear(d.getFullYear() - 1);
  return { from: formatLocalDate(d), to };
}

function shortAxisMoney(value) {
  if (value >= 1_00_000) return `₹${(value / 1_00_000).toFixed(1)}L`;
  if (value >= 1_000) return `₹${(value / 1_000).toFixed(0)}K`;
  return `₹${value}`;
}

function shortDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function InsightCard({ title, takeaway, action, loading, empty, error, onRetry, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {takeaway && <p className="mt-0.5 text-xs text-slate-500">{takeaway}</p>}
        </div>
        {action}
      </div>
      <div className="mt-3">
        {loading ? (
          <div className="h-[180px] animate-pulse rounded-lg bg-slate-100" role="status" aria-label={`Loading ${title}`} />
        ) : error ? (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            Couldn’t load data.{" "}
            {onRetry && (
              <button type="button" onClick={onRetry} className="font-semibold underline">
                Retry
              </button>
            )}
          </div>
        ) : empty ? (
          <div className="flex h-[120px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
            No data for this period.
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

export default function MobileInsights() {
  const [period, setPeriod] = useState("30days");
  const [supplierId, setSupplierId] = useState("");
  const [category, setCategory] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftSupplierId, setDraftSupplierId] = useState("");
  const [draftCategory, setDraftCategory] = useState("");

  useEffect(() => {
    if (!filtersOpen) return undefined;
    const handleBack = () => setFiltersOpen(false);
    window.addEventListener("ledger:back-button", handleBack);
    return () => window.removeEventListener("ledger:back-button", handleBack);
  }, [filtersOpen]);

  const params = useMemo(() => {
    const range = getPeriodRange(period);
    return {
      ...range,
      ...(supplierId ? { supplier_id: Number(supplierId) } : {}),
      ...(category ? { category } : {}),
    };
  }, [period, supplierId, category]);

  const suppliersQuery = useQuery({
    queryKey: queryKeys.suppliers,
    queryFn: suppliersApi.list,
  });
  const suppliers = suppliersQuery.data || [];

  // 1. Payment split
  const summaryQuery = useQuery({
    queryKey: queryKeys.dashboard.summary(params),
    queryFn: () => dashboardApi.summary(params),
  });
  const paymentData = useMemo(() => {
    const s = summaryQuery.data;
    if (!s) return [];
    return [
      { name: "Cash", value: Number(s.cash_total || 0) },
      { name: "Online", value: Number(s.online_total || 0) },
      { name: "Card", value: Number(s.card_total || 0) },
    ].filter((d) => d.value > 0);
  }, [summaryQuery.data]);

  const paymentTakeaway = useMemo(() => {
    if (!paymentData.length) return "";
    const total = paymentData.reduce((sum, d) => sum + d.value, 0);
    const top = [...paymentData].sort((a, b) => b.value - a.value)[0];
    const pct = total > 0 ? Math.round((top.value / total) * 100) : 0;
    return `${top.name} leads at ${pct}% (${formatMoney(top.value)})`;
  }, [paymentData]);

  // 2. Top suppliers
  const topSupplierParams = useMemo(() => ({ ...params, limit: 5 }), [params]);
  const topSuppliersQuery = useQuery({
    queryKey: queryKeys.dashboard.topSuppliers(topSupplierParams),
    queryFn: () => dashboardApi.topSuppliers(topSupplierParams),
  });
  const supplierChartData = useMemo(
    () =>
      (topSuppliersQuery.data || []).map((r) => ({
        name: r.supplier_name.length > 14 ? `${r.supplier_name.slice(0, 12)}…` : r.supplier_name,
        fullName: r.supplier_name,
        amount: Number(r.total_amount || 0),
      })),
    [topSuppliersQuery.data]
  );
  const supplierTakeaway = supplierChartData.length
    ? `Top: ${supplierChartData[0].fullName} (${formatMoney(supplierChartData[0].amount)})`
    : "";

  // 3. What you buy most (categories)
  const topItemParams = useMemo(() => ({ ...params, limit: 10 }), [params]);
  const topItemsQuery = useQuery({
    queryKey: queryKeys.dashboard.topItems(topItemParams),
    queryFn: () => dashboardApi.topItems(topItemParams),
  });
  const categoryChartData = useMemo(
    () =>
      (topItemsQuery.data?.category_totals || []).slice(0, 6).map((r) => ({
        name: r.category ? r.category.charAt(0).toUpperCase() + r.category.slice(1) : "Other",
        amount: Number(r.total_amount || 0),
      })),
    [topItemsQuery.data]
  );
  const categoryTakeaway = categoryChartData.length
    ? `Most bought: ${categoryChartData[0].name} (${formatMoney(categoryChartData[0].amount)})`
    : "";

  // 4. Where the money went (expenses)
  const expenseParams = useMemo(() => ({ from: params.from, to: params.to }), [params.from, params.to]);
  const expenseQuery = useQuery({
    queryKey: queryKeys.dashboard.expenseBreakdown(expenseParams),
    queryFn: () => dashboardApi.expenseBreakdown(expenseParams),
  });
  const expenseChartData = useMemo(
    () =>
      (expenseQuery.data || [])
        .map((r) => ({
          name: r.category.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          amount: Number(r.total_amount || 0),
        }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 6),
    [expenseQuery.data]
  );
  const expenseTakeaway = expenseChartData.length
    ? `Biggest cost: ${expenseChartData[0].name} (${formatMoney(expenseChartData[0].amount)})`
    : "";

  // 5. Item price history
  const itemNamesQuery = useQuery({
    queryKey: queryKeys.dashboard.itemNames,
    queryFn: dashboardApi.itemNames,
  });
  const itemNames = itemNamesQuery.data || [];
  const [itemSearch, setItemSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState("");

  useEffect(() => {
    if (itemNames.length && !selectedItem) setSelectedItem(itemNames[0]);
  }, [itemNames, selectedItem]);

  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return itemNames;
    return itemNames.filter((name) => name.toLowerCase().includes(q));
  }, [itemNames, itemSearch]);

  useEffect(() => {
    if (filteredItems.length > 0 && !filteredItems.includes(selectedItem)) {
      setSelectedItem(filteredItems[0]);
    }
  }, [filteredItems, selectedItem]);

  const priceHistoryQuery = useQuery({
    queryKey: queryKeys.dashboard.itemPriceHistory(selectedItem),
    queryFn: () => dashboardApi.itemPriceHistory(selectedItem),
    enabled: Boolean(selectedItem),
  });

  const { priceChartData, priceSuppliers } = useMemo(() => {
    const supSet = new Set();
    const byDate = {};
    for (const row of priceHistoryQuery.data || []) {
      supSet.add(row.supplier_name);
      if (!byDate[row.date]) byDate[row.date] = { date: row.date };
      byDate[row.date][row.supplier_name] = row.price_per_unit;
    }
    return {
      priceChartData: Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)),
      priceSuppliers: Array.from(supSet),
    };
  }, [priceHistoryQuery.data]);

  const hasFilters = Boolean(supplierId || category);

  function openFilters() {
    setDraftSupplierId(supplierId);
    setDraftCategory(category);
    setFiltersOpen(true);
  }

  return (
    <section className="space-y-3 md:hidden">
      {/* Period chips + filter icon */}
      <div className="flex items-center gap-2">
        <div className="mobile-period-chips flex min-w-0 flex-1 gap-2 overflow-x-auto">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`min-h-11 shrink-0 rounded-full border px-3.5 text-sm font-medium ${
                period === p.id
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={openFilters}
          aria-label="Filter insights"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
        >
          <SlidersHorizontal aria-hidden="true" size={20} />
          {hasFilters && (
            <span aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-indigo-600" />
          )}
        </button>
      </div>

      {/* 1. Where the money came from */}
      <InsightCard
        title="Where the money came from"
        takeaway={paymentTakeaway}
        loading={summaryQuery.isPending && !summaryQuery.data}
        error={summaryQuery.isError && !summaryQuery.data ? summaryQuery.error.message : null}
        onRetry={() => summaryQuery.refetch()}
        empty={paymentData.length === 0}
      >
        <ResponsiveContainer width="100%" height={180}>
          <PieChart>
            <Pie
              data={paymentData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={45}
              outerRadius={72}
              paddingAngle={3}
            >
              {paymentData.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => formatMoney(v)} />
          </PieChart>
        </ResponsiveContainer>
        <ul className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
          {paymentData.map((item, i) => (
            <li key={item.name} className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-slate-700">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: COLORS[i % COLORS.length] }}
                />
                {item.name}
              </span>
              <span className="font-semibold tabular-nums text-slate-900">{formatMoney(item.value)}</span>
            </li>
          ))}
        </ul>
      </InsightCard>

      {/* 2. Top suppliers */}
      <InsightCard
        title="Top suppliers"
        takeaway={supplierTakeaway}
        action={
          <Link to="/suppliers" className="flex min-h-11 items-center text-xs font-semibold text-indigo-700">
            See all
          </Link>
        }
        loading={topSuppliersQuery.isPending && !topSuppliersQuery.data}
        error={topSuppliersQuery.isError && !topSuppliersQuery.data ? topSuppliersQuery.error.message : null}
        onRetry={() => topSuppliersQuery.refetch()}
        empty={supplierChartData.length === 0}
      >
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={supplierChartData} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
            <XAxis type="number" tickFormatter={shortAxisMoney} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" width={95} tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => formatMoney(v)} />
            <Bar dataKey="amount" radius={[0, 4, 4, 0]}>
              {supplierChartData.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </InsightCard>

      {/* 3. What you buy most */}
      <InsightCard
        title="What you buy most"
        takeaway={categoryTakeaway}
        loading={topItemsQuery.isPending && !topItemsQuery.data}
        error={topItemsQuery.isError && !topItemsQuery.data ? topItemsQuery.error.message : null}
        onRetry={() => topItemsQuery.refetch()}
        empty={categoryChartData.length === 0}
      >
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={categoryChartData} margin={{ top: 4, right: 8, left: 0, bottom: 8 }}>
            <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={shortAxisMoney} tick={{ fontSize: 12, fill: "#64748b" }} width={48} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => formatMoney(v)} />
            <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
              {categoryChartData.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </InsightCard>

      {/* 4. Where the money went */}
      <InsightCard
        title="Where the money went"
        takeaway={expenseTakeaway}
        loading={expenseQuery.isPending && !expenseQuery.data}
        error={expenseQuery.isError && !expenseQuery.data ? expenseQuery.error.message : null}
        onRetry={() => expenseQuery.refetch()}
        empty={expenseChartData.length === 0}
      >
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={expenseChartData} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
            <XAxis type="number" tickFormatter={shortAxisMoney} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" width={95} tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => formatMoney(v)} />
            <Bar dataKey="amount" radius={[0, 4, 4, 0]}>
              {expenseChartData.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </InsightCard>

      {/* 5. Item price history */}
      <InsightCard
        title="Item price history"
        takeaway={selectedItem ? `Unit price trend for ${selectedItem}` : "Track supplier prices over time"}
        loading={itemNamesQuery.isPending || (Boolean(selectedItem) && priceHistoryQuery.isPending && !priceHistoryQuery.data)}
        empty={!itemNames.length || priceChartData.length === 0}
      >
        <div className="mb-3 space-y-2">
          <input
            type="search"
            value={itemSearch}
            onChange={(e) => setItemSearch(e.target.value)}
            placeholder="Search item…"
            aria-label="Search item for price history"
            className="min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
          <select
            aria-label="Select item"
            value={selectedItem}
            onChange={(e) => setSelectedItem(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900"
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

        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={priceChartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={shortAxisMoney} tick={{ fontSize: 12, fill: "#64748b" }} width={48} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => formatMoney(v)} labelFormatter={shortDate} />
            {priceSuppliers.map((sup, i) => (
              <Line
                key={sup}
                type="monotone"
                dataKey={sup}
                stroke={COLORS[i % COLORS.length]}
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>

        {priceSuppliers.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600">
            {priceSuppliers.map((sup, i) => (
              <span key={sup} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: COLORS[i % COLORS.length] }}
                />
                {sup}
              </span>
            ))}
          </div>
        )}
      </InsightCard>

      {/* Filter bottom sheet */}
      {filtersOpen && (
        <div
          data-native-modal
          className="fixed inset-0 z-50 flex items-end bg-slate-950/40"
          onClick={() => setFiltersOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Insights filters"
            className="w-full space-y-4 rounded-t-2xl bg-white p-4"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Filters</h2>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Close filters"
                className="flex h-11 w-11 items-center justify-center rounded-full text-slate-500"
              >
                <X aria-hidden="true" size={20} />
              </button>
            </div>

            <label className="block text-xs font-medium text-slate-600">
              Supplier
              <select
                value={draftSupplierId}
                onChange={(e) => setDraftSupplierId(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="">All suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-600">
              Category
              <select
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="">All categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDraftSupplierId("");
                  setDraftCategory("");
                  setSupplierId("");
                  setCategory("");
                  setFiltersOpen(false);
                }}
                className="min-h-11 px-4 text-sm font-semibold text-slate-600"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  setSupplierId(draftSupplierId);
                  setCategory(draftCategory);
                  setFiltersOpen(false);
                }}
                className="min-h-11 flex-1 rounded-xl bg-indigo-600 text-sm font-semibold text-white"
              >
                Apply
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
