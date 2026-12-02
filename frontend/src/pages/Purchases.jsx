import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { purchasesApi, suppliersApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import MobileLedgerFormSheet from "../components/MobileLedgerFormSheet";
import MobileLedgerList from "../components/MobileLedgerList";
import PurchaseForm from "../components/PurchaseForm";
import { queryKeys } from "../queryKeys";
import { formatINR, formatMoney } from "../utils/format";

const STATUS_BADGE = {
  paid: "bg-emerald-100 text-emerald-800",
  partial: "bg-amber-100 text-amber-800",
  credit: "bg-rose-100 text-rose-800",
};

function shortDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export default function Purchases() {
  const location = useLocation();
  const navigate = useNavigate();
  const suppliersQuery = useQuery({ queryKey: queryKeys.suppliers, queryFn: suppliersApi.list });
  const purchasesQuery = useQuery({ queryKey: queryKeys.purchases, queryFn: purchasesApi.list });
  const suppliers = suppliersQuery.data || [];
  const purchases = purchasesQuery.data || [];
  const recentPurchases = purchases.slice(0, 10);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [mobileEntry, setMobileEntry] = useState(undefined);
  const [mobileStatus, setMobileStatus] = useState({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });

  useEffect(() => {
    if (!message) return undefined;
    const timeout = window.setTimeout(() => setMessage(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [message]);

  useEffect(() => {
    if (!location.state?.openNew) return;
    setMobileStatus({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });
    setMobileEntry(null);
    navigate("/purchases", { replace: true, state: {} });
  }, [location.state, navigate]);

  function handleSaved(saved, saveAnother) {
    setError(null);
    setMessage(`Purchase saved · ${formatMoney(saved.bill_total)}.`);
    if (!saveAnother) setMobileEntry(undefined);
  }

  async function handleDelete() {
    await purchasesApi.remove(mobileEntry.id);
    setMobileEntry(undefined);
    setMessage("Purchase deleted.");
  }

  return (
    <div className="space-y-6">
      <div className="hidden md:block">
        <h2 className="text-2xl font-bold text-slate-900">Purchases</h2>
        <p className="text-sm text-slate-600">
          Log supplier bills with item-wise quantities, discounts, and GST.
        </p>
      </div>

      <div className="hidden md:block">
        <AlertBanner type="success">{message}</AlertBanner>
        <AlertBanner type="error">{error || purchasesQuery.error?.message || suppliersQuery.error?.message}</AlertBanner>
      </div>

      <div className="hidden md:block">
        <PurchaseForm suppliers={suppliers} source="form" onSaved={(saved) => {
          setError(null);
          setMessage(`Purchase saved for ${saved.supplier_name || "supplier"} (Bill Total: ${formatINR(saved.bill_total)}).`);
        }} />
      </div>

      <MobileLedgerList
        entries={purchases}
        dateField="purchase_date"
        amountFor={(purchase) => purchase.bill_total}
        countLabel="bills"
        newLabel="New purchase"
        emptyMessage="No purchases yet. Add your first supplier bill."
        loading={purchasesQuery.isPending}
        error={purchasesQuery.error}
        onRetry={() => purchasesQuery.refetch()}
        onNew={() => {
          setMobileStatus({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });
          setMobileEntry(null);
        }}
        renderEntry={(purchase) => (
          <button
            key={purchase.id}
            type="button"
            onClick={() => {
              setMobileStatus({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });
              setMobileEntry(purchase);
            }}
            className="flex min-h-[92px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-slate-900">{purchase.supplier_name || `Supplier #${purchase.supplier_id}`}</span>
              <span className="mt-1 block truncate text-sm text-slate-600">
                {(purchase.items || []).length} items{purchase.bill_no ? ` · Bill #${purchase.bill_no}` : ""}
              </span>
              <span className="mt-1 block text-xs text-slate-500">{shortDate(purchase.purchase_date)}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-base font-semibold text-slate-900">{formatMoney(purchase.bill_total)}</span>
              <span className={`mt-1 inline-flex min-h-6 items-center rounded-full px-2 text-xs font-medium capitalize ${STATUS_BADGE[purchase.payment_status] || "bg-slate-100 text-slate-700"}`}>
                {purchase.payment_status}
              </span>
            </span>
          </button>
        )}
      />

      <section className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs md:block">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-base font-semibold text-slate-900">Recent Purchases (Last 10)</h3>
        </div>
        {purchasesQuery.isPending ? (
          <div className="p-6 text-sm text-slate-500">Loading purchases...</div>
        ) : recentPurchases.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No purchases recorded yet.</div>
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
                {recentPurchases.map((purchase) => (
                  <tr key={purchase.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{purchase.purchase_date}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{purchase.supplier_name || `Supplier #${purchase.supplier_id}`}</td>
                    <td className="px-4 py-3 text-slate-600">{purchase.bill_no || "—"}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">{formatINR(purchase.bill_total)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE[purchase.payment_status] || "bg-slate-100 text-slate-700"}`}>
                        {purchase.payment_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {message && (
        <div role="status" className="fixed left-4 right-4 z-[70] rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-sm md:hidden" style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}>
          {message}
        </div>
      )}

      {mobileEntry !== undefined && (
        <MobileLedgerFormSheet
          title={mobileEntry ? "Edit purchase" : "New purchase"}
          editing={Boolean(mobileEntry)}
          formId="mobile-purchase-form"
          mobileStatus={mobileStatus}
          onMobileStatusChange={setMobileStatus}
          onClose={() => setMobileEntry(undefined)}
          onDelete={handleDelete}
          onSaved={handleSaved}
        >
          {({ onSaved, onMobileStatusChange, formId }) => (
            <PurchaseForm
              key={mobileEntry?.id || "new"}
              suppliers={suppliers}
              initialData={mobileEntry || null}
              source={mobileEntry?.source || "form"}
              mobileReview
              mobilePage
              supplierLoadError={suppliersQuery.error}
              onRetrySuppliers={() => suppliersQuery.refetch()}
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
