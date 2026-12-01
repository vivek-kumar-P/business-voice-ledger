import { useState } from "react";
import { salesApi } from "../api/client";
import AlertBanner from "./AlertBanner";
import { formatINR, getTodayStr } from "../utils/format";

function salesToForm(s) {
  return {
    period_type: s.period_type,
    entry_date: s.entry_date,
    total_sales: String(s.total_sales),
    cash_received: String(s.cash_received),
    online_received: String(s.online_received),
    card_received: String(s.card_received ?? 0),
    credit_given: String(s.credit_given ?? 0),
    credit_collected: String(s.credit_collected ?? 0),
    num_bills: s.num_bills != null ? String(s.num_bills) : "",
    returns_amount: String(s.returns_amount ?? 0),
    notes: s.notes || "",
  };
}

function salesItemsToForm(items) {
  return (items || []).map((item) => ({
    item_name: item.item_name,
    quantity: String(item.quantity),
    price: item.price != null ? String(item.price) : "",
  }));
}

export default function EditSalesModal({ entry, onClose, onSaved }) {
  const todayStr = getTodayStr();
  const [form, setForm] = useState(() => salesToForm(entry));
  const [items, setItems] = useState(() => salesItemsToForm(entry.items));
  const [showItems, setShowItems] = useState((entry.items || []).length > 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleItemChange(idx, field, value) {
    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  }

  function validate() {
    if (!form.entry_date || form.entry_date > todayStr) return "Date must be today or earlier.";
    if (form.total_sales === "" || Number(form.total_sales) < 0) return "Total sales must be ≥ 0.";
    if (form.cash_received === "" || Number(form.cash_received) < 0) return "Cash received must be ≥ 0.";
    if (form.online_received === "" || Number(form.online_received) < 0) return "Online received must be ≥ 0.";
    return null;
  }

  async function handleSave() {
    const err = validate();
    if (err) { setError(err); return; }
    setSaving(true);
    setError(null);
    try {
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
        source: entry.source || "form",
        items: showItems
          ? items.map((row) => ({
              item_name: row.item_name.trim(),
              quantity: Number(row.quantity),
              price: row.price === "" ? null : Number(row.price),
            }))
          : [],
      };
      await salesApi.update(entry.id, payload);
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
        <h3 className="text-lg font-semibold text-slate-900">Edit Sales Entry #{entry.id}</h3>
        <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-700">✕ Close</button>
      </div>
      <AlertBanner type="error">{error}</AlertBanner>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Period type *</label>
          <div className="inline-flex w-full rounded-lg border border-slate-300 bg-slate-50 p-1">
            {["daily", "weekly"].map((type) => (
              <button key={type} type="button"
                onClick={() => setForm((prev) => ({ ...prev, period_type: type }))}
                className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium capitalize ${
                  form.period_type === type ? "bg-indigo-600 text-white shadow-xs" : "text-slate-700"
                }`}>
                {type}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            {form.period_type === "weekly" ? "Week start date" : "Date"} *
          </label>
          <input type="date" name="entry_date" max={todayStr} value={form.entry_date}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>

        {[
          ["total_sales", "Total sales (₹) *"],
          ["cash_received", "Cash received (₹) *"],
          ["online_received", "Online / UPI (₹) *"],
          ["card_received", "Card (₹)"],
          ["credit_given", "Credit given (₹)"],
          ["credit_collected", "Credit collected (₹)"],
          ["num_bills", "No. of bills"],
          ["returns_amount", "Returns (₹)"],
        ].map(([field, label]) => (
          <div key={field}>
            <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
            <input type="number" name={field} min="0" step="0.01" value={form[field]}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
          </div>
        ))}

        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium text-slate-700">Notes</label>
          <input type="text" name="notes" value={form.notes} onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
      </div>

      <div className="border-t border-slate-200 pt-3">
        <button type="button" onClick={() => { setShowItems((p) => !p); if (!showItems && items.length === 0) setItems([{ item_name: "", quantity: "", price: "" }]); }}
          className="text-sm font-medium text-indigo-600 hover:text-indigo-800">
          {showItems ? "− Hide item-wise sales" : "+ Show / edit item-wise sales"}
        </button>
        {showItems && (
          <div className="mt-3 space-y-2">
            <div className="flex justify-end">
              <button type="button" onClick={() => setItems((prev) => [...prev, { item_name: "", quantity: "", price: "" }])}
                className="rounded-md border border-indigo-600 px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50">
                + Add row
              </button>
            </div>
            {items.map((row, idx) => (
              <div key={idx} className="grid grid-cols-1 items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 md:grid-cols-12">
                <div className="col-span-1 md:col-span-5">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Item *</label>
                  <input type="text" value={row.item_name} onChange={(e) => handleItemChange(idx, "item_name", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none" />
                </div>
                <div className="col-span-1 md:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Qty *</label>
                  <input type="number" min="0" value={row.quantity} onChange={(e) => handleItemChange(idx, "quantity", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none" />
                </div>
                <div className="col-span-1 md:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Price</label>
                  <input type="number" min="0" value={row.price} onChange={(e) => handleItemChange(idx, "price", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none" />
                </div>
                <div className="col-span-1 text-right md:col-span-1">
                  <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs font-medium text-red-600 hover:text-red-800">✕</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
        <button type="button" onClick={handleSave} disabled={saving}
          className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
          {saving ? "Saving..." : "Update Sales"}
        </button>
      </div>
    </div>
  );
}
