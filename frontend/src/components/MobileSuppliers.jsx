import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { Keyboard } from "@capacitor/keyboard";
import { ArrowLeft, MessageCircle, Pencil, Phone, Plus, Search, Trash2, X } from "lucide-react";
import { dashboardApi, purchasesApi, suppliersApi } from "../api/client";
import { queryKeys } from "../queryKeys";
import { formatMoney } from "../utils/format";
import MobileLedgerFormSheet from "./MobileLedgerFormSheet";
import PurchaseForm from "./PurchaseForm";

const EMPTY_FORM = {
  name: "",
  phone: "",
  city: "",
  gstin: "",
  usual_items: "",
  opening_balance: "0",
};

const STATUS_BADGE = {
  paid: "bg-emerald-100 text-emerald-800",
  partial: "bg-amber-100 text-amber-800",
  credit: "bg-rose-100 text-rose-800",
};

function shortDate(value) {
  if (!value) return "";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function formatWhatsAppUrl(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}`;
}

function formatTelUrl(phone) {
  const cleaned = String(phone || "").replace(/[^\d+]/g, "");
  return cleaned ? `tel:${cleaned}` : null;
}

function SupplierFormSheet({ supplier, onClose, onSaved }) {
  const editing = Boolean(supplier);
  const [form, setForm] = useState(() =>
    supplier
      ? {
          name: supplier.name || "",
          phone: supplier.phone || "",
          city: supplier.city || "",
          gstin: supplier.gstin || "",
          usual_items: supplier.usual_items || "",
          opening_balance: String(supplier.opening_balance ?? 0),
        }
      : EMPTY_FORM
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const contentRef = useRef(null);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      let active = true;
      const listeners = [];
      const addListener = (name, callback) => {
        Keyboard.addListener(name, callback).then((listener) => {
          if (active) listeners.push(listener);
          else listener.remove();
        });
      };
      addListener("keyboardWillShow", ({ keyboardHeight }) => setKeyboardInset(keyboardHeight));
      addListener("keyboardDidShow", ({ keyboardHeight }) => setKeyboardInset(keyboardHeight));
      addListener("keyboardWillHide", () => setKeyboardInset(0));
      addListener("keyboardDidHide", () => setKeyboardInset(0));
      return () => {
        active = false;
        listeners.forEach((listener) => listener.remove());
      };
    }

    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const updateInset = () =>
      setKeyboardInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    updateInset();
    viewport.addEventListener("resize", updateInset);
    viewport.addEventListener("scroll", updateInset);
    return () => {
      viewport.removeEventListener("resize", updateInset);
      viewport.removeEventListener("scroll", updateInset);
    };
  }, []);

  useEffect(() => {
    const container = contentRef.current;
    if (!container) return undefined;
    const scrollFocusedInput = (event) => {
      if (event.target.matches("input, textarea, select")) {
        window.setTimeout(() => event.target.scrollIntoView({ block: "center", behavior: "smooth" }), 120);
      }
    };
    container.addEventListener("focusin", scrollFocusedInput);
    return () => container.removeEventListener("focusin", scrollFocusedInput);
  }, []);

  function requestClose() {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }

  useEffect(() => {
    const handleBack = () => requestClose();
    window.addEventListener("ledger:back-button", handleBack);
    return () => window.removeEventListener("ledger:back-button", handleBack);
  });

  function handleChange(e) {
    const { name, value } = e.target;
    setDirty(true);
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Supplier name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      city: form.city.trim() || null,
      gstin: form.gstin.trim() || null,
      usual_items: form.usual_items.trim() || null,
      opening_balance: form.opening_balance === "" ? 0 : Number(form.opening_balance),
    };
    try {
      const saved = editing
        ? await suppliersApi.update(supplier.id, payload)
        : await suppliersApi.create(payload);
      setDirty(false);
      onSaved(saved, editing);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const ready = Boolean(form.name.trim());

  return (
    <div
      data-native-modal
      className="fixed inset-0 z-[60] flex flex-col bg-slate-50 md:hidden"
      style={{ height: "100dvh", paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <header className="flex min-h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
        <h2 className="min-w-0 truncate text-xl font-semibold text-slate-900">
          {editing ? "Edit supplier" : "Add supplier"}
        </h2>
        <button
          type="button"
          aria-label="Close form"
          onClick={requestClose}
          className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600"
        >
          <X aria-hidden="true" size={22} />
        </button>
      </header>

      <main ref={contentRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-36 pt-4">
        {error && (
          <div role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
            {error}
          </div>
        )}

        <form id="mobile-supplier-form" onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="sup-name" className="mb-1 block text-xs font-medium text-slate-700">
              Name <span className="text-rose-600">*</span>
            </label>
            <input
              id="sup-name"
              type="text"
              name="name"
              required
              value={form.name}
              onChange={handleChange}
              placeholder="e.g. Ravi Traders"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sup-phone" className="mb-1 block text-xs font-medium text-slate-700">
              Phone
            </label>
            <input
              id="sup-phone"
              type="tel"
              inputMode="tel"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              placeholder="e.g. 9876543210"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sup-city" className="mb-1 block text-xs font-medium text-slate-700">
              City / Area
            </label>
            <input
              id="sup-city"
              type="text"
              name="city"
              value={form.city}
              onChange={handleChange}
              placeholder="e.g. Surat"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sup-gstin" className="mb-1 block text-xs font-medium text-slate-700">
              GSTIN
            </label>
            <input
              id="sup-gstin"
              type="text"
              name="gstin"
              value={form.gstin}
              onChange={handleChange}
              placeholder="e.g. 24AABCM1234F1Z5"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sup-usual" className="mb-1 block text-xs font-medium text-slate-700">
              Usual items
            </label>
            <input
              id="sup-usual"
              type="text"
              name="usual_items"
              value={form.usual_items}
              onChange={handleChange}
              placeholder="e.g. Cotton shirts, sarees"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sup-opening" className="mb-1 block text-xs font-medium text-slate-700">
              Opening balance owed (₹)
            </label>
            <input
              id="sup-opening"
              type="number"
              inputMode="decimal"
              name="opening_balance"
              min="0"
              step="0.01"
              value={form.opening_balance}
              onChange={handleChange}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </form>
      </main>

      <footer
        className="fixed inset-x-0 z-[61] border-t border-slate-200 bg-white px-4 pt-2"
        style={{
          bottom: keyboardInset,
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 8px)",
        }}
      >
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={requestClose}
            className="col-span-1 min-h-11 rounded-xl border border-slate-300 px-2 text-sm font-medium text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="mobile-supplier-form"
            disabled={!ready || saving}
            className="col-span-2 min-h-11 w-full rounded-xl bg-indigo-600 px-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving…" : editing ? "Save changes" : "Save"}
          </button>
        </div>
      </footer>

      {confirmDiscard && (
        <div
          className="fixed inset-0 z-[70] flex items-end bg-slate-950/40"
          onClick={() => setConfirmDiscard(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Discard changes"
            className="w-full rounded-t-2xl bg-white px-4 pb-6 pt-4"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900">Discard changes?</h3>
            <p className="mt-2 text-sm text-slate-600">Your unsaved changes will be lost.</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="min-h-11 rounded-xl border border-slate-300 text-sm font-medium text-slate-700"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-xl bg-rose-600 text-sm font-semibold text-white"
              >
                Discard
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function SupplierDetailScreen({
  supplier,
  dueInfo,
  allSuppliers,
  onClose,
  onEdit,
  onDeleted,
  onPurchaseSaved,
}) {
  const purchasesQuery = useQuery({
    queryKey: queryKeys.purchasesBySupplier(supplier.id),
    queryFn: () => purchasesApi.list({ supplier_id: supplier.id, limit: 10 }),
  });
  const recentPurchases = purchasesQuery.data || [];

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const [editPurchase, setEditPurchase] = useState(null);
  const [mobileStatus, setMobileStatus] = useState({
    ready: false,
    reason: "Complete required fields.",
    billTotal: "",
    saving: false,
  });

  useEffect(() => {
    // Only handle back button when no nested sheet/dialog is open above this screen.
    if (confirmDelete || editPurchase) return undefined;
    const handleBack = () => onClose();
    window.addEventListener("ledger:back-button", handleBack);
    return () => window.removeEventListener("ledger:back-button", handleBack);
  }, [confirmDelete, editPurchase, onClose]);

  const telUrl = formatTelUrl(supplier.phone);
  const waUrl = formatWhatsAppUrl(supplier.phone);
  const amountDue = Number(dueInfo?.amount_due ?? supplier.opening_balance ?? 0);

  async function handleDeleteSupplier() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await suppliersApi.remove(supplier.id);
      setConfirmDelete(false);
      onDeleted(supplier);
    } catch (err) {
      setDeleteError(err.message || "Couldn’t delete this supplier.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeletePurchase() {
    if (!editPurchase) return;
    await purchasesApi.remove(editPurchase.id);
    setEditPurchase(null);
    onPurchaseSaved("Purchase deleted.");
  }

  return (
    <div
      data-native-modal
      className="fixed inset-0 z-[55] flex flex-col bg-slate-50 md:hidden"
      style={{
        height: "100dvh",
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <header className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-2">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to suppliers"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-700"
          >
            <ArrowLeft aria-hidden="true" size={20} />
          </button>
          <h2 className="min-w-0 truncate text-xl font-semibold text-slate-900">
            {supplier.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setDeleteError(null);
            setConfirmDelete(true);
          }}
          aria-label={`Delete ${supplier.name}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-rose-700"
        >
          <Trash2 aria-hidden="true" size={20} />
        </button>
      </header>

      <main className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {/* 3 quick action buttons */}
        <div className="grid grid-cols-3 gap-2">
          {telUrl ? (
            <a
              href={telUrl}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
            >
              <Phone aria-hidden="true" size={16} className="text-indigo-600" />
              Call
            </a>
          ) : (
            <span
              aria-disabled="true"
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-400"
            >
              <Phone aria-hidden="true" size={16} />
              Call
            </span>
          )}

          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
            >
              <MessageCircle aria-hidden="true" size={16} className="text-emerald-600" />
              WhatsApp
            </a>
          ) : (
            <span
              aria-disabled="true"
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-400"
            >
              <MessageCircle aria-hidden="true" size={16} />
              WhatsApp
            </span>
          )}

          <button
            type="button"
            onClick={onEdit}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
          >
            <Pencil aria-hidden="true" size={16} className="text-indigo-600" />
            Edit
          </button>
        </div>

        {/* You owe card */}
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">You owe</p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              amountDue > 0 ? "text-rose-700" : "text-slate-500"
            }`}
          >
            {amountDue > 0 ? formatMoney(amountDue) : "Settled"}
          </p>
          {dueInfo && (
            <p className="mt-1 text-xs text-slate-500">
              Billed {formatMoney(dueInfo.total_billed)} · Paid {formatMoney(dueInfo.total_paid)}
            </p>
          )}
        </section>

        {/* Info card */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
          <h3 className="text-base font-semibold text-slate-900">Details</h3>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Phone</dt>
              <dd className="font-medium text-slate-900">{supplier.phone || "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">City</dt>
              <dd className="font-medium text-slate-900">{supplier.city || "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">GSTIN</dt>
              <dd className="font-medium text-slate-900">{supplier.gstin || "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="shrink-0 text-slate-500">Usual items</dt>
              <dd className="text-right font-medium text-slate-900">{supplier.usual_items || "—"}</dd>
            </div>
          </dl>
        </section>

        {/* Recent purchases */}
        <section className="space-y-2">
          <h3 className="px-1 text-base font-semibold text-slate-900">Recent purchases</h3>
          {purchasesQuery.isError ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              Couldn’t load purchases.{" "}
              <button
                type="button"
                onClick={() => purchasesQuery.refetch()}
                className="min-h-11 font-semibold underline"
              >
                Retry
              </button>
            </div>
          ) : purchasesQuery.isPending ? (
            <div className="space-y-2" role="status" aria-label="Loading supplier purchases">
              {[1, 2].map((n) => (
                <div key={n} className="h-18 animate-pulse rounded-xl bg-slate-200" />
              ))}
            </div>
          ) : recentPurchases.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
              No purchases from this supplier yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentPurchases.map((purchase) => (
                <button
                  key={purchase.id}
                  type="button"
                  onClick={() => {
                    setMobileStatus({
                      ready: false,
                      reason: "Complete required fields.",
                      billTotal: "",
                      saving: false,
                    });
                    setEditPurchase(purchase);
                  }}
                  className="flex min-h-[72px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {shortDate(purchase.purchase_date)}
                      {purchase.bill_no ? ` · Bill #${purchase.bill_no}` : ""}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {(purchase.items || []).length} items
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums text-slate-900">
                      {formatMoney(purchase.bill_total)}
                    </span>
                    <span
                      className={`mt-1 inline-flex min-h-6 items-center rounded-full px-2 text-xs font-medium capitalize ${
                        STATUS_BADGE[purchase.payment_status] || "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {purchase.payment_status}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Delete confirm bottom sheet */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-[70] flex items-end bg-slate-950/40"
          onClick={() => setConfirmDelete(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Delete supplier"
            className="w-full rounded-t-2xl bg-white px-4 pb-6 pt-4"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900">
              Delete {supplier.name}?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Suppliers with existing purchases cannot be deleted.
            </p>
            {deleteError && (
              <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {deleteError}
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-11 rounded-xl border border-slate-300 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteSupplier}
                className="min-h-11 rounded-xl bg-rose-600 text-sm font-semibold text-white disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Edit purchase sheet */}
      {editPurchase && (
        <MobileLedgerFormSheet
          title="Edit purchase"
          editing
          formId="mobile-supplier-purchase-form"
          mobileStatus={mobileStatus}
          onMobileStatusChange={setMobileStatus}
          onClose={() => setEditPurchase(null)}
          onDelete={handleDeletePurchase}
          onSaved={(saved) => {
            setEditPurchase(null);
            onPurchaseSaved(`Purchase updated · ${formatMoney(saved.bill_total)}.`);
          }}
        >
          {({ onSaved, onMobileStatusChange, formId }) => (
            <PurchaseForm
              key={editPurchase.id}
              suppliers={allSuppliers}
              initialData={editPurchase}
              source={editPurchase.source || "form"}
              mobileReview
              mobilePage
              formId={formId}
              onMobileStatusChange={onMobileStatusChange}
              onSaved={onSaved}
            />
          )}
        </MobileLedgerFormSheet>
      )}
    </div>
  );
}

export default function MobileSuppliers({
  suppliers,
  loading,
  error,
  onRetry,
}) {
  const duesQuery = useQuery({
    queryKey: queryKeys.dashboard.supplierDues({}),
    queryFn: () => dashboardApi.supplierDues({}),
  });

  const duesById = useMemo(() => {
    const map = new Map();
    for (const row of duesQuery.data || []) {
      map.set(row.supplier_id, row);
    }
    return map;
  }, [duesQuery.data]);

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("name"); // "name" | "owed"
  const [selectedSupplierId, setSelectedSupplierId] = useState(null);
  const [formSupplier, setFormSupplier] = useState(undefined); // undefined = closed, null = add, object = edit
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === selectedSupplierId) || null,
    [suppliers, selectedSupplierId]
  );

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = suppliers.filter((s) => {
      if (!q) return true;
      return [s.name, s.city, s.phone, s.usual_items]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === "owed") {
        const dueA = Number(duesById.get(a.id)?.amount_due ?? a.opening_balance ?? 0);
        const dueB = Number(duesById.get(b.id)?.amount_due ?? b.opening_balance ?? 0);
        if (dueB !== dueA) return dueB - dueA;
      }
      return (a.name || "").localeCompare(b.name || "");
    });
  }, [suppliers, search, sortBy, duesById]);

  return (
    <section className="space-y-3 md:hidden">
      {toast && (
        <div
          role="status"
          className="fixed left-4 right-4 z-[70] rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-sm"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}
        >
          {toast}
        </div>
      )}

      {/* Search + Add */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            size={18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search suppliers…"
            aria-label="Search suppliers"
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setFormSupplier(null)}
          className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white"
        >
          <Plus aria-hidden="true" size={18} />
          Add
        </button>
      </div>

      {/* Sort chips */}
      <div className="mobile-period-chips flex gap-2 overflow-x-auto">
        {[
          { value: "name", label: "Name" },
          { value: "owed", label: "Amount owed" },
        ].map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={sortBy === value}
            onClick={() => setSortBy(value)}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium ${
              sortBy === value
                ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* List */}
      {error && !suppliers.length ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Couldn’t load suppliers.{" "}
          <button type="button" onClick={onRetry} className="min-h-11 font-semibold underline">
            Retry
          </button>
        </div>
      ) : loading && !suppliers.length ? (
        <div className="space-y-3" role="status" aria-label="Loading suppliers">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-18 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      ) : filteredSuppliers.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <p className="text-sm text-slate-600">
            {search.trim() ? "No suppliers match your search." : "No suppliers yet."}
          </p>
          {search.trim() ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="mt-2 min-h-11 px-4 text-sm font-semibold text-indigo-700"
            >
              Clear search
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setFormSupplier(null)}
              className="mt-3 min-h-11 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white"
            >
              Add supplier
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSuppliers.map((supplier) => {
            const due = Number(
              duesById.get(supplier.id)?.amount_due ?? supplier.opening_balance ?? 0
            );
            const subline = [supplier.city, supplier.phone].filter(Boolean).join(" · ");

            return (
              <button
                key={supplier.id}
                type="button"
                onClick={() => setSelectedSupplierId(supplier.id)}
                className="flex min-h-[72px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900">
                    {supplier.name}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {subline || "No phone or city"}
                  </span>
                </span>
                <span
                  className={`shrink-0 text-right text-sm font-semibold tabular-nums ${
                    due > 0 ? "text-rose-700" : "text-slate-500"
                  }`}
                >
                  {due > 0 ? formatMoney(due) : "Settled"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Supplier detail screen */}
      {selectedSupplier && (
        <SupplierDetailScreen
          supplier={selectedSupplier}
          dueInfo={duesById.get(selectedSupplier.id)}
          allSuppliers={suppliers}
          onClose={() => setSelectedSupplierId(null)}
          onEdit={() => setFormSupplier(selectedSupplier)}
          onDeleted={(deleted) => {
            setSelectedSupplierId(null);
            setToast(`Deleted "${deleted.name}".`);
          }}
          onPurchaseSaved={(msg) => setToast(msg)}
        />
      )}

      {/* Add / Edit supplier form sheet */}
      {formSupplier !== undefined && (
        <SupplierFormSheet
          supplier={formSupplier}
          onClose={() => setFormSupplier(undefined)}
          onSaved={(saved, wasEditing) => {
            setFormSupplier(undefined);
            setToast(wasEditing ? `Updated "${saved.name}".` : `Added "${saved.name}".`);
          }}
        />
      )}
    </section>
  );
}
