import { useEffect, useMemo, useState } from "react";
import { formatMoney, getTodayStr } from "../utils/format";

const PERIODS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "month", label: "This month" },
];

function getRange(period) {
  const today = getTodayStr();
  if (period === "month") return { from: `${today.slice(0, 7)}-01`, to: today };

  const from = new Date(`${today}T00:00:00`);
  from.setDate(from.getDate() - Number(period) + 1);
  const fromDate = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(from.getDate()).padStart(2, "0")}`;
  return { from: fromDate, to: today };
}

export default function MobileLedgerList({
  entries,
  dateField,
  amountFor,
  countLabel,
  newLabel,
  emptyMessage,
  renderEntry,
  loading,
  error,
  onRetry,
  onNew,
}) {
  const [period, setPeriod] = useState("30");
  const [visibleCount, setVisibleCount] = useState(20);
  const range = useMemo(() => getRange(period), [period]);
  const filteredEntries = useMemo(
    () => entries.filter((entry) => entry[dateField] >= range.from && entry[dateField] <= range.to),
    [dateField, entries, range.from, range.to]
  );
  const total = filteredEntries.reduce((sum, entry) => sum + Number(amountFor(entry) || 0), 0);

  useEffect(() => setVisibleCount(20), [period, filteredEntries.length]);

  return (
    <section className="space-y-3 md:hidden">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onNew}
          className="min-h-11 shrink-0 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white"
        >
          {newLabel}
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <p className="text-base font-semibold text-slate-900">
          {formatMoney(total)} · {filteredEntries.length} {countLabel}
        </p>
        <div className="mobile-period-chips mt-2 flex gap-2 overflow-x-auto">
          {PERIODS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={period === option.value}
              onClick={() => setPeriod(option.value)}
              className={`min-h-11 shrink-0 rounded-full border px-3 text-sm font-medium ${
                period === option.value
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error && !entries.length ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Couldn’t load entries.{" "}
          <button type="button" onClick={onRetry} className="min-h-11 font-semibold underline">
            Retry
          </button>
        </div>
      ) : loading && !entries.length ? (
        <div className="space-y-3" role="status" aria-label="Loading entries">
          {[1, 2, 3].map((row) => <div key={row} className="h-20 animate-pulse rounded-xl bg-slate-200" />)}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 text-center">
          <p className="text-sm text-slate-600">{emptyMessage}</p>
          <button type="button" onClick={onNew} className="mt-3 min-h-11 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white">
            {newLabel}
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {filteredEntries.slice(0, visibleCount).map(renderEntry)}
          </div>
          {filteredEntries.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + 20)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700"
            >
              Load more
            </button>
          )}
        </>
      )}
    </section>
  );
}
