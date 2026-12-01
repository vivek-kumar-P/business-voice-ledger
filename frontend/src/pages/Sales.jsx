import { useEffect, useState } from "react";
import { salesApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import SalesForm from "../components/SalesForm";
import { formatINR } from "../utils/format";

export default function Sales() {
  const [recentSales, setRecentSales] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [message, setMessage] = useState(null);
  const [serverWarning, setServerWarning] = useState(null);
  const [error, setError] = useState(null);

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
    const onSavedEvent = () => loadSales();
    window.addEventListener("ledger:entry-saved", onSavedEvent);
    return () => window.removeEventListener("ledger:entry-saved", onSavedEvent);
  }, []);

  async function handleSaved(saved) {
    setError(null);
    setMessage(
      `Saved ${saved.period_type} sales for ${saved.entry_date} (${formatINR(saved.total_sales)}).`
    );
    setServerWarning(saved.warning || null);
    await loadSales();
  }

  return (
    <div className="space-y-6">
      <div className="hidden md:block">
        <h2 className="text-2xl font-bold text-slate-900">Sales</h2>
        <p className="text-sm text-slate-600">
          Log daily or weekly sales totals, payment split, and credit.
        </p>
      </div>

      <AlertBanner type="success">{message}</AlertBanner>
      <AlertBanner type="warning">{serverWarning}</AlertBanner>
      <AlertBanner type="error">{error}</AlertBanner>

      <SalesForm source="form" onSaved={handleSaved} />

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
