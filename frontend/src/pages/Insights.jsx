import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "../api/client";
import MobileInsights from "../components/MobileInsights";
import { queryKeys } from "../queryKeys";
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
  const summaryQuery = useQuery({
    queryKey: queryKeys.dashboard.summary(params),
    queryFn: () => dashboardApi.summary(params),
  });
  const summary = summaryQuery.data;
  const loading = summaryQuery.isPending;
  const error = summaryQuery.isError && !summary ? summaryQuery.error.message : "";

  return (
    <div className="space-y-3">
      <h1 className="hidden text-2xl font-bold text-slate-900 md:block">Insights</h1>
      <MobileInsights />
      <div className="hidden space-y-3 md:block">
        {error ? (
          <button type="button" onClick={() => summaryQuery.refetch()} role="alert" className="min-h-11 rounded-xl border border-red-200 bg-red-50 p-4 text-left text-sm text-red-700">
            Couldn’t load insights · Retry ({error})
          </button>
        ) : (
          <PaymentSplitWidget summary={summary} loading={loading} />
        )}
        <TopSuppliersWidget params={params} />
        <TopCategoriesWidget params={params} />
        <ExpenseBreakdownWidget params={params} />
        <SupplierDuesWidget />
        <ItemPriceHistoryWidget />
      </div>
    </div>
  );
}
