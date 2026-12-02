import ForecastWidget from "../components/ForecastWidget";
import MobileForecast from "../components/MobileForecast";

export default function Forecast() {
  return (
    <div className="space-y-3">
      <h1 className="hidden text-2xl font-bold text-slate-900 md:block">Forecast</h1>
      <MobileForecast />
      <div className="hidden md:block">
        <ForecastWidget />
      </div>
    </div>
  );
}
