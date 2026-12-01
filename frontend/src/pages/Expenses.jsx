import { useEffect, useState } from "react";
import { expensesApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import ExpenseForm, { formatExpenseCategory } from "../components/ExpenseForm";
import { formatINR, getTodayStr } from "../utils/format";

export default function Expenses() {
  const [recentExpenses, setRecentExpenses] = useState([]);
  const [monthTotal, setMonthTotal] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  const currentMonthPrefix = getTodayStr().slice(0, 7);

  async function loadExpenses() {
    setLoadingList(true);
    try {
      const data = await expensesApi.list();
      setRecentExpenses(data.slice(0, 10));
      const total = data
        .filter((e) => (e.expense_date || "").startsWith(currentMonthPrefix))
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);
      setMonthTotal(Math.round(total * 100) / 100);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    loadExpenses();
    const onSavedEvent = () => loadExpenses();
    window.addEventListener("ledger:entry-saved", onSavedEvent);
    return () => window.removeEventListener("ledger:entry-saved", onSavedEvent);
  }, []);

  async function handleSaved(saved) {
    setError(null);
    setMessage(
      `Saved ${formatExpenseCategory(saved.category)} expense (${formatINR(saved.amount)}).`
    );
    await loadExpenses();
  }

  return (
    <div className="space-y-6">
      <div className="hidden md:block">
        <h2 className="text-2xl font-bold text-slate-900">Expenses</h2>
        <p className="text-sm text-slate-600">
          Record shop rent, salaries, electricity, transport, and daily expenses.
        </p>
      </div>

      <AlertBanner type="success">{message}</AlertBanner>
      <AlertBanner type="error">{error}</AlertBanner>

      <ExpenseForm source="form" onSaved={handleSaved} />

      {/* Last 10 Expenses + Total this month */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            Recent Expenses (Last 10)
          </h3>
          <div className="text-sm font-medium text-slate-700">
            Total this month:{" "}
            <span className="font-bold text-slate-900">
              {formatINR(monthTotal)}
            </span>
          </div>
        </div>

        {loadingList ? (
          <div className="p-6 text-sm text-slate-500">Loading expenses...</div>
        ) : recentExpenses.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No expenses recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Paid to</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentExpenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {e.expense_date}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {formatExpenseCategory(e.category)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatINR(e.amount)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {e.paid_to || "—"}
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
