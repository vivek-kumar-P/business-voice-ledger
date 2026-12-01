import { useEffect, useState } from "react";
import { Coffee, Ellipsis, House, Package, Truck, Users, Wrench, Zap } from "lucide-react";
import { expensesApi } from "../api/client";
import AlertBanner from "./AlertBanner";
import DateQuickPicker from "./DateQuickPicker";
import { getTodayStr } from "../utils/format";

export const EXPENSE_CATEGORIES = [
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
export const EXPENSE_CATEGORY_ICONS = {
  rent: House,
  salary: Users,
  electricity: Zap,
  transport: Truck,
  packing: Package,
  tea_snacks: Coffee,
  repairs: Wrench,
  other: Ellipsis,
};

export function formatExpenseCategory(cat) {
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

function mapInitialForm(data) {
  if (!data) return createInitialForm();
  return {
    expense_date: data.expense_date || getTodayStr(),
    category: data.category || "other",
    amount:
      data.amount !== null && data.amount !== undefined
        ? String(data.amount)
        : "",
    payment_mode: data.payment_mode || "",
    paid_to: data.paid_to || "",
    is_recurring: Boolean(data.is_recurring),
    notes: data.notes || "",
  };
}

export default function ExpenseForm({
  initialData = null,
  missingFields = [],
  source = "form",
  onSaved,
  onCancel,
  submitLabel = "Save Expense",
  mobileReview = false,
  mobilePage = false,
  formId = "voice-review-form",
  onMobileStatusChange,
}) {
  const [form, setForm] = useState(() => mapInitialForm(initialData));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setForm(mapInitialForm(initialData));
    setError(null);
  }, [initialData]);

  const todayStr = getTodayStr();
  const missingSet = new Set(missingFields || []);
  const highlightClass = (field, currentVal) => {
    const empty = currentVal === "" || currentVal === null || currentVal === undefined;
    return missingSet.has(field) && empty
      ? "border-rose-500 ring-1 ring-rose-300 bg-rose-50/40"
      : "border-slate-300";
  };
  const mobileReason = !form.expense_date
    ? "Choose an expense date to save."
    : !form.category
      ? "Choose an expense category to save."
      : form.amount === ""
        ? "Enter the expense amount to save."
        : "";

  useEffect(() => {
    onMobileStatusChange?.({ ready: !mobileReason, reason: mobileReason, billTotal: "", saving });
  }, [mobileReason, onMobileStatusChange, saving]);

  function handleChange(e) {
    const { name, type, value, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function validateForm() {
    if (!form.expense_date) return "Please select an expense date.";
    if (form.expense_date > todayStr) return "Expense date cannot be in the future.";
    if (!form.category) return "Please select a category.";
    if (form.amount === "" || Number.isNaN(Number(form.amount)) || Number(form.amount) < 0) {
      return "Amount must be 0 or greater.";
    }
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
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
      source,
    };

    setSaving(true);
    try {
      const saved = initialData?.id
        ? await expensesApi.update(initialData.id, payload)
        : await expensesApi.create(payload);
      if (!initialData?.id) {
        setForm(createInitialForm());
      }
      if (onSaved) {
        await onSaved(saved);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      id={mobileReview ? formId : undefined}
      className={`mobile-entry-form space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 ${mobilePage ? "mobile-ledger-form" : ""}`}
    >
      <AlertBanner type="error">{error}</AlertBanner>

      {mobilePage ? (
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Amount (₹) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              inputMode="decimal"
              name="amount"
              min="0"
              step="0.01"
              value={form.amount}
              onChange={handleChange}
              placeholder="0"
              className={`min-h-14 w-full rounded-xl border px-3 text-2xl font-semibold focus:border-indigo-500 focus:outline-none ${highlightClass("amount", form.amount)}`}
            />
          </div>

          <fieldset>
            <legend className="mb-2 text-base font-semibold text-slate-900">Category</legend>
            <div className="grid grid-cols-4 gap-2">
              {EXPENSE_CATEGORIES.map((category) => {
                const Icon = EXPENSE_CATEGORY_ICONS[category.value];
                const selected = form.category === category.value;
                return (
                  <button
                    key={category.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setForm((prev) => ({ ...prev, category: category.value }))}
                    className={`flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-xl border px-1 text-center text-xs font-medium ${
                      selected ? "border-indigo-500 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full ${selected ? "bg-indigo-100" : "bg-slate-100"}`}>
                      <Icon aria-hidden="true" size={17} />
                    </span>
                    <span>{category.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <DateQuickPicker
            label="Date"
            name="expense_date"
            value={form.expense_date}
            onChange={handleChange}
            required
          />

          <fieldset>
            <legend className="mb-2 text-base font-semibold text-slate-900">Payment mode</legend>
            <div className="grid grid-cols-4 gap-2">
              {PAYMENT_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={form.payment_mode === mode}
                  onClick={() => setForm((prev) => ({ ...prev, payment_mode: prev.payment_mode === mode ? "" : mode }))}
                  className={`min-h-11 rounded-lg border px-1 text-xs font-medium ${
                    form.payment_mode === mode ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-300 text-slate-700"
                  }`}
                >
                  {mode === "upi" ? "UPI" : mode[0].toUpperCase() + mode.slice(1)}
                </button>
              ))}
            </div>
          </fieldset>

          <details className="rounded-xl border border-slate-200 bg-white px-3">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-indigo-700">More details</summary>
            <div className="space-y-3 pb-3">
              <label className="block text-xs font-medium text-slate-600">
                Paid to
                <input type="text" name="paid_to" value={form.paid_to} onChange={handleChange} placeholder="e.g. BESCOM, Landlord" className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900" />
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" name="is_recurring" checked={form.is_recurring} onChange={handleChange} className="h-5 w-5 rounded border-slate-300 text-indigo-600" />
                Recurring monthly expense
              </label>
              <label className="block text-xs font-medium text-slate-600">
                Notes
                <input type="text" name="notes" value={form.notes} onChange={handleChange} placeholder="Optional notes" className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900" />
              </label>
            </div>
          </details>
        </div>
      ) : (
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
            className={`w-full rounded-lg border bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
              "category",
              form.category
            )}`}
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
            inputMode={mobileReview ? "decimal" : undefined}
            name="amount"
            min="0"
            step="0.01"
            value={form.amount}
            onChange={handleChange}
            placeholder="0.00"
            className={`w-full rounded-lg border px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
              "amount",
              form.amount
            )}`}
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
      )}

      {!mobileReview && <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="w-full rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:w-auto"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 sm:w-auto"
        >
          {saving ? "Saving..." : submitLabel}
        </button>
      </div>}
    </form>
  );
}
