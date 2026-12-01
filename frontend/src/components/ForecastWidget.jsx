import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { forecastApi } from "../api/client";
import { queryKeys } from "../queryKeys";
import { queryClient } from "../queryClient";
import { formatINR } from "../utils/format";

function formatMonthLabel(ym) {
  if (!ym || !ym.includes("-")) return ym || "";
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

function formatShortDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function inrTickFormatter(value) {
  if (value >= 1_00_000) return `₹${(value / 1_00_000).toFixed(1)}L`;
  if (value >= 1_000) return `₹${(value / 1_000).toFixed(0)}K`;
  return `₹${value}`;
}

function pctChange(predicted, baseline) {
  if (predicted == null || baseline == null || baseline <= 0) return null;
  return ((predicted - baseline) / baseline) * 100;
}

function ModelBadge({ modelUsed }) {
  const styles = {
    prophet: "bg-indigo-50 text-indigo-700 border-indigo-200",
    baseline: "bg-amber-50 text-amber-700 border-amber-200",
    seasonal_naive: "bg-teal-50 text-teal-700 border-teal-200",
    insufficient_data: "bg-slate-100 text-slate-600 border-slate-200",
  };
  const labels = {
    prophet: "Prophet",
    baseline: "3-mo Baseline",
    seasonal_naive: "Seasonal Naive",
    insufficient_data: "Insufficient Data",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[modelUsed] || styles.insufficient_data
      }`}
    >
      {labels[modelUsed] || modelUsed}
    </span>
  );
}

function DeltaPill({ label, change }) {
  if (change === null || change === undefined) {
    return (
      <div className="rounded-lg bg-slate-50 px-3 py-2">
        <p className="text-[11px] font-medium text-slate-500">{label}</p>
        <p className="mt-0.5 text-xs font-semibold text-slate-400">N/A</p>
      </div>
    );
  }
  const isUp = change >= 0;
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className={`mt-0.5 text-sm font-semibold ${isUp ? "text-emerald-600" : "text-red-600"}`}>
        {isUp ? "↑" : "↓"} {Math.abs(change).toFixed(1)}%
      </p>
    </div>
  );
}

function ForecastTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-slate-800">{formatShortDate(label)}</p>
      {row.actual !== undefined && (
        <p className="mt-1 text-indigo-600">
          Actual: <span className="font-semibold">{formatINR(Math.round(row.actual))}</span>
        </p>
      )}
      {row.predicted !== undefined && (
        <>
          <p className="mt-1 text-emerald-600">
            Forecast: <span className="font-semibold">{formatINR(Math.round(row.predicted))}</span>
          </p>
          {row.band && (
            <p className="text-slate-500">
              Range: {formatINR(Math.round(row.band[0]))} – {formatINR(Math.round(row.band[1]))}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default function ForecastWidget() {
  const forecastQuery = useQuery({
    queryKey: queryKeys.forecast,
    queryFn: forecastApi.nextMonth,
  });
  const data = forecastQuery.data;
  const loading = forecastQuery.isPending;
  const [retraining, setRetraining] = useState(false);
  const [error, setError] = useState("");
  const [showMapeTip, setShowMapeTip] = useState(false);

  const handleRetrain = async () => {
    setRetraining(true);
    setError("");
    try {
      const updated = await forecastApi.retrain();
      queryClient.setQueryData(queryKeys.forecast, updated);
    } catch (err) {
      setError(err.message || "Failed to retrain forecast model.");
    } finally {
      setRetraining(false);
    }
  };

  // Combine last 90 days of actuals + next month's forecast into one timeline
  const chartData = useMemo(() => {
    if (!data) return [];
    const points = (data.recent_actuals || []).map((pt) => ({
      date: pt.date,
      actual: pt.actual,
    }));
    const forecastPoints = (data.daily || []).map((pt) => ({
      date: pt.date,
      predicted: pt.predicted,
      band: [pt.lower, pt.upper],
    }));
    return [...points, ...forecastPoints];
  }, [data]);

  const accuracyRows = useMemo(() => {
    if (!data?.backtest) return [];
    const rows = [
      { key: "prophet", label: "Prophet", mape: data.backtest.prophet_mape },
      { key: "baseline", label: "3-mo Baseline", mape: data.backtest.baseline_mape },
      { key: "seasonal_naive", label: "Seasonal Naive", mape: data.backtest.seasonal_naive_mape },
    ];
    const valid = rows.filter((r) => r.mape !== null && r.mape !== undefined);
    const bestMape = valid.length > 0 ? Math.min(...valid.map((r) => r.mape)) : null;
    return rows.map((r) => ({
      ...r,
      isBest: bestMape !== null && r.mape === bestMape,
    }));
  }, [data]);

  const yoyChange = pctChange(data?.predicted_total, data?.same_month_last_year_total);
  const vsCurrentChange = pctChange(data?.predicted_total, data?.current_month_so_far_total);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-800">Next month forecast</h3>
          {data?.model_used && <ModelBadge modelUsed={data.model_used} />}
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
            Overall shop sales · ignores dashboard filters
          </span>
        </div>

        <button
          type="button"
          onClick={handleRetrain}
          disabled={forecastQuery.isFetching || retraining}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {retraining ? (
            <>
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
              Retraining…
            </>
          ) : (
            <>
              <svg className="h-3.5 w-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              Retrain
            </>
          )}
        </button>
      </div>

      {/* Body */}
      <div className="p-5">
        {loading ? (
          <div className="flex items-center justify-center py-10">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
          </div>
        ) : error || (forecastQuery.isError && !data) ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error || forecastQuery.error.message}
            {!data && <button type="button" onClick={() => forecastQuery.refetch()} className="ml-1 font-semibold underline">Retry</button>}
          </div>
        ) : data?.model_used === "insufficient_data" ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Need at least 90 days of sales to forecast
            </p>
            <p className="mt-1 text-xs text-slate-500">{data.notes}</p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Top metrics + Accuracy mini-table */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Left 2 cols: Predicted total + range + YoY / current-month comparisons */}
              <div className="flex flex-col justify-between rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 to-white p-4 lg:col-span-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-indigo-600">
                    {formatMonthLabel(data.month)}
                  </p>
                  <p className="mt-1 text-3xl font-bold text-slate-900">
                    {formatINR(Math.round(data.predicted_total || 0))}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Expected range:{" "}
                    <span className="font-medium text-slate-700">
                      {formatINR(Math.round(data.lower || 0))} – {formatINR(Math.round(data.upper || 0))}
                    </span>
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <DeltaPill label="vs same month last year" change={yoyChange} />
                  <DeltaPill label="vs current month so far" change={vsCurrentChange} />
                </div>
              </div>

              {/* Right col: Model accuracy mini-table */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Model accuracy
                  </h4>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowMapeTip((v) => !v)}
                      onMouseEnter={() => setShowMapeTip(true)}
                      onMouseLeave={() => setShowMapeTip(false)}
                      title="Average % error on the last 2 months"
                      aria-label="What is MAPE?"
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 text-[11px] font-semibold text-slate-500 hover:bg-slate-100"
                    >
                      ?
                    </button>
                    {showMapeTip && (
                      <div className="absolute right-0 top-6 z-10 w-52 rounded-lg border border-slate-200 bg-slate-800 px-2.5 py-1.5 text-[11px] text-white shadow-md">
                        MAPE: average % error on the last 2 months
                      </div>
                    )}
                  </div>
                </div>

                <table className="mt-2.5 w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-slate-400">
                      <th className="pb-1.5 font-medium">Model</th>
                      <th className="pb-1.5 text-right font-medium">MAPE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {accuracyRows.map((row) => (
                      <tr
                        key={row.key}
                        className={row.isBest ? "bg-emerald-50/70 font-semibold text-emerald-800" : "text-slate-700"}
                      >
                        <td className="py-1.5 pl-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            {row.label}
                            {row.isBest && (
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Best
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-1.5 pr-1.5 text-right tabular-nums">
                          {row.mape !== null && row.mape !== undefined ? `${row.mape.toFixed(2)}%` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Chart: Last 90 days actual (solid) + Next month forecast (dashed) + lower/upper band */}
            {chartData.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-slate-500">
                  Last 90 days actuals vs next month daily forecast
                </p>
                <ResponsiveContainer width="100%" height={240}>
                  <ComposedChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatShortDate}
                      minTickGap={24}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                    />
                    <YAxis
                      tickFormatter={inrTickFormatter}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      width={58}
                    />
                    <Tooltip content={<ForecastTooltip />} />
                    <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey="band"
                      name="Forecast range"
                      stroke="none"
                      fill="#10b981"
                      fillOpacity={0.18}
                    />
                    <Line
                      type="monotone"
                      dataKey="actual"
                      name="Actual sales"
                      stroke="#6366f1"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="predicted"
                      name="Forecast"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      strokeDasharray="5 5"
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Notes (including synthetic data caveat) */}
            {data.notes && (
              <p className="text-[11px] leading-relaxed text-slate-400">{data.notes}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
