import { getTodayStr, getYesterdayStr } from "../utils/format";

export default function DateQuickPicker({
  label,
  name,
  value,
  onChange,
  required = false,
}) {
  const todayStr = getTodayStr();
  const yesterdayStr = getYesterdayStr();

  const updateDate = (nextDate) => {
    onChange({ target: { name, value: nextDate } });
  };

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => updateDate(todayStr)}
          className={`min-h-11 md:min-h-0 rounded-md border px-2.5 py-2 text-xs font-medium ${
            value === todayStr
              ? "border-indigo-600 bg-indigo-50 text-indigo-700"
              : "border-slate-300 text-slate-700 hover:bg-slate-50"
          }`}
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => updateDate(yesterdayStr)}
          className={`min-h-11 md:min-h-0 rounded-md border px-2.5 py-2 text-xs font-medium ${
            value === yesterdayStr
              ? "border-indigo-600 bg-indigo-50 text-indigo-700"
              : "border-slate-300 text-slate-700 hover:bg-slate-50"
          }`}
        >
          Yesterday
        </button>
        <input
          type="date"
          name={name}
          max={todayStr}
          value={value}
          onChange={onChange}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>
    </div>
  );
}
