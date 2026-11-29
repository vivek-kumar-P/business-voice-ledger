import { useEffect, useState } from "react";
import { salesApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import DateQuickPicker from "../components/DateQuickPicker";
import { formatINR, getTodayStr } from "../utils/format";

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

export default function Sales() {
  const [recentSales, setRecentSales] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(createInitialForm);
  const [showItems, setShowItems] = useState(false);
  const [items, setItems] = useState([]);

  const [message, setMessage] = useState(null);
  const [serverWarning, setServerWarning] = useState(null);
  const [error, setError] = useState(null);

  const todayStr = getTodayStr();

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

  async function loadSales() {
    setLoadingList(true);
    try {
      const data = await salesApi.list();
      setRecentSales(data.slice(0, 10));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    loadSales();
  }, []);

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
    if (!form.entry_date) {
      return "Please select a date.";
    }
    if (form.entry_date > todayStr) {
      return "Date cannot be in the future.";
    }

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
        if (!row.item_name.trim()) {
          return `Sales item #${rowNum}: Item name is required.`;
        }
        if (
          row.quantity === "" ||
          Number.isNaN(Number(row.quantity)) ||
          Number(row.quantity) < 0
        ) {
          return `Sales item #${rowNum}: Quantity must be 0 or greater.`;
        }
        if (
          row.price !== "" &&
          (Number.isNaN(Number(row.price)) || Number(row.price) < 0)
        ) {
          return `Sales item #${rowNum}: Price cannot be negative.`;
        }
      }
    }

    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage(null);
    setServerWarning(null);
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
      credit_collected:
        form.credit_collected === "" ? 0 : Number(form.credit_collected),
      num_bills: form.num_bills === "" ? null : Number(form.num_bills),
      returns_amount:
        form.returns_amount === "" ? 0 : Number(form.returns_amount),
      notes: form.notes.trim() || null,
      source: "form",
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
      const saved = await salesApi.create(payload);
      setMessage(
        `Saved ${saved.period_type} sales for ${saved.entry_date} (${formatINR(saved.total_sales)}).`
      );
      if (saved.warning) {
        setServerWarning(saved.warning);
      }
      setForm(createInitialForm());
      setItems([]);
      setShowItems(false);
      await loadSales();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Sales</h2>
        <p className="text-sm text-slate-600">
          Log daily or weekly sales totals, payment split, and credit.
        </p>
      </div>

      <AlertBanner type="success">{message}</AlertBanner>
      <AlertBanner type="warning">{serverWarning}</AlertBanner>
      <AlertBanner type="error">{error}</AlertBanner>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Period type toggle */}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Period type <span className="text-red-500">*</span>
            </label>
            <div className="inline-flex w-full rounded-lg border border-slate-300 bg-slate-50 p-1">
              {["daily", "weekly"].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({ ...prev, period_type: type }))
                  }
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
              name="total_sales"
              min="0"
              step="0.01"
              value={form.total_sales}
              onChange={handleChange}
              placeholder="0.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Cash received (₹) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              name="cash_received"
              min="0"
              step="0.01"
              value={form.cash_received}
              onChange={handleChange}
              placeholder="0.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Online / UPI received (₹) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              name="online_received"
              min="0"
              step="0.01"
              value={form.online_received}
              onChange={handleChange}
              placeholder="0.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Card received (₹)
            </label>
            <input
              type="number"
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

        {/* Live Received vs Expected */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="text-slate-600">Received total (cash + online + card): </span>
              <span className="font-semibold text-slate-900">
                {formatINR(receivedTotal)}
              </span>
            </div>
            <div>
              <span className="text-slate-600">Expected (total sales − credit given): </span>
              <span className="font-semibold text-slate-900">
                {formatINR(expectedTotal)}
              </span>
            </div>
          </div>

          {showLiveWarning && (
            <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Warning: Received total ({formatINR(receivedTotal)}) differs from expected (
              {formatINR(expectedTotal)}) by {formatINR(liveDiff)}. You can still save.
            </div>
          )}
        </div>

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
                      onChange={(e) =>
                        handleItemChange(idx, "item_name", e.target.value)
                      }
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
                      min="0"
                      step="0.01"
                      value={row.quantity}
                      onChange={(e) =>
                        handleItemChange(idx, "quantity", e.target.value)
                      }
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
                      min="0"
                      step="0.01"
                      value={row.price}
                      onChange={(e) =>
                        handleItemChange(idx, "price", e.target.value)
                      }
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

        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 sm:w-auto"
          >
            {saving ? "Saving..." : "Save Sales"}
          </button>
        </div>
      </form>

      {/* Last 10 Sales */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-base font-semibold text-slate-900">
            Recent Sales (Last 10)
          </h3>
        </div>

        {loadingList ? (
          <div className="p-6 text-sm text-slate-500">Loading sales...</div>
        ) : recentSales.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No sales entries recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Total Sales</th>
                  <th className="px-4 py-3 text-right">Cash</th>
                  <th className="px-4 py-3 text-right">Online</th>
                  <th className="px-4 py-3 text-center">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {s.entry_date}
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-700">
                      {s.period_type}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatINR(s.total_sales)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      {formatINR(s.cash_received)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      {formatINR(s.online_received)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {s.warning ? (
                        <span
                          title={s.warning}
                          className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
                        >
                          ! Mismatch
                        </span>
                      ) : (
                        <span className="text-xs text-emerald-600">OK</span>
                      )}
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
