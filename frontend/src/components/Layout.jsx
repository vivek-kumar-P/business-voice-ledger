import { useEffect, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AlertBanner from "./AlertBanner";
import ScanAssistant from "./ScanAssistant";
import VoiceAssistant from "./VoiceAssistant";

const NAV_ITEMS = [
  { to: "/dashboard",  label: "📊 Dashboard" },
  { to: "/purchases",  label: "Purchases" },
  { to: "/sales",      label: "Sales" },
  { to: "/expenses",   label: "Expenses" },
  { to: "/suppliers",  label: "Suppliers" },
  { to: "/entries",    label: "Entries" },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen,    setMenuOpen]    = useState(false);
  const [voiceTrigger, setVoiceTrigger] = useState(0);
  const [scanTrigger,  setScanTrigger]  = useState(0);
  const [voiceSuccess, setVoiceSuccess] = useState(null);

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let active = true;
    let backButtonListener;
    App.addListener("backButton", () => {
      if (document.querySelector("[data-native-modal]")) {
        window.dispatchEvent(new Event("ledger:back-button"));
      } else if (location.pathname === "/dashboard" || location.pathname === "/") {
        App.exitApp();
      } else if (window.history.state?.idx > 1) {
        navigate(-1);
      } else {
        navigate("/dashboard", { replace: true });
      }
    }).then((listener) => {
      if (active) backButtonListener = listener;
      else listener.remove();
    });

    return () => {
      active = false;
      backButtonListener?.remove();
    };
  }, [location.pathname, navigate]);

  const linkClass = ({ isActive }) =>
    `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? "bg-indigo-600 text-white"
        : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
    }`;

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Mobile top bar */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <span className="text-base font-semibold text-slate-900">
          {user?.shop_name || "Business Voice Ledger"}
        </span>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? "Close" : "Menu"}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          menuOpen ? "block" : "hidden"
        } w-full border-b border-slate-200 bg-white md:block md:w-60 md:shrink-0 md:border-b-0 md:border-r`}
      >
        {/* Sidebar header — desktop */}
        <div className="hidden border-b border-slate-200 px-5 py-4 md:block">
          <h1 className="text-base font-bold text-slate-900 truncate">
            {user?.shop_name || "Business Voice Ledger"}
          </h1>
          <p className="text-xs text-slate-500 truncate">{user?.name || "Garment Shop Bookkeeping"}</p>
        </div>

        {/* Nav links */}
        <nav className="space-y-1 p-3">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={linkClass}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </NavLink>
          ))}

          {/* Voice entry button */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setVoiceTrigger((n) => n + 1);
            }}
            className="mt-2 flex w-full items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-left text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <span>🎙</span>
            <span>Voice entry</span>
          </button>

          {/* Scan bill button */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setScanTrigger((n) => n + 1);
            }}
            className="mt-1.5 flex w-full items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-left text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <span>📷</span>
            <span>Scan bill</span>
          </button>
        </nav>

        {/* User + Logout — pinned to bottom of sidebar */}
        <div className="border-t border-slate-200 p-3 mt-2">
          {/* User info (mobile only — desktop shows it in header above) */}
          <div className="mb-2 px-1 md:hidden">
            <p className="text-xs font-semibold text-slate-700 truncate">{user?.shop_name}</p>
            <p className="text-xs text-slate-400 truncate">{user?.name}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
          >
            <span>🚪</span>
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto p-4 pb-24 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-7xl space-y-4">
          {voiceSuccess && (
            <AlertBanner type="success">
              <div className="flex items-center justify-between gap-2">
                <span>{voiceSuccess}</span>
                <button
                  type="button"
                  onClick={() => setVoiceSuccess(null)}
                  className="text-xs font-semibold underline"
                >
                  Dismiss
                </button>
              </div>
            </AlertBanner>
          )}
          <Outlet />
        </div>
      </main>

      <ScanAssistant
        openTrigger={scanTrigger}
        onSuccessBanner={(msg) => setVoiceSuccess(msg)}
      />

      <VoiceAssistant
        openTrigger={voiceTrigger}
        onSuccessBanner={(msg) => setVoiceSuccess(msg)}
      />
    </div>
  );
}
