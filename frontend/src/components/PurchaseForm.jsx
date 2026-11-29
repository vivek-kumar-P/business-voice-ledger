import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { purchasesApi, suppliersApi } from "../api/client";
import AlertBanner from "./AlertBanner";
import DateQuickPicker from "./DateQuickPicker";
import { formatINR, getTodayStr } from "../utils/format";

const CATEGORIES = [
  "shirt",
  "saree",
  "kurti",
  "kurta",
  "t-shirt",
  "fabric",
  "jeans",
  "leggings",
  "dupatta",
  "trouser",
  "other",
];
const UNITS = ["pieces", "meters", "dozen", "bundle"];
const PAYMENT_MODES = ["cash", "upi", "bank", "cheque"];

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

function mapInitialHeader(data) {
  if (!data) return createInitialHeader();
  return {
    supplier_id: data.supplier_id ? String(data.supplier_id) : "",
    purchase_date: data.purchase_date || getTodayStr(),
    bill_no: data.bill_no || "",
    payment_status: data.payment_status || "paid",
    amount_paid:
      data.amount_paid !== null && data.amount_paid !== undefined
        ? String(data.amount_paid)
        : "",
    payment_mode: data.payment_mode || "",
    transport_charge:
      data.transport_charge !== null && data.transport_charge !== undefined
        ? String(data.transport_charge)
        : "0",
    notes: data.notes || "",
  };
}

function mapInitialItems(data) {
  if (!data?.items || data.items.length === 0) return [createEmptyItem()];
  return data.items.map((item) => ({
    item_name: item.item_name || "",
    category: item.category || "",
    quantity:
      item.quantity !== null && item.quantity !== undefined
        ? String(item.quantity)
        : "",
    unit: item.unit || "pieces",
    price_per_unit:
      item.price_per_unit !== null && item.price_per_unit !== undefined
        ? String(item.price_per_unit)
        : "",
    size: item.size || "",
    colour: item.colour || "",
    brand: item.brand || "",
    discount:
      item.discount !== null && item.discount !== undefined
        ? String(item.discount)
        : "0",
    gst_percent:
      item.gst_percent !== null && item.gst_percent !== undefined
        ? String(item.gst_percent)
        : "0",
  }));
}

export function computeLineTotal(item) {
  const qty = Number(item.quantity || 0);
  const price = Number(item.price_per_unit || 0);
  const discount = Number(item.discount || 0);
  const gst = Number(item.gst_percent || 0);
  const total = (qty * price - discount) * (1 + gst / 100);
  return Math.round(total * 100) / 100;
}

export default function PurchaseForm({
  suppliers = [],
  onSupplierCreated,
  initialData = null,
  missingFields = [],
  source = "form",
  onSaved,
  onCancel,
  submitLabel = "Save Purchase",
}) {
  const [header, setHeader] = useState(() => mapInitialHeader(initialData));
  const [items, setItems] = useState(() => mapInitialItems(initialData));
  const [saving, setSaving] = useState(false);
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setHeader(mapInitialHeader(initialData));
    setItems(mapInitialItems(initialData));
    setError(null);
  }, [initialData]);

  const todayStr = getTodayStr();
  const itemsTotal = items.reduce((sum, item) => sum + computeLineTotal(item), 0);
  const transportNum = Number(header.transport_charge || 0);
  const billTotal = Math.round((itemsTotal + transportNum) * 100) / 100;

  const missingSet = new Set(missingFields || []);
  const highlightClass = (field, currentVal) => {
    const empty = currentVal === "" || currentVal === null || currentVal === undefined;
    return missingSet.has(field) && empty
      ? "border-rose-500 ring-1 ring-rose-300 bg-rose-50/40"
      : "border-slate-300";
  };

  const suggestions = initialData?.supplier_suggestions || [];
  const suggestionIds = new Set(suggestions.map((s) => s.id));
  const remainingSuppliers = suppliers.filter((s) => !suggestionIds.has(s.id));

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

  async function handleAddNewSupplier() {
    const name = initialData?.supplier_name?.trim();
    if (!name) return;
    setError(null);
    setAddingSupplier(true);
    try {
      const created = await suppliersApi.create({ name });
      if (onSupplierCreated) {
        onSupplierCreated(created);
      }
      setHeader((prev) => ({ ...prev, supplier_id: String(created.id) }));
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingSupplier(false);
    }
  }

  function validateForm() {
    if (!header.supplier_id) return "Please select a supplier.";
    if (!header.purchase_date) return "Please select a purchase date.";
    if (header.purchase_date > todayStr) return "Purchase date cannot be in the future.";
    const transport = header.transport_charge === "" ? 0 : Number(header.transport_charge);
    if (Number.isNaN(transport) || transport < 0) return "Transport charge cannot be negative.";
    if (items.length === 0) return "Please add at least 1 item.";

    for (let i = 0; i < items.length; i += 1) {
      const row = items[i];
      const rowNum = i + 1;
      if (!row.item_name.trim()) return `Item #${rowNum}: Item name is required.`;
      if (!row.unit) return `Item #${rowNum}: Unit is required.`;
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
      if (Number.isNaN(gst) || gst < 0) return `Item #${rowNum}: GST % cannot be negative.`;
    }

    if (header.payment_status === "partial") {
      if (header.amount_paid === "") {
        return "Amount paid is required when payment status is partial.";
      }
      const paid = Number(header.amount_paid);
      if (Number.isNaN(paid) || paid < 0) return "Amount paid cannot be negative.";
      if (paid > billTotal) {
        return `Amount paid (${formatINR(paid)}) cannot exceed bill total (${formatINR(billTotal)}).`;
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
      transport_charge: header.transport_charge === "" ? 0 : Number(header.transport_charge),
      notes: header.notes.trim() || null,
      source,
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
      if (!initialData) {
        setHeader(createInitialHeader());
        setItems([createEmptyItem()]);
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
      className="space-y-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
    >
      <AlertBanner type="error">{error}</AlertBanner>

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
              className={`w-full rounded-lg border bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
                "supplier_id",
                header.supplier_id
              )}`}
            >
              <option value="">Select supplier...</option>
              {suggestions.length > 0 ? (
                <>
                  <optgroup label="Suggested matches">
                    {suggestions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="All suppliers">
                    {remainingSuppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.city ? ` (${s.city})` : ""}
                      </option>
                    ))}
                  </optgroup>
                </>
              ) : (
                suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.city ? ` (${s.city})` : ""}
                  </option>
                ))
              )}
            </select>

            {initialData?.new_supplier && initialData?.supplier_name && !header.supplier_id && (
              <button
                type="button"
                onClick={handleAddNewSupplier}
                disabled={addingSupplier}
                className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                {addingSupplier
                  ? "Adding supplier..."
                  : `+ Add "${initialData.supplier_name}" as new supplier`}
              </button>
            )}
          </div>

          <DateQuickPicker
            label="Purchase date"
            name="purchase_date"
            value={header.purchase_date}
            onChange={handleHeaderChange}
            required
          />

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
              className={`w-full rounded-lg border bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
                "payment_status",
                header.payment_status
              )}`}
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
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
                  "amount_paid",
                  header.amount_paid
                )}`}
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
            const catOptions =
              item.category && !CATEGORIES.includes(item.category)
                ? [item.category, ...CATEGORIES]
                : CATEGORIES;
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
                      className={`w-full rounded-lg border bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
                        `items.${idx}.item_name`,
                        item.item_name
                      )}`}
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
                      {catOptions.map((c) => (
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
                      className={`w-full rounded-lg border bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
                        `items.${idx}.quantity`,
                        item.quantity
                      )}`}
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
                      className={`w-full rounded-lg border bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
                        `items.${idx}.unit`,
                        item.unit
                      )}`}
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
                      className={`w-full rounded-lg border bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none ${highlightClass(
                        `items.${idx}.price_per_unit`,
                        item.price_per_unit
                      )}`}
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
        <div className="flex flex-wrap gap-6 text-sm">
          <div>
            <span className="text-slate-500">Items total: </span>
            <span className="font-semibold text-slate-900">
              {formatINR(itemsTotal)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Transport: </span>
            <span className="font-semibold text-slate-900">
              {formatINR(transportNum)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Bill total: </span>
            <span className="text-lg font-bold text-indigo-700">
              {formatINR(billTotal)}
            </span>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row">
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
        </div>
      </div>
    </form>
  );
}
