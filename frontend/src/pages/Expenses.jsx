import { useEffect, useState } from "react";
import { expensesApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import DateQuickPicker from "../components/DateQuickPicker";
import { formatINR, getTodayStr } from "../utils/format";

const EXPENSE_CATEGORIES = [
  { value: "rent", label: "Rent" },
  { value: "salary", label: "Salary" },
  { value: "electricity", label: "Electricity" },
  { value: "transport", label: "Transport" },
  { value: "packing", label: "Packing" },
  { value: "tea_snacks", label: "Tea & Snacks" },
  { value: "repairs", label: "Repairs" },
  { value: "other", label: "Other" },
];

const PAYMENT_MODES = ["cash", "upi", "bank", "cheque"];

function formatCategory(cat) {
  const found = EXPENSE_CATEGORIES.find((c) => c.value === cat);
  return found ? found.label : cat;
}

function createInitialForm() {
  return {
    expense_date: getTodayStr(),
    category: "rent",
    amount: "",
    payment_mode: "",
    paid_to: "",
    is_recurring: false,
    notes: "",
  };
}

export default function Expenses() {
  const [recentExpenses, setRecentExpenses] = useState([]);
  const [monthTotal, setMonthTotal] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(createInitialForm);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  const todayStr = getTodayStr();
  const currentMonthPrefix = todayStr.slice(0, 7);

  async function loadExpenses() {
    setLoadingList(true);
    try {
      const data = await expensesApi.list();
      setRecentExpenses(data.slice(0, 10));
      const total = data
        .filter((e) => (e.expense_date || "").startsWith(currentMonthPrefix))
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      setMonthTotal(Math.round(total * 100) / 100);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    loadExpenses();
  }, []);

  function handleChange(e) {
    const { name, type, value, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function validateForm() {
    if (!form.expense_date) {
      return "Please select an expense date.";
    }
    if (form.expense_date > todayStr) {
      return "Expense date cannot be in the future.";
    }
    if (!form.category) {
      return "Please select a category.";
    }
    if (
      form.amount === "" ||
      Number.isNaN(Number(form.amount)) ||
      Number(form.amount) < 0
    ) {
      return "Amount must be 0 or greater.";
    }
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    const payload = {
      expense_date: form.expense_date,
      category: form.category,
      amount: Number(form.amount),
      payment_mode: form.payment_mode || null,
      paid_to: form.paid_to.trim() || null,
      is_recurring: form.is_recurring,
      notes: form.notes.trim() || null,
      source: "form",
    };

    setSaving(true);
    try {
      const saved = await expensesApi.create(payload);
      setMessage(
        `Saved ${formatCategory(saved.category)} expense (${formatINR(saved.amount)}).`
      );
      setForm(createInitialForm());
      await loadExpenses();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Expenses</h2>
        <p className="text-sm text-slate-600">
          Record shop rent, salaries, electricity, transport, and daily expenses.
        </p>
      </div>

      <AlertBanner type="success">{message}</AlertBanner>
      <AlertBanner type="error">{error}</AlertBanner>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DateQuickPicker
            label="Date"
            name="expense_date"
            value={form.expense_date}
            onChange={handleChange}
            required
          />

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Category <span className="text-red-500">*</span>
            </label>
            <select
              name="category"
              value={form.category}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Amount (₹) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              name="amount"
              min="0"
              step="0.01"
              value={form.amount}
              onChange={handleChange}
              placeholder="0.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Payment mode
            </label>
            <select
              name="payment_mode"
              value={form.payment_mode}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Select mode...</option>
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Paid to
            </label>
            <input
              type="text"
              name="paid_to"
              value={form.paid_to}
              onChange={handleChange}
              placeholder="e.g. BESCOM, Landlord"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-end pb-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                name="is_recurring"
                checked={form.is_recurring}
                onChange={handleChange}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Recurring monthly expense
            </label>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Notes
            </label>
            <input
              type="text"
              name="notes"
              value={form.notes}
              onChange={handleChange}
              placeholder="Optional notes"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 sm:w-auto"
          >
            {saving ? "Saving..." : "Save Expense"}
          </button>
        </div>
      </form>

      {/* Last 10 Expenses + Total this month */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            Recent Expenses (Last 10)
          </h3>
          <div className="text-sm font-medium text-slate-700">
            Total this month:{" "}
            <span className="font-bold text-slate-900">
              {formatINR(monthTotal)}
            </span>
          </div>
        </div>

        {loadingList ? (
          <div className="p-6 text-sm text-slate-500">Loading expenses...</div>
        ) : recentExpenses.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No expenses recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Paid to</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentExpenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {e.expense_date}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {formatCategory(e.category)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatINR(e.amount)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {e.paid_to || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
