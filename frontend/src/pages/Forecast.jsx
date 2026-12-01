import ForecastWidget from "../components/ForecastWidget";

export default function Forecast() {
  return (
    <div className="space-y-3">
      <h1 className="hidden text-2xl font-bold text-slate-900 md:block">Forecast</h1>
      <ForecastWidget />
    </div>
  );
}
