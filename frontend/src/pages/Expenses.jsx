import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { expensesApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import ExpenseForm, { formatExpenseCategory } from "../components/ExpenseForm";
import { formatINR, getTodayStr } from "../utils/format";
import { queryKeys } from "../queryKeys";

export default function Expenses() {
  const expensesQuery = useQuery({ queryKey: queryKeys.expenses, queryFn: expensesApi.list });
  const expenseRows = expensesQuery.data || [];
  const recentExpenses = expenseRows.slice(0, 10);
  const loadingList = expensesQuery.isPending;
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  const currentMonthPrefix = getTodayStr().slice(0, 7);
  const monthTotal = Math.round(expenseRows
    .filter((expense) => (expense.expense_date || "").startsWith(currentMonthPrefix))
    .reduce((sum, expense) => sum + Number(expense.amount || 0), 0) * 100) / 100;

  function handleSaved(saved) {
    setError(null);
    setMessage(
      `Saved ${formatExpenseCategory(saved.category)} expense (${formatINR(saved.amount)}).`
    );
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
      <AlertBanner type="error">{error || expensesQuery.error?.message}</AlertBanner>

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
