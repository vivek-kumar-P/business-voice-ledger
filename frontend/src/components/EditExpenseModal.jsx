import { useState } from "react";
import { expensesApi } from "../api/client";
import AlertBanner from "./AlertBanner";
import { getTodayStr } from "../utils/format";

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

function expenseToForm(e) {
  return {
    expense_date: e.expense_date,
    category: e.category,
    amount: String(e.amount),
    payment_mode: e.payment_mode || "",
    paid_to: e.paid_to || "",
    is_recurring: e.is_recurring || false,
    notes: e.notes || "",
  };
}

export default function EditExpenseModal({ expense, onClose, onSaved }) {
  const todayStr = getTodayStr();
  const [form, setForm] = useState(() => expenseToForm(expense));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function handleChange(e) {
    const { name, type, value, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  }

  function validate() {
    if (!form.expense_date || form.expense_date > todayStr) return "Date must be today or earlier.";
    if (!form.category) return "Category is required.";
    if (form.amount === "" || Number(form.amount) < 0) return "Amount must be ≥ 0.";
    return null;
  }

  async function handleSave() {
    const err = validate();
    if (err) { setError(err); return; }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        expense_date: form.expense_date,
        category: form.category,
        amount: Number(form.amount),
        payment_mode: form.payment_mode || null,
        paid_to: form.paid_to.trim() || null,
        is_recurring: form.is_recurring,
        notes: form.notes.trim() || null,
        source: expense.source || "form",
      };
      await expensesApi.update(expense.id, payload);
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mobile-entry-form space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Edit Expense #{expense.id}</h3>
        <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-700">✕ Close</button>
      </div>
      <AlertBanner type="error">{error}</AlertBanner>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Date *</label>
          <input type="date" name="expense_date" max={todayStr} value={form.expense_date}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Category *</label>
          <select name="category" value={form.category} onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
            {EXPENSE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Amount (₹) *</label>
          <input type="number" name="amount" min="0" step="0.01" value={form.amount}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Payment mode</label>
          <select name="payment_mode" value={form.payment_mode} onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
            <option value="">Select...</option>
            {PAYMENT_MODES.map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Paid to</label>
          <input type="text" name="paid_to" value={form.paid_to} onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
        <div className="flex items-end pb-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" name="is_recurring" checked={form.is_recurring} onChange={handleChange}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
            Recurring monthly
          </label>
        </div>
        <div className="md:col-span-2 lg:col-span-3">
          <label className="mb-1 block text-sm font-medium text-slate-700">Notes</label>
          <input type="text" name="notes" value={form.notes} onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
      </div>

      <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
        <button type="button" onClick={handleSave} disabled={saving}
          className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
          {saving ? "Saving..." : "Update Expense"}
        </button>
      </div>
    </div>
  );
}
