import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { purchasesApi, suppliersApi } from "../api/client";

const CATEGORIES = ["shirt", "saree", "kurta", "fabric", "jeans", "other"];
const UNITS = ["pieces", "meters", "dozen", "bundle"];
const PAYMENT_MODES = ["cash", "upi", "bank", "cheque"];

function formatLocalDate(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTodayStr() {
  return formatLocalDate(new Date());
}

function getYesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatLocalDate(d);
}

function formatINR(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num);
}

function createEmptyItem() {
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

function createInitialHeader() {
  return {
    supplier_id: "",
    purchase_date: getTodayStr(),
    bill_no: "",
    payment_status: "paid",
    amount_paid: "",
    payment_mode: "",
    transport_charge: "0",
    notes: "",
  };
}

function computeLineTotal(item) {
  const qty = Number(item.quantity || 0);
  const price = Number(item.price_per_unit || 0);
  const discount = Number(item.discount || 0);
  const gst = Number(item.gst_percent || 0);
  const total = (qty * price - discount) * (1 + gst / 100);
  return Math.round(total * 100) / 100;
}

const STATUS_BADGE = {
  paid: "bg-emerald-100 text-emerald-800",
  partial: "bg-amber-100 text-amber-800",
  credit: "bg-rose-100 text-rose-800",
};

export default function Purchases() {
  const [suppliers, setSuppliers] = useState([]);
  const [recentPurchases, setRecentPurchases] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [saving, setSaving] = useState(false);

  const [header, setHeader] = useState(createInitialHeader);
  const [items, setItems] = useState([createEmptyItem()]);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  const todayStr = getTodayStr();
  const yesterdayStr = getYesterdayStr();

  const itemsTotal = items.reduce((sum, item) => sum + computeLineTotal(item), 0);
  const transportNum = Number(header.transport_charge || 0);
  const billTotal = Math.round((itemsTotal + transportNum) * 100) / 100;

  async function loadInitialData() {
    setLoadingList(true);
    try {
      const [supData, purData] = await Promise.all([
        suppliersApi.list(),
        purchasesApi.list(),
      ]);
      setSuppliers(supData);
      setRecentPurchases(purData.slice(0, 10));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    loadInitialData();
  }, []);

  function handleHeaderChange(e) {
    const { name, value } = e.target;
    setHeader((prev) => ({ ...prev, [name]: value }));
  }

  function handleItemChange(index, field, value) {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  function addItemRow() {
    setItems((prev) => [...prev, createEmptyItem()]);
  }

  function removeItemRow(index) {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  function validateForm() {
    if (!header.supplier_id) {
      return "Please select a supplier.";
    }
    if (!header.purchase_date) {
      return "Please select a purchase date.";
    }
    if (header.purchase_date > todayStr) {
      return "Purchase date cannot be in the future.";
    }
    const transport =
      header.transport_charge === "" ? 0 : Number(header.transport_charge);
    if (Number.isNaN(transport) || transport < 0) {
      return "Transport charge cannot be negative.";
    }
    if (items.length === 0) {
      return "Please add at least 1 item.";
    }

    for (let i = 0; i < items.length; i += 1) {
      const row = items[i];
      const rowNum = i + 1;
      if (!row.item_name.trim()) {
        return `Item #${rowNum}: Item name is required.`;
      }
      if (!row.unit) {
        return `Item #${rowNum}: Unit is required.`;
      }
      if (row.quantity === "" || Number(row.quantity) < 0 || Number.isNaN(Number(row.quantity))) {
        return `Item #${rowNum}: Quantity must be 0 or greater.`;
      }
      if (
        row.price_per_unit === "" ||
        Number(row.price_per_unit) < 0 ||
        Number.isNaN(Number(row.price_per_unit))
      ) {
        return `Item #${rowNum}: Price per unit must be 0 or greater.`;
      }
      const discount = row.discount === "" ? 0 : Number(row.discount);
      if (Number.isNaN(discount) || discount < 0) {
        return `Item #${rowNum}: Discount cannot be negative.`;
      }
      if (discount > Number(row.quantity) * Number(row.price_per_unit)) {
        return `Item #${rowNum}: Discount cannot exceed quantity × price.`;
      }
      const gst = row.gst_percent === "" ? 0 : Number(row.gst_percent);
      if (Number.isNaN(gst) || gst < 0) {
        return `Item #${rowNum}: GST % cannot be negative.`;
      }
    }

    if (header.payment_status === "partial") {
      if (header.amount_paid === "") {
        return "Amount paid is required when payment status is partial.";
      }
      const paid = Number(header.amount_paid);
      if (Number.isNaN(paid) || paid < 0) {
        return "Amount paid cannot be negative.";
      }
      if (paid > billTotal) {
        return `Amount paid (${formatINR(paid)}) cannot exceed bill total (${formatINR(billTotal)}).`;
      }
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

    let resolvedAmountPaid = 0;
    if (header.payment_status === "paid") {
      resolvedAmountPaid = billTotal;
    } else if (header.payment_status === "partial") {
      resolvedAmountPaid = Number(header.amount_paid);
    }

    const payload = {
      supplier_id: Number(header.supplier_id),
      purchase_date: header.purchase_date,
      bill_no: header.bill_no.trim() || null,
      payment_status: header.payment_status,
      amount_paid: resolvedAmountPaid,
      payment_mode: header.payment_mode || null,
      transport_charge:
        header.transport_charge === "" ? 0 : Number(header.transport_charge),
      notes: header.notes.trim() || null,
      source: "form",
      items: items.map((row) => ({
        item_name: row.item_name.trim(),
        category: row.category || null,
        quantity: Number(row.quantity),
        unit: row.unit,
        price_per_unit: Number(row.price_per_unit),
        size: row.size.trim() || null,
        colour: row.colour.trim() || null,
        brand: row.brand.trim() || null,
        discount: row.discount === "" ? 0 : Number(row.discount),
        gst_percent: row.gst_percent === "" ? 0 : Number(row.gst_percent),
      })),
    };

    setSaving(true);
    try {
      const saved = await purchasesApi.create(payload);
      setMessage(
        `Purchase saved for ${saved.supplier_name || "supplier"} (Bill Total: ${formatINR(saved.bill_total)}).`
      );
      setHeader(createInitialHeader());
      setItems([createEmptyItem()]);
      const updated = await purchasesApi.list();
      setRecentPurchases(updated.slice(0, 10));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Purchases</h2>
        <p className="text-sm text-slate-600">
          Log supplier bills with item-wise quantities, discounts, and GST.
        </p>
      </div>

      {message && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {message}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        {/* Bill Header */}
        <div className="space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Bill Header</h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-sm font-medium text-slate-700">
                  Supplier <span className="text-red-500">*</span>
                </label>
                <Link
                  to="/suppliers"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                >
                  + Manage suppliers
                </Link>
              </div>
              <select
                name="supplier_id"
                value={header.supplier_id}
                onChange={handleHeaderChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Select supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.city ? ` (${s.city})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Purchase date <span className="text-red-500">*</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setHeader((prev) => ({ ...prev, purchase_date: todayStr }))
                  }
                  className={`rounded-md border px-2.5 py-2 text-xs font-medium ${
                    header.purchase_date === todayStr
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-300 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setHeader((prev) => ({ ...prev, purchase_date: yesterdayStr }))
                  }
                  className={`rounded-md border px-2.5 py-2 text-xs font-medium ${
                    header.purchase_date === yesterdayStr
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-300 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Yesterday
                </button>
                <input
                  type="date"
                  name="purchase_date"
                  max={todayStr}
                  value={header.purchase_date}
                  onChange={handleHeaderChange}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Bill / Invoice no.
              </label>
              <input
                type="text"
                name="bill_no"
                value={header.bill_no}
                onChange={handleHeaderChange}
                placeholder="e.g. INV-101"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Payment status <span className="text-red-500">*</span>
              </label>
              <select
                name="payment_status"
                value={header.payment_status}
                onChange={handleHeaderChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="credit">Credit</option>
              </select>
            </div>

            {header.payment_status === "partial" && (
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Amount paid now (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  name="amount_paid"
                  min="0"
                  step="0.01"
                  value={header.amount_paid}
                  onChange={handleHeaderChange}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Payment mode
              </label>
              <select
                name="payment_mode"
                value={header.payment_mode}
                onChange={handleHeaderChange}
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
                Transport / delivery (₹)
              </label>
              <input
                type="number"
                name="transport_charge"
                min="0"
                step="0.01"
                value={header.transport_charge}
                onChange={handleHeaderChange}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Notes
              </label>
              <input
                type="text"
                name="notes"
                value={header.notes}
                onChange={handleHeaderChange}
                placeholder="Optional notes about this bill"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Items Section */}
        <div className="space-y-4 border-t border-slate-200 pt-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Items ({items.length})
            </h3>
            <button
              type="button"
              onClick={addItemRow}
              className="rounded-lg border border-indigo-600 px-3 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50"
            >
              + Add item
            </button>
          </div>

          <div className="space-y-4">
            {items.map((item, idx) => {
              const lineTotal = computeLineTotal(item);
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Item #{idx + 1}
                    </span>
                    <div className="flex items-center gap-4">
                      <span className="text-sm font-semibold text-slate-900">
                        Line Total: {formatINR(lineTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        disabled={items.length <= 1}
                        className="text-xs font-medium text-red-600 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    <div className="col-span-2 sm:col-span-2 lg:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Item name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={item.item_name}
                        onChange={(e) =>
                          handleItemChange(idx, "item_name", e.target.value)
                        }
                        placeholder="e.g. Cotton Shirt"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Category
                      </label>
                      <select
                        value={item.category}
                        onChange={(e) =>
                          handleItemChange(idx, "category", e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">Select...</option>
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c.charAt(0).toUpperCase() + c.slice(1)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Quantity <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.quantity}
                        onChange={(e) =>
                          handleItemChange(idx, "quantity", e.target.value)
                        }
                        placeholder="0"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Unit <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={item.unit}
                        onChange={(e) =>
                          handleItemChange(idx, "unit", e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      >
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Price / unit (₹) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.price_per_unit}
                        onChange={(e) =>
                          handleItemChange(idx, "price_per_unit", e.target.value)
                        }
                        placeholder="0.00"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Discount (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.discount}
                        onChange={(e) =>
                          handleItemChange(idx, "discount", e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        GST %
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.gst_percent}
                        onChange={(e) =>
                          handleItemChange(idx, "gst_percent", e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Size
                      </label>
                      <input
                        type="text"
                        value={item.size}
                        onChange={(e) =>
                          handleItemChange(idx, "size", e.target.value)
                        }
                        placeholder="e.g. M-XL"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Colour
                      </label>
                      <input
                        type="text"
                        value={item.colour}
                        onChange={(e) =>
                          handleItemChange(idx, "colour", e.target.value)
                        }
                        placeholder="e.g. Indigo"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div className="col-span-2 sm:col-span-1">
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Brand
                      </label>
                      <input
                        type="text"
                        value={item.brand}
                        onChange={(e) =>
                          handleItemChange(idx, "brand", e.target.value)
                        }
                        placeholder="Optional"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Summary & Submit */}
        <div className="flex flex-col gap-4 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <div className="text-xs text-slate-500">
              Items: {formatINR(itemsTotal)} + Transport: {formatINR(transportNum)}
            </div>
            <div className="text-xl font-bold text-slate-900">
              Bill Total: {formatINR(billTotal)}
            </div>
            <div className="text-xs text-slate-500">
              {header.payment_status === "paid" &&
                `Amount paid will be saved as ${formatINR(billTotal)}.`}
              {header.payment_status === "credit" &&
                "Amount paid will be saved as ₹0 (full credit)."}
              {header.payment_status === "partial" &&
                `Amount paid now: ${formatINR(header.amount_paid || 0)}.`}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Purchase"}
          </button>
        </div>
      </form>

      {/* Last 10 Purchases */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-base font-semibold text-slate-900">
            Recent Purchases (Last 10)
          </h3>
        </div>

        {loadingList ? (
          <div className="p-6 text-sm text-slate-500">Loading purchases...</div>
        ) : recentPurchases.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No purchases recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Bill No</th>
                  <th className="px-4 py-3 text-right">Bill Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentPurchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {p.purchase_date}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {p.supplier_name || `Supplier #${p.supplier_id}`}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.bill_no || "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatINR(p.bill_total)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          STATUS_BADGE[p.payment_status] ||
                          "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {p.payment_status}
                      </span>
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
