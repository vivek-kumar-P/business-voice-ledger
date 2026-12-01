import { useEffect, useMemo, useState } from "react";
import { dashboardApi } from "../api/client";
import { formatLocalDate } from "../utils/format";
import {
  ExpenseBreakdownWidget,
  ItemPriceHistoryWidget,
  PaymentSplitWidget,
  SupplierDuesWidget,
  TopCategoriesWidget,
  TopSuppliersWidget,
} from "./Dashboard";

function monthParams() {
  const today = new Date();
  return {
    from: formatLocalDate(new Date(today.getFullYear(), today.getMonth(), 1)),
    to: formatLocalDate(today),
  };
}

export default function Insights() {
  const params = useMemo(monthParams, []);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    dashboardApi.summary(params)
      .then(setSummary)
      .catch((err) => setError(err.message || "Could not load payment summary."))
      .finally(() => setLoading(false));
  }, [params]);

  return (
    <div className="space-y-3">
      <h1 className="hidden text-2xl font-bold text-slate-900 md:block">Insights</h1>
      {error ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>
      ) : (
        <PaymentSplitWidget summary={summary} loading={loading} />
      )}
      <TopSuppliersWidget params={params} />
      <TopCategoriesWidget params={params} />
      <ExpenseBreakdownWidget params={params} />
      <SupplierDuesWidget />
      <ItemPriceHistoryWidget />
    </div>
  );
}
