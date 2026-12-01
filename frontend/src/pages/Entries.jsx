import { useEffect, useMemo, useState } from "react";
import { expensesApi, purchasesApi, salesApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import EditExpenseModal from "../components/EditExpenseModal";
import EditPurchaseModal from "../components/EditPurchaseModal";
import EditSalesModal from "../components/EditSalesModal";
import { formatINR, formatLocalDate } from "../utils/format";

const EXPENSE_LABEL = {
  rent: "Rent", salary: "Salary", electricity: "Electricity",
  transport: "Transport", packing: "Packing", tea_snacks: "Tea & Snacks",
  repairs: "Repairs", other: "Other",
};

const TYPE_BADGE = {
  purchase: "bg-blue-100 text-blue-800",
  sale:     "bg-emerald-100 text-emerald-800",
  expense:  "bg-rose-100 text-rose-800",
};

function getWeekRange() {
  const today = new Date();
  const dow = today.getDay(); // 0 = Sun
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((dow + 6) % 7));
  return { from: formatLocalDate(monday), to: formatLocalDate(today) };
}

function getMonthRange() {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  return { from: formatLocalDate(first), to: formatLocalDate(today) };
}

export default function Entries() {
  const [allRows, setAllRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  // Filters
  const [typeFilter, setTypeFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Edit modal state
  const [editRow, setEditRow] = useState(null); // { type, raw }

  async function loadAll() {
    setLoading(true);
    try {
      const [purchases, salesEntries, expenses] = await Promise.all([
        purchasesApi.list(),
        salesApi.list(),
        expensesApi.list(),
      ]);

      const rows = [
        ...purchases.map((p) => ({
          id: `purchase-${p.id}`,
          rawId: p.id,
          type: "purchase",
          date: p.purchase_date,
          description: p.supplier_name || `Supplier #${p.supplier_id}`,
          amount: p.bill_total,
          meta: p.payment_status,
          warning: false,
          raw: p,
        })),
        ...salesEntries.map((s) => ({
          id: `sale-${s.id}`,
          rawId: s.id,
          type: "sale",
          date: s.entry_date,
          description: `${s.period_type === "weekly" ? "Weekly" : "Daily"} sales`,
          amount: s.total_sales,
          meta: `Cash ${formatINR(s.cash_received)} · Online ${formatINR(s.online_received)}`,
          warning: !!s.warning,
          raw: s,
        })),
        ...expenses.map((e) => ({
          id: `expense-${e.id}`,
          rawId: e.id,
          type: "expense",
          date: e.expense_date,
          description: EXPENSE_LABEL[e.category] || e.category,
          amount: e.amount,
          meta: e.paid_to || e.payment_mode || "—",
          warning: false,
          raw: e,
        })),
      ];

      rows.sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.rawId - a.rawId;
      });

      setAllRows(rows);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  // Apply filters
  const filtered = useMemo(() => {
    return allRows.filter((row) => {
      if (typeFilter !== "all" && row.type !== typeFilter) return false;
      if (fromDate && row.date < fromDate) return false;
      if (toDate && row.date > toDate) return false;
      return true;
    });
  }, [allRows, typeFilter, fromDate, toDate]);

  // Totals for filtered rows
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

  function applyQuick(range) {
    setFromDate(range.from);
    setToDate(range.to);
  }

  function clearFilters() {
    setTypeFilter("all");
    setFromDate("");
    setToDate("");
  }

  async function handleDelete(row) {
    const label = `${row.type} entry from ${row.date}`;
    if (!window.confirm(`Delete this ${label}?\nThis cannot be undone.`)) return;
    setMessage(null);
    setError(null);
    try {
      if (row.type === "purchase") await purchasesApi.remove(row.rawId);
      else if (row.type === "sale") await salesApi.remove(row.rawId);
      else await expensesApi.remove(row.rawId);
      setMessage(`Deleted ${label}.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  function handleEdit(row) {
    setEditRow(row);
    setMessage(null);
    setError(null);
  }

  async function handleEditSaved() {
    setEditRow(null);
    setMessage("Entry updated successfully.");
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="hidden md:block">
        <h2 className="text-2xl font-bold text-slate-900">Entries</h2>
        <p className="text-sm text-slate-600">
          All purchases, sales, and expenses in one place. Filter, edit, or delete.
        </p>
      </div>

      <AlertBanner type="success">{message}</AlertBanner>
      <AlertBanner type="error">{error}</AlertBanner>

      {/* Edit Modal */}
      {editRow && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 pt-12">
          <div className="w-full max-w-3xl rounded-xl bg-white p-5 shadow-2xl">
            {editRow.type === "purchase" && (
              <EditPurchaseModal
                purchase={editRow.raw}
                onClose={() => setEditRow(null)}
                onSaved={handleEditSaved}
              />
            )}
            {editRow.type === "sale" && (
              <EditSalesModal
                entry={editRow.raw}
                onClose={() => setEditRow(null)}
                onSaved={handleEditSaved}
              />
            )}
            {editRow.type === "expense" && (
              <EditExpenseModal
                expense={editRow.raw}
                onClose={() => setEditRow(null)}
                onSaved={handleEditSaved}
              />
            )}
          </div>
        </div>
      )}

      {/* Filters */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
          {/* Type */}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Type</label>
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-1">
              {[
                { value: "all", label: "All" },
                { value: "purchase", label: "Purchases" },
                { value: "sale", label: "Sales" },
                { value: "expense", label: "Expenses" },
              ].map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTypeFilter(value)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    typeFilter === value
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Date range */}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">From</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">To</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Quick buttons */}
          <div className="flex flex-wrap items-end gap-2">
            <button
              type="button"
              onClick={() => applyQuick(getWeekRange())}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => applyQuick(getMonthRange())}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              This month
            </button>
            {(typeFilter !== "all" || fromDate || toDate) && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-50"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading entries...</div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No entries match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status / Mode</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{row.date}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          TYPE_BADGE[row.type] || "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {row.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {row.description}
                      {row.warning && (
                        <span
                          title="Payment mismatch — check cash/online/card split"
                          className="ml-2 inline-block rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800"
                        >
                          !
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatINR(row.amount)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <span className="line-clamp-1">{row.meta}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleEdit(row)}
                        className="mr-3 text-sm font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row)}
                        className="text-sm font-medium text-red-600 hover:text-red-800"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Totals footer */}
        {!loading && filtered.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50 px-5 py-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
              <span>
                <span className="text-slate-500">Filtered rows: </span>
                <span className="font-semibold text-slate-900">{filtered.length}</span>
              </span>
              <span>
                <span className="text-slate-500">Purchases: </span>
                <span className="font-semibold text-blue-700">
                  {formatINR(totals.purchases)}
                </span>
              </span>
              <span>
                <span className="text-slate-500">Sales: </span>
                <span className="font-semibold text-emerald-700">
                  {formatINR(totals.sales)}
                </span>
              </span>
              <span>
                <span className="text-slate-500">Expenses: </span>
                <span className="font-semibold text-rose-700">
                  {formatINR(totals.expenses)}
                </span>
              </span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
