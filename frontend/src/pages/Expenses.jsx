import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Repeat } from "lucide-react";
import { expensesApi } from "../api/client";
import AlertBanner from "../components/AlertBanner";
import ExpenseForm, { EXPENSE_CATEGORY_ICONS, formatExpenseCategory } from "../components/ExpenseForm";
import MobileLedgerFormSheet from "../components/MobileLedgerFormSheet";
import MobileLedgerList from "../components/MobileLedgerList";
import { formatINR, formatMoney, getTodayStr } from "../utils/format";
import { queryKeys } from "../queryKeys";

function shortDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export default function Expenses() {
  const expensesQuery = useQuery({ queryKey: queryKeys.expenses, queryFn: expensesApi.list });
  const expenseRows = expensesQuery.data || [];
  const recentExpenses = expenseRows.slice(0, 10);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [mobileEntry, setMobileEntry] = useState(undefined);
  const [mobileStatus, setMobileStatus] = useState({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });

  useEffect(() => {
    if (!message) return undefined;
    const timeout = window.setTimeout(() => setMessage(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [message]);

  const currentMonthPrefix = getTodayStr().slice(0, 7);
  const monthTotal = Math.round(expenseRows
    .filter((expense) => (expense.expense_date || "").startsWith(currentMonthPrefix))
    .reduce((sum, expense) => sum + Number(expense.amount || 0), 0) * 100) / 100;

  function handleSaved(saved, saveAnother) {
    setError(null);
    setMessage(`Expense saved · ${formatMoney(saved.amount)}.`);
    if (!saveAnother) setMobileEntry(undefined);
  }

  async function handleDelete() {
    await expensesApi.remove(mobileEntry.id);
    setMobileEntry(undefined);
    setMessage("Expense deleted.");
  }

  return (
    <div className="space-y-6">
      <div className="hidden md:block">
        <h2 className="text-2xl font-bold text-slate-900">Expenses</h2>
        <p className="text-sm text-slate-600">
          Record shop rent, salaries, electricity, transport, and daily expenses.
        </p>
      </div>

      <div className="hidden md:block">
        <AlertBanner type="success">{message}</AlertBanner>
        <AlertBanner type="error">{error || expensesQuery.error?.message}</AlertBanner>
      </div>

      <div className="hidden md:block">
        <ExpenseForm source="form" onSaved={(saved) => {
          setError(null);
          setMessage(`Saved ${formatExpenseCategory(saved.category)} expense (${formatINR(saved.amount)}).`);
        }} />
      </div>

      <MobileLedgerList
        entries={expenseRows}
        dateField="expense_date"
        amountFor={(expense) => expense.amount}
        countLabel="expenses"
        newLabel="New expense"
        emptyMessage="No expenses recorded yet. Add your first expense."
        loading={expensesQuery.isPending}
        error={expensesQuery.error}
        onRetry={() => expensesQuery.refetch()}
        onNew={() => {
          setMobileStatus({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });
          setMobileEntry(null);
        }}
        renderEntry={(expense) => {
          const Icon = EXPENSE_CATEGORY_ICONS[expense.category] || EXPENSE_CATEGORY_ICONS.other;
          return (
            <button
              key={expense.id}
              type="button"
              onClick={() => {
                setMobileStatus({ ready: false, reason: "Complete required fields.", billTotal: "", saving: false });
                setMobileEntry(expense);
              }}
              className="flex min-h-[92px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left"
            >
              <span className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-700">
                  <Icon aria-hidden="true" size={19} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">{formatExpenseCategory(expense.category)}</span>
                  <span className="mt-1 block truncate text-sm text-slate-600">{expense.paid_to || "Paid to —"}</span>
                  <span className="mt-1 block text-xs text-slate-500">{shortDate(expense.expense_date)}</span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-base font-semibold text-slate-900">
                {formatMoney(expense.amount)}
                {expense.is_recurring && <Repeat aria-label="Recurring expense" size={16} className="text-slate-500" />}
              </span>
            </button>
          );
        }}
      />

      <section className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs md:block">
        <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-semibold text-slate-900">Recent Expenses (Last 10)</h3>
          <div className="text-sm font-medium text-slate-700">
            Total this month: <span className="font-bold text-slate-900">{formatINR(monthTotal)}</span>
          </div>
        </div>
        {expensesQuery.isPending ? (
          <div className="p-6 text-sm text-slate-500">Loading expenses...</div>
        ) : recentExpenses.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No expenses recorded yet.</div>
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
                {recentExpenses.map((expense) => (
                  <tr key={expense.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{expense.expense_date}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{formatExpenseCategory(expense.category)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">{formatINR(expense.amount)}</td>
                    <td className="px-4 py-3 text-slate-600">{expense.paid_to || "—"}</td>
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
          title={mobileEntry ? "Edit expense" : "New expense"}
          editing={Boolean(mobileEntry)}
          formId="mobile-expense-form"
          mobileStatus={mobileStatus}
          onMobileStatusChange={setMobileStatus}
          onClose={() => setMobileEntry(undefined)}
          onDelete={handleDelete}
          onSaved={handleSaved}
        >
          {({ onSaved, onMobileStatusChange, formId }) => (
            <ExpenseForm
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
