import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { forecastApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { queryClient } from "../queryClient";
import { queryKeys } from "../queryKeys";
import { formatMoney } from "../utils/format";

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
  if (!y || !m || !d) return iso;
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

function MobileForecastTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-slate-800">{formatShortDate(label)}</p>
      {row.actual !== undefined && (
        <p className="mt-0.5 text-indigo-700">
          Actual: <span className="font-semibold">{formatMoney(row.actual)}</span>
        </p>
      )}
      {row.predicted !== undefined && (
        <p className="mt-0.5 text-emerald-700">
          Forecast: <span className="font-semibold">{formatMoney(row.predicted)}</span>
        </p>
      )}
    </div>
  );
}

export default function MobileForecast() {
  const { user } = useAuth();
  const isDemo = user?.email === "demo@ledger.app";

  const forecastQuery = useQuery({
    queryKey: queryKeys.forecast,
    queryFn: forecastApi.nextMonth,
  });
  const data = forecastQuery.data;
  const loading = forecastQuery.isPending;

  const [retraining, setRetraining] = useState(false);
  const [retrainError, setRetrainError] = useState("");
  const [accuracyOpen, setAccuracyOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  async function handleRetrain() {
    setRetraining(true);
    setRetrainError("");
    try {
      const updated = await forecastApi.retrain();
      queryClient.setQueryData(queryKeys.forecast, updated);
    } catch (err) {
      setRetrainError(err.message || "Couldn’t retrain forecast.");
    } finally {
      setRetraining(false);
    }
  }

  // Last 30 days actuals + next month daily forecast
  const chartData = useMemo(() => {
    if (!data) return [];
    const actuals = (data.recent_actuals || []).slice(-30).map((pt) => ({
      date: pt.date,
      actual: pt.actual,
    }));
    const forecastPoints = (data.daily || []).map((pt) => ({
      date: pt.date,
      predicted: pt.predicted,
      band: [pt.lower, pt.upper],
    }));
    return [...actuals, ...forecastPoints];
  }, [data]);

  // Max 4 x-axis ticks
  const xTicks = useMemo(() => {
    if (chartData.length <= 4) return chartData.map((d) => d.date);
    const step = (chartData.length - 1) / 3;
    return [0, 1, 2, 3].map((i) => chartData[Math.round(i * step)].date);
  }, [chartData]);

  const accuracyRows = useMemo(() => {
    if (!data?.backtest) return [];
    const rows = [
      { key: "prophet", label: "Prophet", mape: data.backtest.prophet_mape },
      { key: "seasonal_naive", label: "Seasonal", mape: data.backtest.seasonal_naive_mape },
      { key: "baseline", label: "Baseline", mape: data.backtest.baseline_mape },
    ];
    const valid = rows.filter((r) => r.mape !== null && r.mape !== undefined);
    const bestMape = valid.length > 0 ? Math.min(...valid.map((r) => r.mape)) : null;
    return rows.map((r) => ({
      ...r,
      isBest: bestMape !== null && r.mape === bestMape,
    }));
  }, [data]);

  const activeMape = useMemo(() => {
    const match = accuracyRows.find((r) => r.key === data?.model_used);
    if (match?.mape != null) return match.mape;
    const best = accuracyRows.find((r) => r.isBest);
    return best?.mape ?? null;
  }, [accuracyRows, data?.model_used]);

  const yoyChange = pctChange(data?.predicted_total, data?.same_month_last_year_total);

  if (loading && !data) {
    return (
      <div className="space-y-3 md:hidden" role="status" aria-label="Loading forecast">
        <div className="h-32 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-56 animate-pulse rounded-xl bg-slate-200" />
      </div>
    );
  }

  if (forecastQuery.isError && !data) {
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 md:hidden">
        Couldn’t load forecast.{" "}
        <button type="button" onClick={() => forecastQuery.refetch()} className="min-h-11 font-semibold underline">
          Retry
        </button>
      </div>
    );
  }

  if (data?.model_used === "insufficient_data") {
    return (
      <div className="space-y-3 md:hidden">
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <p className="text-base font-semibold text-slate-900">
            Add a few more months of sales to see forecasts
          </p>
          <p className="mt-1 text-xs text-slate-500">
            At least 90 days of sales history is needed to predict next month.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 md:hidden">
      {/* Hero card */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
          {formatMonthLabel(data?.month)}
        </p>
        <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
          {formatMoney(data?.predicted_total || 0)}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Expected range: {formatMoney(data?.lower || 0)} – {formatMoney(data?.upper || 0)}
        </p>
        {yoyChange !== null && (
          <p
            className={`mt-2 text-xs font-semibold ${
              yoyChange >= 0 ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {yoyChange >= 0 ? "↑" : "↓"} {Math.abs(yoyChange).toFixed(1)}% vs same month last year
          </p>
        )}
      </section>

      {/* Chart */}
      {chartData.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 text-base font-semibold text-slate-900">
            Last 30 days &amp; forecast
          </h2>
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart data={chartData} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <XAxis
                dataKey="date"
                ticks={xTicks}
                tickFormatter={formatShortDate}
                tick={{ fontSize: 12, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={inrTickFormatter}
                tick={{ fontSize: 12, fill: "#64748b" }}
                width={48}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<MobileForecastTooltip />} />
              <Area
                type="monotone"
                dataKey="band"
                stroke="none"
                fill="#10b981"
                fillOpacity={0.16}
              />
              <Line
                type="monotone"
                dataKey="actual"
                stroke="#6366f1"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="predicted"
                stroke="#10b981"
                strokeWidth={2.5}
                strokeDasharray="5 5"
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
          <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-indigo-600" />
              Actuals
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-emerald-600" />
              Forecast
            </span>
          </div>
        </section>
      )}

      {/* How accurate is this? collapsible card */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setAccuracyOpen((v) => !v)}
          aria-expanded={accuracyOpen}
          className="flex min-h-12 w-full items-center justify-between px-4 py-3 text-left"
        >
          <span className="text-base font-semibold text-slate-900">How accurate is this?</span>
          {accuracyOpen ? (
            <ChevronUp aria-hidden="true" size={18} className="text-slate-500" />
          ) : (
            <ChevronDown aria-hidden="true" size={18} className="text-slate-500" />
          )}
        </button>

        {accuracyOpen && (
          <div className="border-t border-slate-100 px-4 pb-4 pt-3 space-y-3">
            <p className="text-sm text-slate-700">
              {activeMape !== null
                ? `Past forecasts were off by about ${activeMape.toFixed(1)}% on average.`
                : "Accuracy is measured by comparing past forecasts with actual sales."}
            </p>

            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              className="min-h-11 text-sm font-semibold text-indigo-700"
            >
              {detailsOpen ? "Hide details" : "Details"}
            </button>

            {detailsOpen && accuracyRows.length > 0 && (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-slate-500">
                    <th className="pb-1.5 font-medium">Model</th>
                    <th className="pb-1.5 text-right font-medium">Avg error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accuracyRows.map((row) => (
                    <tr
                      key={row.key}
                      className={row.isBest ? "font-semibold text-emerald-800" : "text-slate-700"}
                    >
                      <td className="py-2">{row.label}</td>
                      <td className="py-2 text-right tabular-nums">
                        {row.mape !== null && row.mape !== undefined ? `${row.mape.toFixed(1)}%` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {isDemo && data?.notes && (
              <p className="text-xs leading-relaxed text-slate-500">{data.notes}</p>
            )}
          </div>
        )}
      </section>

      {retrainError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {retrainError}
        </p>
      )}

      {/* Retrain secondary button */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={handleRetrain}
          disabled={retraining || forecastQuery.isFetching}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 disabled:opacity-50"
        >
          <RefreshCw
            aria-hidden="true"
            size={16}
            className={retraining ? "animate-spin text-indigo-600" : "text-slate-500"}
          />
          {retraining ? "Retraining…" : "Retrain"}
        </button>
      </div>
    </div>
  );
}
