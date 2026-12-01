import { useEffect, useState } from "react";
import { purchasesApi, suppliersApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import PurchaseForm from "../components/PurchaseForm";
import { formatINR } from "../utils/format";

const STATUS_BADGE = {
  paid: "bg-emerald-100 text-emerald-800",
  partial: "bg-amber-100 text-amber-800",
  credit: "bg-rose-100 text-rose-800",
};

export default function Purchases() {
  const [suppliers, setSuppliers] = useState([]);
  const [recentPurchases, setRecentPurchases] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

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
    const onSavedEvent = () => loadInitialData();
    window.addEventListener("ledger:entry-saved", onSavedEvent);
    return () => window.removeEventListener("ledger:entry-saved", onSavedEvent);
  }, []);

  async function handleSaved(saved) {
    setError(null);
    setMessage(
      `Purchase saved for ${saved.supplier_name || "supplier"} (Bill Total: ${formatINR(saved.bill_total)}).`
    );
    const updated = await purchasesApi.list();
    setRecentPurchases(updated.slice(0, 10));
  }

  return (
    <div className="space-y-6">
      <div className="hidden md:block">
        <h2 className="text-2xl font-bold text-slate-900">Purchases</h2>
        <p className="text-sm text-slate-600">
          Log supplier bills with item-wise quantities, discounts, and GST.
        </p>
      </div>

      <AlertBanner type="success">{message}</AlertBanner>
      <AlertBanner type="error">{error}</AlertBanner>

      <PurchaseForm
        suppliers={suppliers}
        onSupplierCreated={(created) =>
          setSuppliers((prev) => [...prev, created])
        }
        source="form"
        onSaved={handleSaved}
      />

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
