import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { purchasesApi, suppliersApi } from "../api/client";
import AlertBanner from "./AlertBanner";
import DateQuickPicker from "./DateQuickPicker";
import { formatINR, formatMoney, getTodayStr } from "../utils/format";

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
  mobileReview = false,
  mobilePage = false,
  formId = "voice-review-form",
  supplierLoadError,
  onRetrySuppliers,
  onMobileStatusChange,
}) {
  const [header, setHeader] = useState(() => mapInitialHeader(initialData));
  const [items, setItems] = useState(() => mapInitialItems(initialData));
  const [saving, setSaving] = useState(false);
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState("");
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
  const formatFormMoney = mobileReview ? formatMoney : formatINR;
  const highlightClass = (field, currentVal) => {
    const empty = currentVal === "" || currentVal === null || currentVal === undefined;
    return missingSet.has(field) && empty
      ? "border-rose-500 ring-1 ring-rose-300 bg-rose-50/40"
      : "border-slate-300";
  };

  const suggestions = initialData?.supplier_suggestions || [];
  const suggestionIds = new Set(suggestions.map((s) => s.id));
  const remainingSuppliers = suppliers.filter((s) => !suggestionIds.has(s.id));
  const selectedSupplier = suppliers.find((supplier) => String(supplier.id) === header.supplier_id);
  const query = supplierSearch.trim().toLowerCase();
  const matchingSuggestions = suggestions
    .map((suggestion) => suppliers.find((supplier) => supplier.id === suggestion.id) || suggestion)
    .filter((supplier) => supplier.name.toLowerCase().includes(query));
  const matchingRemaining = remainingSuppliers.filter((supplier) => supplier.name.toLowerCase().includes(query));
  const mobileReason = !header.supplier_id
    ? "Choose a supplier to save."
    : !header.purchase_date
      ? "Choose a purchase date to save."
      : items.some((item) => !item.item_name.trim() || item.quantity === "" || item.price_per_unit === "")
        ? "Add an item name, quantity and rate."
        : header.payment_status === "partial" && header.amount_paid === ""
          ? "Enter the amount paid to save."
          : "";

  useEffect(() => {
    onMobileStatusChange?.({
      ready: !mobileReason,
      reason: mobileReason,
      billTotal: formatMoney(billTotal),
      saving,
    });
  }, [billTotal, mobileReason, onMobileStatusChange, saving]);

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

  async function handleAddNewSupplier(suggestedName = initialData?.supplier_name) {
    const name = suggestedName?.trim();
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
        return `Amount paid (${formatFormMoney(paid)}) cannot exceed bill total (${formatFormMoney(billTotal)}).`;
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
      const saved = initialData?.id
        ? await purchasesApi.update(initialData.id, payload)
        : await purchasesApi.create(payload);
      if (!initialData?.id) {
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
      id={mobileReview ? formId : undefined}
      className={`mobile-entry-form space-y-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 ${mobilePage ? "mobile-ledger-form" : ""}`}
    >
      <AlertBanner type="error">{error}</AlertBanner>

      {/* Bill Header */}
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Bill Header</h3>

        <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 ${mobilePage ? "mobile-ledger-fields" : ""}`}>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-sm font-medium text-slate-700">
                Supplier <span className="text-red-500">*</span>
              </label>
              {!mobileReview && (
                <Link
                  to="/suppliers"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                >
                  + Manage suppliers
                </Link>
              )}
            </div>
            {mobileReview ? (
              <button
                type="button"
                data-no-dirty
                onClick={() => {
                  setSupplierSearch("");
                  setSupplierPickerOpen(true);
                }}
                className={`min-h-11 w-full rounded-lg border bg-white px-3 text-left text-sm ${highlightClass("supplier_id", header.supplier_id)}`}
              >
                {selectedSupplier?.name || "Choose supplier"}
              </button>
            ) : (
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
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </optgroup>
                    <optgroup label="All suppliers">
                      {remainingSuppliers.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}{s.city ? ` (${s.city})` : ""}</option>
                      ))}
                    </optgroup>
                  </>
                ) : (
                  suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.city ? ` (${s.city})` : ""}</option>)
                )}
              </select>
            )}
            {mobilePage && supplierLoadError && (
              <p role="alert" className="mt-1 text-sm text-rose-700">
                Couldn’t load suppliers.{" "}
                <button type="button" data-no-dirty onClick={onRetrySuppliers} className="font-semibold underline">
                  Retry
                </button>
              </p>
            )}

            {initialData?.new_supplier && initialData?.supplier_name && !header.supplier_id && (
              <button
                type="button"
                onClick={handleAddNewSupplier}
                disabled={addingSupplier}
                className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                {addingSupplier
                  ? "Adding supplier..."
                  : mobileReview
                    ? `+ Add ${initialData.supplier_name} as supplier`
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
            {mobilePage ? (
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                {["paid", "partial", "credit"].map((status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={header.payment_status === status}
                    onClick={() => setHeader((prev) => ({ ...prev, payment_status: status }))}
                    className={`min-h-11 rounded-lg px-2 text-sm font-medium capitalize ${
                      header.payment_status === status ? "bg-indigo-600 text-white" : "text-slate-700"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            ) : (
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
            )}
          </div>

          {header.payment_status === "partial" && (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Amount paid now (₹) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                inputMode={mobileReview ? "decimal" : undefined}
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
            {mobilePage ? (
              <div className="grid grid-cols-4 gap-1">
                {PAYMENT_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={header.payment_mode === mode}
                    onClick={() => setHeader((prev) => ({ ...prev, payment_mode: prev.payment_mode === mode ? "" : mode }))}
                    className={`min-h-11 rounded-lg border px-1 text-xs font-medium ${
                      header.payment_mode === mode ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-300 text-slate-700"
                    }`}
                  >
                    {mode === "upi" ? "UPI" : mode[0].toUpperCase() + mode.slice(1)}
                  </button>
                ))}
              </div>
            ) : (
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
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Transport / delivery (₹)
            </label>
            <input
              type="number"
              inputMode={mobileReview ? "decimal" : undefined}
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
          {!mobileReview && <button
            type="button"
            onClick={addItemRow}
            className="rounded-lg border border-indigo-600 px-3 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50"
          >
            + Add item
          </button>}
        </div>

        <div className="space-y-4">
          {items.map((item, idx) => {
            const lineTotal = computeLineTotal(item);
            const catOptions =
              item.category && !CATEGORIES.includes(item.category)
                ? [item.category, ...CATEGORIES]
                : CATEGORIES;
            return mobileReview ? (
                <div key={idx} className="relative space-y-3 rounded-xl border border-slate-200 bg-white p-3">
                  <button
                    type="button"
                    onClick={() => removeItemRow(idx)}
                    disabled={items.length <= 1}
                    aria-label={`Remove item ${idx + 1}`}
                    className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-lg text-red-600 disabled:opacity-40"
                  >
                    <Trash2 aria-hidden="true" size={18} />
                  </button>
                  <div className="pr-10">
                      <label className="mb-1 block text-xs font-medium text-slate-700">Item name *</label>
                      <input
                        type="text"
                        value={item.item_name}
                        onChange={(e) => handleItemChange(idx, "item_name", e.target.value)}
                        placeholder="e.g. Cotton shirt"
                        className={`min-h-11 w-full rounded-lg border bg-white px-3 text-sm ${highlightClass(`items.${idx}.item_name`, item.item_name)}`}
                      />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block text-xs text-slate-600">Qty
                      <input type="number" inputMode="decimal" min="0" step="0.01" value={item.quantity} onChange={(e) => handleItemChange(idx, "quantity", e.target.value)} className={`mt-1 min-h-11 w-full rounded-lg border bg-white px-2 text-sm ${highlightClass(`items.${idx}.quantity`, item.quantity)}`} />
                    </label>
                    <label className="block text-xs text-slate-600">Unit
                      <select value={item.unit} onChange={(e) => handleItemChange(idx, "unit", e.target.value)} className={`mt-1 min-h-11 w-full rounded-lg border bg-white px-2 text-xs ${highlightClass(`items.${idx}.unit`, item.unit)}`}>
                        {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                      </select>
                    </label>
                    <label className="block text-xs text-slate-600">Rate (₹)
                      <input type="number" inputMode="decimal" min="0" step="0.01" value={item.price_per_unit} onChange={(e) => handleItemChange(idx, "price_per_unit", e.target.value)} className={`mt-1 min-h-11 w-full rounded-lg border bg-white px-2 text-sm ${highlightClass(`items.${idx}.price_per_unit`, item.price_per_unit)}`} />
                    </label>
                  </div>
                  <p className="text-right text-sm font-semibold text-slate-800">Line total: {formatMoney(lineTotal)}</p>
                  <details className="border-t border-slate-100 pt-2">
                    <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-indigo-700">More details</summary>
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <label className="text-xs text-slate-600">Category
                        <select value={item.category} onChange={(e) => handleItemChange(idx, "category", e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm">
                          <option value="">Select…</option>{catOptions.map((category) => <option key={category} value={category}>{category}</option>)}
                        </select>
                      </label>
                      <label className="text-xs text-slate-600">Size
                        <input value={item.size} onChange={(e) => handleItemChange(idx, "size", e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-2 text-sm" />
                      </label>
                      <label className="text-xs text-slate-600">Colour
                        <input value={item.colour} onChange={(e) => handleItemChange(idx, "colour", e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-2 text-sm" />
                      </label>
                      <label className="text-xs text-slate-600">Brand
                        <input value={item.brand} onChange={(e) => handleItemChange(idx, "brand", e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-2 text-sm" />
                      </label>
                      <label className="text-xs text-slate-600">Discount (₹)
                        <input type="number" inputMode="decimal" min="0" step="0.01" value={item.discount} onChange={(e) => handleItemChange(idx, "discount", e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-2 text-sm" />
                      </label>
                      <label className="text-xs text-slate-600">GST %
                        <input type="number" inputMode="decimal" min="0" step="0.01" value={item.gst_percent} onChange={(e) => handleItemChange(idx, "gst_percent", e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-2 text-sm" />
                      </label>
                    </div>
                  </details>
                </div>
              ) : (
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
        {mobileReview && <button type="button" onClick={addItemRow} className="min-h-11 w-full rounded-lg border border-indigo-600 text-sm font-semibold text-indigo-700">+ Add item</button>}
      </div>

      {/* Summary & Submit */}
      {!mobileReview && <div className="flex flex-col gap-4 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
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
      </div>}

      {mobileReview && supplierPickerOpen && (
        <div className="fixed inset-0 z-[80] flex items-end bg-slate-950/40" onClick={() => setSupplierPickerOpen(false)}>
          <section role="dialog" aria-modal="true" aria-label="Choose supplier" className="max-h-[80dvh] w-full overflow-y-auto rounded-t-2xl bg-white px-4 pb-6 pt-3" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }} onClick={(event) => event.stopPropagation()}>
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300" />
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Choose supplier</h3>
              <button type="button" onClick={() => setSupplierPickerOpen(false)} aria-label="Close supplier list" className="min-h-11 min-w-11 text-xl text-slate-500">×</button>
            </div>
            <input data-no-dirty autoFocus type="search" value={supplierSearch} onChange={(event) => setSupplierSearch(event.target.value)} placeholder="Search suppliers" className="mb-3 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm" />
            {mobilePage && supplierSearch.trim() && !suppliers.some((supplier) => supplier.name.toLowerCase() === supplierSearch.trim().toLowerCase()) && (
              <button
                type="button"
                onClick={() => handleAddNewSupplier(supplierSearch)}
                disabled={addingSupplier}
                className="mb-2 min-h-11 w-full rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-left text-sm font-semibold text-indigo-700 disabled:opacity-50"
              >
                {addingSupplier ? "Adding supplier…" : `+ Add ${supplierSearch.trim()} as supplier`}
              </button>
            )}
            {matchingSuggestions.length > 0 && <p className="mb-1 text-xs font-semibold text-slate-500">Suggestions</p>}
            {[...matchingSuggestions, ...matchingRemaining].map((supplier) => (
              <button key={supplier.id} type="button" onClick={() => { setHeader((previous) => ({ ...previous, supplier_id: String(supplier.id) })); setSupplierPickerOpen(false); }} className="min-h-12 w-full border-b border-slate-100 text-left text-sm text-slate-800">
                {supplier.name}{supplier.city ? ` · ${supplier.city}` : ""}
              </button>
            ))}
            {matchingSuggestions.length + matchingRemaining.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No suppliers found.</p>}
          </section>
        </div>
      )}
    </form>
  );
}
