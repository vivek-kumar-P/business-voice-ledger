import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUp, Package, Search, SlidersHorizontal, Wallet, X } from "lucide-react";
import { expensesApi, purchasesApi, salesApi, suppliersApi } from "../api/client";
import { queryKeys } from "../queryKeys";
import { formatLocalDate, formatMoney, getTodayStr, getYesterdayStr } from "../utils/format";
import ExpenseForm from "./ExpenseForm";
import MobileLedgerFormSheet from "./MobileLedgerFormSheet";
import PurchaseForm from "./PurchaseForm";
import SalesForm from "./SalesForm";

const PAGE_SIZE = 30;

const TYPE_CHIPS = [
  { value: "all", label: "All" },
  { value: "purchase", label: "Purchases" },
  { value: "sale", label: "Sales" },
  { value: "expense", label: "Expenses" },
];

const DATE_PRESETS = [
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "3months", label: "Last 3 months" },
  { value: "custom", label: "Custom" },
];

// Remember last selected type chip while the app is open.
let lastSelectedType = "all";

function getPresetRange(preset) {
  const today = new Date();
  const to = formatLocalDate(today);
  if (preset === "week") {
    const dow = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - ((dow + 6) % 7));
    return { from: formatLocalDate(monday), to };
  }
  if (preset === "month") {
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    return { from: formatLocalDate(first), to };
  }
  if (preset === "3months") {
    const past = new Date(today);
    past.setMonth(today.getMonth() - 3);
    return { from: formatLocalDate(past), to };
  }
  return { from: "", to: "" };
}

function formatDateHeader(dateStr, todayStr, yesterdayStr) {
  if (dateStr === todayStr) return "Today";
  if (dateStr === yesterdayStr) return "Yesterday";
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  const currentYear = new Date().getFullYear();
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(year !== currentYear ? { year: "numeric" } : {}),
  });
}

function matchesSearch(row, query) {
  if (!query) return true;
  const raw = row.raw || {};
  const haystack = [
    row.description,
    row.meta,
    raw.supplier_name,
    raw.notes,
    raw.paid_to,
    raw.category,
    raw.bill_no,
    ...(raw.items || []).flatMap((item) => [item.item_name, item.category]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function EntryIcon({ type }) {
  if (type === "sale") {
    return (
      <span
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"
      >
        <ArrowUp size={18} />
      </span>
    );
  }
  if (type === "purchase") {
    return (
      <span
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700"
      >
        <Package size={18} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-700"
    >
      <Wallet size={18} />
    </span>
  );
}

export default function MobileEntries({
  allRows,
  loading,
  error,
  onRetry,
}) {
  const suppliersQuery = useQuery({
    queryKey: queryKeys.suppliers,
    queryFn: suppliersApi.list,
  });
  const suppliers = suppliersQuery.data || [];

  const [typeFilter, setTypeFilter] = useState(() => lastSelectedType);
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Filter bottom sheet draft state
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftPreset, setDraftPreset] = useState("");
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [draftSupplierId, setDraftSupplierId] = useState("");

  // Edit sheet state
  const [editRow, setEditRow] = useState(null);
  const [mobileStatus, setMobileStatus] = useState({
    ready: false,
    reason: "Complete required fields.",
    billTotal: "",
    saving: false,
  });
  const [toast, setToast] = useState(null);

  useEffect(() => {
    lastSelectedType = typeFilter;
    if (typeFilter !== "purchase" && supplierId) {
      setSupplierId("");
    }
  }, [typeFilter, supplierId]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [typeFilter, search, fromDate, toDate, supplierId]);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!filtersOpen) return undefined;
    const handleBack = () => setFiltersOpen(false);
    window.addEventListener("ledger:back-button", handleBack);
    return () => window.removeEventListener("ledger:back-button", handleBack);
  }, [filtersOpen]);

  const hasActiveFilters = Boolean(fromDate || toDate || (typeFilter === "purchase" && supplierId));
  const hasAnyFilterOrSearch = Boolean(hasActiveFilters || search.trim() || typeFilter !== "all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (typeFilter !== "all" && row.type !== typeFilter) return false;
      if (fromDate && row.date < fromDate) return false;
      if (toDate && row.date > toDate) return false;
      if (typeFilter === "purchase" && supplierId && String(row.raw?.supplier_id) !== supplierId) {
        return false;
      }
      if (!matchesSearch(row, q)) return false;
      return true;
    });
  }, [allRows, typeFilter, fromDate, toDate, supplierId, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, row) => {
        if (row.type === "purchase") acc.purchases += Number(row.amount || 0);
        if (row.type === "sale") acc.sales += Number(row.amount || 0);
        if (row.type === "expense") acc.expenses += Number(row.amount || 0);
        return acc;
      },
      { purchases: 0, sales: 0, expenses: 0 }
    );
  }, [filtered]);

  const visibleRows = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  const groupedRows = useMemo(() => {
    const todayStr = getTodayStr();
    const yesterdayStr = getYesterdayStr();
    const groups = [];
    let currentDate = null;

    for (const row of visibleRows) {
      if (row.date !== currentDate) {
        currentDate = row.date;
        groups.push({
          date: row.date,
          label: formatDateHeader(row.date, todayStr, yesterdayStr),
          rows: [],
        });
      }
      groups[groups.length - 1].rows.push(row);
    }
    return groups;
  }, [visibleRows]);

  function openFilters() {
    setDraftFrom(fromDate);
    setDraftTo(toDate);
    setDraftSupplierId(supplierId);
    setDraftPreset(fromDate || toDate ? "custom" : "");
    setFiltersOpen(true);
  }

  function selectPreset(preset) {
    setDraftPreset(preset);
    if (preset === "custom") return;
    const range = getPresetRange(preset);
    setDraftFrom(range.from);
    setDraftTo(range.to);
  }

  function applyFilters() {
    setFromDate(draftFrom);
    setToDate(draftTo);
    setSupplierId(typeFilter === "purchase" ? draftSupplierId : "");
    setFiltersOpen(false);
  }

  function clearSheetFilters() {
    setDraftPreset("");
    setDraftFrom("");
    setDraftTo("");
    setDraftSupplierId("");
    setFromDate("");
    setToDate("");
    setSupplierId("");
    setFiltersOpen(false);
  }

  function clearAllFilters() {
    setTypeFilter("all");
    setSearch("");
    setFromDate("");
    setToDate("");
    setSupplierId("");
  }

  function openEdit(row) {
    setMobileStatus({
      ready: false,
      reason: "Complete required fields.",
      billTotal: "",
      saving: false,
    });
    setEditRow(row);
  }

  function handleSaved() {
    setEditRow(null);
    setToast("Entry updated.");
  }

  async function handleDelete() {
    if (!editRow) return;
    if (editRow.type === "purchase") await purchasesApi.remove(editRow.rawId);
    else if (editRow.type === "sale") await salesApi.remove(editRow.rawId);
    else await expensesApi.remove(editRow.rawId);
    setEditRow(null);
    setToast("Entry deleted.");
  }

  return (
    <section className="space-y-3 md:hidden">
      {toast && (
        <div
          role="status"
          className="fixed left-4 right-4 z-[70] rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-sm"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}
        >
          {toast}
        </div>
      )}

      {/* Search + Filter icon */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            size={18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier, item, category, notes…"
            aria-label="Search entries"
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={openFilters}
          aria-label="Filter entries"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
        >
          <SlidersHorizontal aria-hidden="true" size={20} />
          {hasActiveFilters && (
            <span
              aria-hidden="true"
              className="absolute right-2 top-2 h-2 w-2 rounded-full bg-indigo-600"
            />
          )}
        </button>
      </div>

      {/* Type chips */}
      <div className="mobile-period-chips flex gap-2 overflow-x-auto">
        {TYPE_CHIPS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={typeFilter === value}
            onClick={() => setTypeFilter(value)}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium ${
              typeFilter === value
                ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Totals strip */}
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-white p-3 text-center">
        <div className="min-w-0">
          <p className="text-xs text-slate-500">Purchases</p>
          <p className="truncate text-sm font-semibold tabular-nums text-blue-700">
            {formatMoney(totals.purchases)}
          </p>
        </div>
        <div className="min-w-0 border-x border-slate-100 px-1">
          <p className="text-xs text-slate-500">Sales</p>
          <p className="truncate text-sm font-semibold tabular-nums text-emerald-700">
            {formatMoney(totals.sales)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-slate-500">Expenses</p>
          <p className="truncate text-sm font-semibold tabular-nums text-orange-700">
            {formatMoney(totals.expenses)}
          </p>
        </div>
      </div>

      {/* List */}
      {error && !allRows.length ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Couldn’t load entries.{" "}
          <button type="button" onClick={onRetry} className="min-h-11 font-semibold underline">
            Retry
          </button>
        </div>
      ) : loading && !allRows.length ? (
        <div className="space-y-3" role="status" aria-label="Loading entries">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-18 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <p className="text-sm text-slate-600">
            {hasAnyFilterOrSearch ? "No entries match." : "No entries recorded yet."}
          </p>
          {hasAnyFilterOrSearch && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-2 min-h-11 px-4 text-sm font-semibold text-indigo-700"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedRows.map((group) => (
            <div key={group.date} className="space-y-2">
              <h2 className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {group.label}
              </h2>
              <div className="space-y-2.5">
                {group.rows.map((row) => {
                  const source = row.raw?.source;
                  const sign = row.type === "sale" ? "+" : "-";
                  const amountColor =
                    row.type === "sale"
                      ? "text-emerald-700"
                      : row.type === "purchase"
                        ? "text-blue-700"
                        : "text-orange-700";

                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => openEdit(row)}
                      className="flex min-h-[72px] w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left"
                    >
                      <EntryIcon type={row.type} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {row.description}
                          </span>
                          {(source === "voice" || source === "scan") && (
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                              {source === "voice" ? "Voice" : "Scan"}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-500">
                          {row.meta}
                        </span>
                      </span>
                      <span className={`shrink-0 text-right text-sm font-semibold tabular-nums ${amountColor}`}>
                        {sign}
                        {formatMoney(row.amount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {filtered.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700"
            >
              Load more
            </button>
          )}
        </div>
      )}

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
            aria-label="Entry filters"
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

            <div>
              <p className="mb-2 text-xs font-medium text-slate-600">Date range</p>
              <div className="grid grid-cols-2 gap-2">
                {DATE_PRESETS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={draftPreset === value}
                    onClick={() => selectPreset(value)}
                    className={`min-h-11 rounded-xl border px-3 text-sm font-medium ${
                      draftPreset === value
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {draftPreset === "custom" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium text-slate-600">
                  From
                  <input
                    type="date"
                    value={draftFrom}
                    max={draftTo || getTodayStr()}
                    onChange={(e) => setDraftFrom(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2.5 text-sm text-slate-900"
                  />
                </label>
                <label className="text-xs font-medium text-slate-600">
                  To
                  <input
                    type="date"
                    value={draftTo}
                    min={draftFrom || undefined}
                    max={getTodayStr()}
                    onChange={(e) => setDraftTo(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2.5 text-sm text-slate-900"
                  />
                </label>
              </div>
            )}

            {typeFilter === "purchase" && (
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
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={clearSheetFilters}
                className="min-h-11 px-4 text-sm font-semibold text-slate-600"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={applyFilters}
                className="min-h-11 flex-1 rounded-xl bg-indigo-600 text-sm font-semibold text-white"
              >
                Apply
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Edit full-screen sheet */}
      {editRow && (
        <MobileLedgerFormSheet
          title={
            editRow.type === "purchase"
              ? "Edit purchase"
              : editRow.type === "sale"
                ? "Edit sale"
                : "Edit expense"
          }
          editing
          formId={`mobile-entries-${editRow.type}-form`}
          mobileStatus={mobileStatus}
          onMobileStatusChange={setMobileStatus}
          onClose={() => setEditRow(null)}
          onDelete={handleDelete}
          onSaved={handleSaved}
        >
          {({ onSaved, onMobileStatusChange, formId }) => (
            <>
              {editRow.type === "purchase" && (
                <PurchaseForm
                  key={`purchase-${editRow.rawId}`}
                  suppliers={suppliers}
                  initialData={editRow.raw}
                  source={editRow.raw?.source || "form"}
                  mobileReview
                  mobilePage
                  supplierLoadError={suppliersQuery.error}
                  onRetrySuppliers={() => suppliersQuery.refetch()}
                  formId={formId}
                  onMobileStatusChange={onMobileStatusChange}
                  onSaved={onSaved}
                />
              )}
              {editRow.type === "sale" && (
                <SalesForm
                  key={`sale-${editRow.rawId}`}
                  initialData={editRow.raw}
                  source={editRow.raw?.source || "form"}
                  mobileReview
                  mobilePage
                  formId={formId}
                  onMobileStatusChange={onMobileStatusChange}
                  onSaved={onSaved}
                />
              )}
              {editRow.type === "expense" && (
                <ExpenseForm
                  key={`expense-${editRow.rawId}`}
                  initialData={editRow.raw}
                  source={editRow.raw?.source || "form"}
                  mobileReview
                  mobilePage
                  formId={formId}
                  onMobileStatusChange={onMobileStatusChange}
                  onSaved={onSaved}
                />
              )}
            </>
          )}
        </MobileLedgerFormSheet>
      )}
    </section>
  );
}
