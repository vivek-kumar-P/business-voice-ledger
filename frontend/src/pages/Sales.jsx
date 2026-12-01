import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { salesApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import MobileLedgerFormSheet from "../components/MobileLedgerFormSheet";
import MobileLedgerList from "../components/MobileLedgerList";
import SalesForm from "../components/SalesForm";
import { formatINR, formatMoney } from "../utils/format";
import { queryKeys } from "../queryKeys";

function shortDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function hasPaymentMismatch(entry) {
  if (entry.warning) return true;
  const received = Number(entry.cash_received || 0) + Number(entry.online_received || 0) + Number(entry.card_received || 0);
  const expected = Number(entry.total_sales || 0) - Number(entry.credit_given || 0);
  return Math.abs(received - expected) > 1;
}

export default function Sales() {
  const salesQuery = useQuery({ queryKey: queryKeys.sales, queryFn: salesApi.list });
  const sales = salesQuery.data || [];
  const recentSales = sales.slice(0, 10);
  const [message, setMessage] = useState(null);
  const [serverWarning, setServerWarning] = useState(null);
  const [error, setError] = useState(null);
  const [mobileEntry, setMobileEntry] = useState(undefined);
  const [mobileStatus, setMobileStatus] = useState({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });

  useEffect(() => {
    if (!message) return undefined;
    const timeout = window.setTimeout(() => setMessage(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [message]);

  function handleSaved(saved, saveAnother) {
    setError(null);
    setMessage(`Sale saved · ${formatMoney(saved.total_sales)}.`);
    setServerWarning(saved.warning || null);
    if (!saveAnother) setMobileEntry(undefined);
  }

  async function handleDelete() {
    await salesApi.remove(mobileEntry.id);
    setMobileEntry(undefined);
    setMessage("Sale deleted.");
  }

  return (
    <div className="space-y-6">
      <div className="hidden md:block">
        <h2 className="text-2xl font-bold text-slate-900">Sales</h2>
        <p className="text-sm text-slate-600">
          Log daily or weekly sales totals, payment split, and credit.
        </p>
      </div>

      <div className="hidden md:block">
        <AlertBanner type="success">{message}</AlertBanner>
        <AlertBanner type="warning">{serverWarning}</AlertBanner>
        <AlertBanner type="error">{error || salesQuery.error?.message}</AlertBanner>
      </div>

      <div className="hidden md:block">
        <SalesForm source="form" onSaved={(saved) => {
          setError(null);
          setMessage(`Saved ${saved.period_type} sales for ${saved.entry_date} (${formatINR(saved.total_sales)}).`);
          setServerWarning(saved.warning || null);
        }} />
      </div>

      <MobileLedgerList
        entries={sales}
        dateField="entry_date"
        amountFor={(entry) => entry.total_sales}
        countLabel="sales"
        newLabel="New sale"
        emptyMessage="No sales recorded yet. Add your first sale."
        loading={salesQuery.isPending}
        error={salesQuery.error}
        onRetry={() => salesQuery.refetch()}
        onNew={() => {
          setMobileStatus({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });
          setMobileEntry(null);
        }}
        renderEntry={(entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => {
              setMobileStatus({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });
              setMobileEntry(entry);
            }}
            className="flex min-h-[92px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                {entry.period_type === "weekly" ? `Week of ${shortDate(entry.entry_date)}` : "Daily sales"}
                {hasPaymentMismatch(entry) && <span aria-label="Payment mismatch" className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />}
              </span>
              <span className="mt-1 block truncate text-sm text-slate-600">
                Cash {formatMoney(entry.cash_received)} · UPI {formatMoney(entry.online_received)}
              </span>
              <span className="mt-1 block text-xs text-slate-500">{shortDate(entry.entry_date)}</span>
            </span>
            <span className="shrink-0 text-base font-semibold text-slate-900">{formatMoney(entry.total_sales)}</span>
          </button>
        )}
      />

      <section className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs md:block">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-base font-semibold text-slate-900">Recent Sales (Last 10)</h3>
        </div>
        {salesQuery.isPending ? (
          <div className="p-6 text-sm text-slate-500">Loading sales...</div>
        ) : recentSales.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No sales entries recorded yet.</div>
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
                {recentSales.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{entry.entry_date}</td>
                    <td className="capitalize px-4 py-3 text-slate-700">{entry.period_type}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">{formatINR(entry.total_sales)}</td>
                    <td className="px-4 py-3 text-right text-slate-700">{formatINR(entry.cash_received)}</td>
                    <td className="px-4 py-3 text-right text-slate-700">{formatINR(entry.online_received)}</td>
                    <td className="px-4 py-3 text-center">
                      {entry.warning ? (
                        <span title={entry.warning} className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">! Mismatch</span>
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

      {message && (
        <div role="status" className="fixed left-4 right-4 z-[70] rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-sm md:hidden" style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}>
          {message}
        </div>
      )}

      {mobileEntry !== undefined && (
        <MobileLedgerFormSheet
          title={mobileEntry ? "Edit sale" : "New sale"}
          editing={Boolean(mobileEntry)}
          formId="mobile-sales-form"
          mobileStatus={mobileStatus}
          onMobileStatusChange={setMobileStatus}
          onClose={() => setMobileEntry(undefined)}
          onDelete={handleDelete}
          onSaved={handleSaved}
        >
          {({ onSaved, onMobileStatusChange, formId }) => (
            <SalesForm
              key={mobileEntry?.id || "new"}
              initialData={mobileEntry || null}
              source={mobileEntry?.source || "form"}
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
