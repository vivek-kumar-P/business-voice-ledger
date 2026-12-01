import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const MORE_LINKS = [
  { to: "/purchases", label: "Purchases" },
  { to: "/sales", label: "Sales" },
  { to: "/expenses", label: "Expenses" },
  { to: "/insights", label: "Insights" },
  { to: "/forecast", label: "Forecast" },
];

export default function More() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="space-y-3">
      <h1 className="hidden text-2xl font-bold text-slate-900 md:block">More</h1>
      <nav aria-label="More pages" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {MORE_LINKS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex min-h-14 items-center justify-between border-b border-slate-100 px-4 text-sm font-medium text-slate-800 last:border-b-0"
          >
            {item.label}
            <span aria-hidden="true" className="text-lg text-slate-400">›</span>
          </Link>
        ))}
      </nav>
      <button
        type="button"
        onClick={handleLogout}
        className="min-h-12 w-full rounded-xl border border-rose-200 bg-white px-4 text-left text-sm font-semibold text-rose-700"
      >
        Logout
      </button>
    </div>
  );
}
