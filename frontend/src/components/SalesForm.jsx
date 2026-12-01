import { useEffect, useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { salesApi } from "../api/client";
import AlertBanner from "./AlertBanner";
import DateQuickPicker from "./DateQuickPicker";
import { formatINR, formatMoney, getTodayStr } from "../utils/format";

function createInitialForm() {
  return {
    period_type: "daily",
    entry_date: getTodayStr(),
    total_sales: "",
    cash_received: "",
    online_received: "",
    card_received: "0",
    credit_given: "0",
    credit_collected: "0",
    num_bills: "",
    returns_amount: "0",
    notes: "",
  };
}

function createEmptyItem() {
  return {
    item_name: "",
    quantity: "",
    price: "",
  };
}

function mapInitialForm(data) {
  if (!data) return createInitialForm();
  const numStr = (val, fallback = "") =>
    val !== null && val !== undefined ? String(val) : fallback;
  return {
    period_type: data.period_type || "daily",
    entry_date: data.entry_date || getTodayStr(),
    total_sales: numStr(data.total_sales),
    cash_received: numStr(data.cash_received),
    online_received: numStr(data.online_received),
    card_received: numStr(data.card_received, "0"),
    credit_given: numStr(data.credit_given, "0"),
    credit_collected: numStr(data.credit_collected, "0"),
    num_bills: numStr(data.num_bills),
    returns_amount: numStr(data.returns_amount, "0"),
    notes: data.notes || "",
  };
}

function mapInitialItems(data) {
  if (!data?.items || data.items.length === 0) return [];
  return data.items.map((row) => ({
    item_name: row.item_name || "",
    quantity:
      row.quantity !== null && row.quantity !== undefined
        ? String(row.quantity)
        : "",
    price:
      row.price !== null && row.price !== undefined ? String(row.price) : "",
  }));
}

export default function SalesForm({
  initialData = null,
  missingFields = [],
  source = "form",
  onSaved,
  onCancel,
  submitLabel = "Save Sales",
  mobileReview = false,
  mobilePage = false,
  formId = "voice-review-form",
  onMobileStatusChange,
}) {
  const [form, setForm] = useState(() => mapInitialForm(initialData));
  const [items, setItems] = useState(() => mapInitialItems(initialData));
  const [showItems, setShowItems] = useState(
    () => Boolean(initialData?.items && initialData.items.length > 0)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setForm(mapInitialForm(initialData));
    const mappedItems = mapInitialItems(initialData);
    setItems(mappedItems);
    setShowItems(mappedItems.length > 0);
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

  const totalSalesNum = Number(form.total_sales || 0);
  const cashNum = Number(form.cash_received || 0);
  const onlineNum = Number(form.online_received || 0);
  const cardNum = Number(form.card_received || 0);
  const creditGivenNum = Number(form.credit_given || 0);

  const receivedTotal = Math.round((cashNum + onlineNum + cardNum) * 100) / 100;
  const expectedTotal = Math.round((totalSalesNum - creditGivenNum) * 100) / 100;
  const hasAllRequiredAmounts =
    form.total_sales !== "" &&
    form.cash_received !== "" &&
    form.online_received !== "";
  const liveDiff = Math.round(Math.abs(receivedTotal - expectedTotal) * 100) / 100;
  const showLiveWarning = hasAllRequiredAmounts && liveDiff > 1;
  const mobileReason = !form.entry_date
    ? "Choose a sales date to save."
    : form.total_sales === ""
      ? "Enter total sales to save."
      : form.cash_received === "" || form.online_received === ""
        ? "Enter cash and online amounts to save."
        : "";
  const formatFormMoney = mobileReview ? formatMoney : formatINR;

  useEffect(() => {
    onMobileStatusChange?.({ ready: !mobileReason, reason: mobileReason, billTotal: "", saving });
  }, [mobileReason, onMobileStatusChange, saving]);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function toggleItemsSection() {
    setShowItems((prev) => {
      const next = !prev;
      if (next && items.length === 0) {
        setItems([createEmptyItem()]);
      }
      return next;
    });
  }

  function addItemRow() {
    setItems((prev) => [...prev, createEmptyItem()]);
  }

  function handleItemChange(index, field, value) {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  function removeItemRow(index) {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  function validateForm() {
    if (!form.entry_date) return "Please select a date.";
    if (form.entry_date > todayStr) return "Date cannot be in the future.";

    const requiredNonNeg = [
      ["total_sales", "Total sales"],
      ["cash_received", "Cash received"],
      ["online_received", "Online / UPI received"],
    ];
    for (const [key, label] of requiredNonNeg) {
      const raw = form[key];
      if (raw === "" || Number.isNaN(Number(raw)) || Number(raw) < 0) {
        return `${label} must be 0 or greater.`;
      }
    }

    const optionalNonNeg = [
      ["card_received", "Card received"],
      ["credit_given", "Credit given"],
      ["credit_collected", "Old credit collected"],
      ["returns_amount", "Returns / refunds"],
    ];
    for (const [key, label] of optionalNonNeg) {
      const raw = form[key];
      if (raw !== "" && (Number.isNaN(Number(raw)) || Number(raw) < 0)) {
        return `${label} cannot be negative.`;
      }
    }

    if (form.num_bills !== "") {
      const bills = Number(form.num_bills);
      if (Number.isNaN(bills) || bills < 0 || !Number.isInteger(bills)) {
        return "Number of bills must be a non-negative whole number.";
      }
    }

    if (showItems) {
      for (let i = 0; i < items.length; i += 1) {
        const row = items[i];
        const rowNum = i + 1;
        if (!row.item_name.trim()) return `Sales item #${rowNum}: Item name is required.`;
        if (row.quantity === "" || Number.isNaN(Number(row.quantity)) || Number(row.quantity) < 0) {
          return `Sales item #${rowNum}: Quantity must be 0 or greater.`;
        }
        if (row.price !== "" && (Number.isNaN(Number(row.price)) || Number(row.price) < 0)) {
          return `Sales item #${rowNum}: Price cannot be negative.`;
        }
      }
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
      period_type: form.period_type,
      entry_date: form.entry_date,
      total_sales: Number(form.total_sales),
      cash_received: Number(form.cash_received),
      online_received: Number(form.online_received),
      card_received: form.card_received === "" ? 0 : Number(form.card_received),
      credit_given: form.credit_given === "" ? 0 : Number(form.credit_given),
      credit_collected: form.credit_collected === "" ? 0 : Number(form.credit_collected),
      num_bills: form.num_bills === "" ? null : Number(form.num_bills),
      returns_amount: form.returns_amount === "" ? 0 : Number(form.returns_amount),
      notes: form.notes.trim() || null,
      source,
      items: showItems
        ? items.map((row) => ({
            item_name: row.item_name.trim(),
            quantity: Number(row.quantity),
            price: row.price === "" ? null : Number(row.price),
          }))
        : [],
    };

    setSaving(true);
    try {
      const saved = initialData?.id
        ? await salesApi.update(initialData.id, payload)
        : await salesApi.create(payload);
      if (!initialData?.id) {
        setForm(createInitialForm());
        setItems([]);
        setShowItems(false);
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
      className={`mobile-entry-form space-y-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 ${mobilePage ? "mobile-ledger-form" : ""}`}
    >
      <AlertBanner type="error">{error}</AlertBanner>

      {mobilePage ? (
        <div className="space-y-4">
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Period</label>
              <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                {["daily", "weekly"].map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={form.period_type === type}
                    onClick={() => setForm((prev) => ({ ...prev, period_type: type }))}
                    className={`min-h-11 rounded-lg text-sm font-medium capitalize ${
                      form.period_type === type ? "bg-indigo-600 text-white" : "text-slate-700"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
            <DateQuickPicker
              label={form.period_type === "weekly" ? "Week start" : "Date"}
              name="entry_date"
              value={form.entry_date}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Total sales (₹) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              inputMode="decimal"
              name="total_sales"
              min="0"
              step="0.01"
              value={form.total_sales}
              onChange={handleChange}
              placeholder="0"
              className={`min-h-14 w-full rounded-xl border px-3 text-2xl font-semibold focus:border-indigo-500 focus:outline-none ${highlightClass("total_sales", form.total_sales)}`}
            />
          </div>

          <div>
            <h3 className="mb-2 text-base font-semibold text-slate-900">Payment split</h3>
            <div className="grid grid-cols-3 gap-2">
              {[
                ["cash_received", "Cash", true],
                ["online_received", "UPI / Online", true],
                ["card_received", "Card", false],
              ].map(([field, label, required]) => (
                <label key={field} className="min-w-0 text-xs font-medium text-slate-600">
                  {label}{required && " *"}
                  <input
                    type="number"
                    inputMode="decimal"
                    name={field}
                    min="0"
                    step="0.01"
                    value={form[field]}
                    onChange={handleChange}
                    placeholder="0"
                    className={`mt-1 min-h-11 w-full rounded-lg border px-2 text-sm text-slate-900 ${highlightClass(field, form[field])}`}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className={`flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
            showLiveWarning ? "border-amber-300 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}>
            <span className="text-sm font-medium">Received {formatMoney(receivedTotal)} of {formatMoney(expectedTotal)}</span>
            {showLiveWarning
              ? <AlertTriangle aria-label="Payment mismatch" size={18} className="shrink-0" />
              : <Check aria-label="Payments match" size={18} className="shrink-0" />}
          </div>

          <details className="rounded-xl border border-slate-200 bg-white px-3">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-indigo-700">More details</summary>
            <div className="grid grid-cols-1 gap-3 pb-3">
              {[
                ["credit_given", "Credit given to customers (₹)"],
                ["credit_collected", "Old credit collected (₹)"],
                ["returns_amount", "Returns / refunds (₹)"],
                ["num_bills", "Number of bills / customers"],
              ].map(([field, label]) => (
                <label key={field} className="text-xs font-medium text-slate-600">
                  {label}
                  <input type="number" inputMode="decimal" name={field} min="0" step={field === "num_bills" ? "1" : "0.01"} value={form[field]} onChange={handleChange} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900" />
                </label>
              ))}
              <label className="text-xs font-medium text-slate-600">
                Notes
                <input type="text" name="notes" value={form.notes} onChange={handleChange} placeholder="Optional" className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900" />
              </label>
            </div>
          </details>
        </div>
      ) : (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Period type <span className="text-red-500">*</span>
          </label>
          <div className="inline-flex w-full rounded-lg border border-slate-300 bg-slate-50 p-1">
            {["daily", "weekly"].map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, period_type: type }))}
                className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
                  form.period_type === type
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <DateQuickPicker
          label={form.period_type === "weekly" ? "Week start date" : "Date"}
          name="entry_date"
          value={form.entry_date}
          onChange={handleChange}
          required
        />

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Total sales (₹) <span className="text-red-500">*</span>
          </label>
          <input
            type="number"
            inputMode={mobileReview ? "decimal" : undefined}
            name="total_sales"
            min="0"
            step="0.01"
            value={form.total_sales}
            onChange={handleChange}
            placeholder="0.00"
            className={`w-full rounded-lg border px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
              "total_sales",
              form.total_sales
            )}`}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Cash received (₹) <span className="text-red-500">*</span>
          </label>
          <input
            type="number"
            inputMode={mobileReview ? "decimal" : undefined}
            name="cash_received"
            min="0"
            step="0.01"
            value={form.cash_received}
            onChange={handleChange}
            placeholder="0.00"
            className={`w-full rounded-lg border px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
              "cash_received",
              form.cash_received
            )}`}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Online / UPI received (₹) <span className="text-red-500">*</span>
          </label>
          <input
            type="number"
            inputMode={mobileReview ? "decimal" : undefined}
            name="online_received"
            min="0"
            step="0.01"
            value={form.online_received}
            onChange={handleChange}
            placeholder="0.00"
            className={`w-full rounded-lg border px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
              "online_received",
              form.online_received
            )}`}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Card received (₹)
          </label>
          <input
            type="number"
            inputMode={mobileReview ? "decimal" : undefined}
            name="card_received"
            min="0"
            step="0.01"
            value={form.card_received}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Credit given to customers (₹)
          </label>
          <input
            type="number"
            inputMode={mobileReview ? "decimal" : undefined}
            name="credit_given"
            min="0"
            step="0.01"
            value={form.credit_given}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Old credit collected (₹)
          </label>
          <input
            type="number"
            inputMode={mobileReview ? "decimal" : undefined}
            name="credit_collected"
            min="0"
            step="0.01"
            value={form.credit_collected}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Number of bills / customers
          </label>
          <input
            type="number"
            inputMode={mobileReview ? "decimal" : undefined}
            name="num_bills"
            min="0"
            step="1"
            value={form.num_bills}
            onChange={handleChange}
            placeholder="Optional"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Returns / refunds (₹)
          </label>
          <input
            type="number"
            inputMode={mobileReview ? "decimal" : undefined}
            name="returns_amount"
            min="0"
            step="0.01"
            value={form.returns_amount}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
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

      {/* Live Received vs Expected */}
      {!mobilePage && <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-slate-600">Received total (cash + online + card): </span>
            <span className="font-semibold text-slate-900">
              {formatFormMoney(receivedTotal)}
            </span>
          </div>
          <div>
            <span className="text-slate-600">Expected (total sales − credit given): </span>
            <span className="font-semibold text-slate-900">
              {formatFormMoney(expectedTotal)}
            </span>
          </div>
        </div>

        {showLiveWarning && (
          <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Warning: Received total ({formatFormMoney(receivedTotal)}) differs from expected (
            {formatFormMoney(expectedTotal)}) by {formatFormMoney(liveDiff)}. You can still save.
          </div>
        )}
      </div>}

      {/* Collapsible Item-wise Sales */}
      <div className="border-t border-slate-200 pt-4">
        <button
          type="button"
          onClick={toggleItemsSection}
          className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
        >
          {showItems
            ? "− Hide item-wise sales (optional)"
            : "+ Add item-wise sales (optional)"}
        </button>

        {showItems && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">
                Optional breakdown of key items sold
              </span>
              <button
                type="button"
                onClick={addItemRow}
                className="rounded-md border border-indigo-600 px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
              >
                + Add row
              </button>
            </div>

            {items.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-5">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Item name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={row.item_name}
                    onChange={(e) => handleItemChange(idx, "item_name", e.target.value)}
                    placeholder="e.g. Cotton Kurti"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Quantity <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    inputMode={mobileReview ? "decimal" : undefined}
                    min="0"
                    step="0.01"
                    value={row.quantity}
                    onChange={(e) => handleItemChange(idx, "quantity", e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    inputMode={mobileReview ? "decimal" : undefined}
                    min="0"
                    step="0.01"
                    value={row.price}
                    onChange={(e) => handleItemChange(idx, "price", e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-1 sm:text-right">
                  <button
                    type="button"
                    onClick={() => removeItemRow(idx)}
                    className="text-xs font-medium text-red-600 hover:text-red-800"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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
