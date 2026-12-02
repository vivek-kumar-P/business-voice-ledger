import { useEffect, useState } from "react";
import {
  ArrowUp,
  BarChart3,
  ChevronRight,
  Info,
  LogOut,
  Package,
  ShieldCheck,
  Store,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import pkg from "../../package.json";
import { useAuth } from "../context/AuthContext";

const RECORDS_LINKS = [
  { to: "/purchases", label: "Purchases", icon: Package },
  { to: "/sales", label: "Sales", icon: ArrowUp },
  { to: "/expenses", label: "Expenses", icon: Wallet },
];

const ANALYSIS_LINKS = [
  { to: "/insights", label: "Insights", icon: BarChart3 },
  { to: "/forecast", label: "Forecast", icon: TrendingUp },
];

function SectionGroup({ title, children }) {
  return (
    <section className="space-y-1.5">
      <h2 className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h2>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {children}
      </div>
    </section>
  );
}

export default function More() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    if (!confirmLogout && !aboutOpen) return undefined;
    const handleBack = () => {
      setConfirmLogout(false);
      setAboutOpen(false);
    };
    window.addEventListener("ledger:back-button", handleBack);
    return () => window.removeEventListener("ledger:back-button", handleBack);
  }, [confirmLogout, aboutOpen]);

  function handleLogout() {
    setConfirmLogout(false);
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="space-y-4">
      <h1 className="hidden text-2xl font-bold text-slate-900 md:block">More</h1>

      {/* Profile card */}
      <section className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-700"
        >
          <Store size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-slate-900">
            {user?.shop_name || "Your Shop"}
          </p>
          {user?.name && (
            <p className="truncate text-sm text-slate-700">{user.name}</p>
          )}
          {user?.email && (
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          )}
        </div>
      </section>

      {/* Records */}
      <SectionGroup title="Records">
        {RECORDS_LINKS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex min-h-12 items-center justify-between px-4 text-sm font-medium text-slate-800"
          >
            <span className="flex items-center gap-3">
              <Icon aria-hidden="true" size={18} className="text-slate-500" />
              {label}
            </span>
            <ChevronRight aria-hidden="true" size={18} className="text-slate-400" />
          </Link>
        ))}
      </SectionGroup>

      {/* Analysis */}
      <SectionGroup title="Analysis">
        {ANALYSIS_LINKS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex min-h-12 items-center justify-between px-4 text-sm font-medium text-slate-800"
          >
            <span className="flex items-center gap-3">
              <Icon aria-hidden="true" size={18} className="text-slate-500" />
              {label}
            </span>
            <ChevronRight aria-hidden="true" size={18} className="text-slate-400" />
          </Link>
        ))}
      </SectionGroup>

      {/* App */}
      <SectionGroup title="App">
        <button
          type="button"
          onClick={() => setAboutOpen((v) => !v)}
          aria-expanded={aboutOpen}
          className="flex min-h-12 w-full items-center justify-between px-4 text-left text-sm font-medium text-slate-800"
        >
          <span className="flex items-center gap-3">
            <Info aria-hidden="true" size={18} className="text-slate-500" />
            About
          </span>
          <span className="text-xs text-slate-500">v{pkg.version}</span>
        </button>

        {aboutOpen && (
          <div className="bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600 space-y-1.5">
            <p className="font-semibold text-slate-800">
              Business Voice Ledger v{pkg.version}
            </p>
            <p className="flex items-start gap-2">
              <ShieldCheck aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-emerald-600" />
              <span>
                Privacy: Your shop records are stored securely in your private account and are never shared with other users.
              </span>
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => setConfirmLogout(true)}
          className="flex min-h-12 w-full items-center justify-between px-4 text-left text-sm font-semibold text-rose-700"
        >
          <span className="flex items-center gap-3">
            <LogOut aria-hidden="true" size={18} />
            Logout
          </span>
        </button>
      </SectionGroup>

      {/* Logout confirm sheet */}
      {confirmLogout && (
        <div
          data-native-modal
          className="fixed inset-0 z-[70] flex items-end bg-slate-950/40"
          onClick={() => setConfirmLogout(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Confirm logout"
            className="w-full rounded-t-2xl bg-white px-4 pb-6 pt-4"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-slate-900">Log out?</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              You’ll need to sign in again to access your shop ledger.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmLogout(false)}
                className="min-h-11 rounded-xl border border-slate-300 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-11 rounded-xl bg-rose-600 text-sm font-semibold text-white"
              >
                Log out
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
