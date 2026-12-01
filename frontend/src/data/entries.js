import { expensesApi, purchasesApi, salesApi } from "../api/client";
import { formatINR } from "../utils/format";

const EXPENSE_LABEL = {
  rent: "Rent",
  salary: "Salary",
  electricity: "Electricity",
  transport: "Transport",
  packing: "Packing",
  tea_snacks: "Tea & Snacks",
  repairs: "Repairs",
  other: "Other",
};

export async function fetchLedgerEntries() {
  const [purchases, salesEntries, expenses] = await Promise.all([
    purchasesApi.list(),
    salesApi.list(),
    expensesApi.list(),
  ]);
  const rows = [
    ...purchases.map((purchase) => ({
      id: `purchase-${purchase.id}`,
      rawId: purchase.id,
      type: "purchase",
      date: purchase.purchase_date,
      description: purchase.supplier_name || `Supplier #${purchase.supplier_id}`,
      amount: purchase.bill_total,
      meta: purchase.payment_status,
      warning: false,
      raw: purchase,
    })),
    ...salesEntries.map((sale) => ({
      id: `sale-${sale.id}`,
      rawId: sale.id,
      type: "sale",
      date: sale.entry_date,
      description: `${sale.period_type === "weekly" ? "Weekly" : "Daily"} sales`,
      amount: sale.total_sales,
      meta: `Cash ${formatINR(sale.cash_received)} · Online ${formatINR(sale.online_received)}`,
      warning: !!sale.warning,
      raw: sale,
    })),
    ...expenses.map((expense) => ({
      id: `expense-${expense.id}`,
      rawId: expense.id,
      type: "expense",
      date: expense.expense_date,
      description: EXPENSE_LABEL[expense.category] || expense.category,
      amount: expense.amount,
      meta: expense.paid_to || expense.payment_mode || "—",
      warning: false,
      raw: expense,
    })),
  ];

  return rows.sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.rawId - a.rawId;
  });
}
