import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { purchasesApi, suppliersApi } from "../api/client";
import { queryKeys } from "../queryKeys";
import AlertBanner from "./AlertBanner";
import { formatINR, getTodayStr } from "../utils/format";

const CATEGORIES = ["shirt", "saree", "kurta", "fabric", "jeans", "other"];
const UNITS = ["pieces", "meters", "dozen", "bundle"];
const PAYMENT_MODES = ["cash", "upi", "bank", "cheque"];

function computeLineTotal(item) {
  const qty = Number(item.quantity || 0);
  const price = Number(item.price_per_unit || 0);
  const discount = Number(item.discount || 0);
  const gst = Number(item.gst_percent || 0);
  return Math.round((qty * price - discount) * (1 + gst / 100) * 100) / 100;
}

function emptyItem() {
  return {
    item_name: "",
    category: "",
    quantity: "",
    unit: "pieces",
    price_per_unit: "",
    size: "",
    colour: "",
    brand: "",
    discount: "0",
    gst_percent: "0",
  };
}

function purchaseToFormHeader(p) {
  return {
    supplier_id: String(p.supplier_id),
    purchase_date: p.purchase_date,
    bill_no: p.bill_no || "",
    payment_status: p.payment_status,
    amount_paid:
      p.payment_status === "partial" ? String(p.amount_paid) : "",
    payment_mode: p.payment_mode || "",
    transport_charge: String(p.transport_charge ?? 0),
    notes: p.notes || "",
  };
}

function purchaseToFormItems(items) {
  return items.map((item) => ({
    item_name: item.item_name,
    category: item.category || "",
    quantity: String(item.quantity),
    unit: item.unit,
    price_per_unit: String(item.price_per_unit),
    size: item.size || "",
    colour: item.colour || "",
    brand: item.brand || "",
    discount: String(item.discount ?? 0),
    gst_percent: String(item.gst_percent ?? 0),
  }));
}

export default function EditPurchaseModal({ purchase, onClose, onSaved }) {
  const todayStr = getTodayStr();
  const suppliersQuery = useQuery({
    queryKey: queryKeys.suppliers,
    queryFn: suppliersApi.list,
  });
  const suppliers = suppliersQuery.data || [];
  const [header, setHeader] = useState(() => purchaseToFormHeader(purchase));
  const [items, setItems] = useState(() => purchaseToFormItems(purchase.items || []));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const itemsTotal = items.reduce((sum, i) => sum + computeLineTotal(i), 0);
  const transport = Number(header.transport_charge || 0);
  const billTotal = Math.round((itemsTotal + transport) * 100) / 100;

  function handleHeaderChange(e) {
    const { name, value } = e.target;
    setHeader((prev) => ({ ...prev, [name]: value }));
  }

  function handleItemChange(idx, field, value) {
    setItems((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  }

  function validate() {
    if (!header.supplier_id) return "Please select a supplier.";
    if (!header.purchase_date || header.purchase_date > todayStr)
      return "Purchase date must be today or earlier.";
    if (items.length === 0) return "At least 1 item is required.";
    for (let i = 0; i < items.length; i++) {
      const row = items[i];
      if (!row.item_name.trim()) return `Item #${i + 1}: name required.`;
      if (Number(row.quantity) < 0) return `Item #${i + 1}: quantity ≥ 0.`;
      if (Number(row.price_per_unit) < 0) return `Item #${i + 1}: price ≥ 0.`;
    }
    if (header.payment_status === "partial" && header.amount_paid === "")
      return "Amount paid is required for partial status.";
    if (
      header.payment_status === "partial" &&
      Number(header.amount_paid) > billTotal
    )
      return `Amount paid cannot exceed bill total (${formatINR(billTotal)}).`;
    return null;
  }

  async function handleSave() {
    const err = validate();
    if (err) { setError(err); return; }
    setSaving(true);
    setError(null);
    try {
      let resolvedAmountPaid = 0;
      if (header.payment_status === "paid") resolvedAmountPaid = billTotal;
      else if (header.payment_status === "partial")
        resolvedAmountPaid = Number(header.amount_paid);

      const payload = {
        supplier_id: Number(header.supplier_id),
        purchase_date: header.purchase_date,
        bill_no: header.bill_no.trim() || null,
        payment_status: header.payment_status,
        amount_paid: resolvedAmountPaid,
        payment_mode: header.payment_mode || null,
        transport_charge: transport,
        notes: header.notes.trim() || null,
        source: purchase.source || "form",
        items: items.map((row) => ({
          item_name: row.item_name.trim(),
          category: row.category || null,
          quantity: Number(row.quantity),
          unit: row.unit,
          price_per_unit: Number(row.price_per_unit),
          size: row.size.trim() || null,
          colour: row.colour.trim() || null,
          brand: row.brand.trim() || null,
          discount: Number(row.discount || 0),
          gst_percent: Number(row.gst_percent || 0),
        })),
      };
      await purchasesApi.update(purchase.id, payload);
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
        <h3 className="text-lg font-semibold text-slate-900">Edit Purchase #{purchase.id}</h3>
        <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-700">✕ Close</button>
      </div>
      <AlertBanner type="error">{error}</AlertBanner>
      {suppliersQuery.isError && !suppliersQuery.data && (
        <AlertBanner type="error">
          Couldn’t load suppliers: {suppliersQuery.error.message}
        </AlertBanner>
      )}

      {/* Header */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Supplier *</label>
          <select name="supplier_id" value={header.supplier_id} onChange={handleHeaderChange}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
            <option value="">Select...</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Purchase date *</label>
          <input type="date" name="purchase_date" max={todayStr} value={header.purchase_date}
            onChange={handleHeaderChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Bill no.</label>
          <input type="text" name="bill_no" value={header.bill_no} onChange={handleHeaderChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Payment status *</label>
          <select name="payment_status" value={header.payment_status} onChange={handleHeaderChange}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="credit">Credit</option>
          </select>
        </div>
        {header.payment_status === "partial" && (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Amount paid (₹) *</label>
            <input type="number" name="amount_paid" min="0" step="0.01" value={header.amount_paid}
              onChange={handleHeaderChange}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
          </div>
        )}
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Payment mode</label>
          <select name="payment_mode" value={header.payment_mode} onChange={handleHeaderChange}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
            <option value="">Select...</option>
            {PAYMENT_MODES.map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Transport (₹)</label>
          <input type="number" name="transport_charge" min="0" step="0.01" value={header.transport_charge}
            onChange={handleHeaderChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-medium text-slate-700">Notes</label>
          <input type="text" name="notes" value={header.notes} onChange={handleHeaderChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
      </div>

      {/* Items */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900">Items ({items.length})</span>
          <button type="button" onClick={() => setItems((prev) => [...prev, emptyItem()])}
            className="rounded-md border border-indigo-600 px-3 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50">
            + Add item
          </button>
        </div>
        {items.map((item, idx) => (
          <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Item #{idx + 1}</span>
              <div className="flex items-center gap-4">
                <span className="text-sm font-semibold text-slate-900">
                  {formatINR(computeLineTotal(item))}
                </span>
                <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  disabled={items.length <= 1}
                  className="text-xs font-medium text-red-600 hover:text-red-800 disabled:opacity-40">
                  Remove
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3 lg:grid-cols-4">
              {[
                ["item_name", "Item name *", "text"],
                ["category", "Category", "select-category"],
                ["quantity", "Quantity *", "number"],
                ["unit", "Unit *", "select-unit"],
                ["price_per_unit", "Price/unit (₹) *", "number"],
                ["discount", "Discount (₹)", "number"],
                ["gst_percent", "GST %", "number"],
                ["size", "Size", "text"],
                ["colour", "Colour", "text"],
                ["brand", "Brand", "text"],
              ].map(([field, label, type]) => (
                <div key={field}>
                  <label className="mb-1 block text-xs font-medium text-slate-700">{label}</label>
                  {type === "select-category" ? (
                    <select value={item[field]} onChange={(e) => handleItemChange(idx, field, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none">
                      <option value="">—</option>
                      {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  ) : type === "select-unit" ? (
                    <select value={item[field]} onChange={(e) => handleItemChange(idx, field, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none">
                      {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  ) : (
                    <input type={type} min={type === "number" ? "0" : undefined}
                      step={type === "number" ? "0.01" : undefined}
                      value={item[field]}
                      onChange={(e) => handleItemChange(idx, field, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none" />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <span className="text-lg font-bold text-slate-900">Bill Total: {formatINR(billTotal)}</span>
        <div className="flex items-center gap-3">
          <button type="button" onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button type="button" onClick={handleSave} disabled={saving}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            {saving ? "Saving..." : "Update Purchase"}
          </button>
        </div>
      </div>
    </div>
  );
}
