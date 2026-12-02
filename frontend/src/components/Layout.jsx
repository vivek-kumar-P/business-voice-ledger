import { lazy, Suspense, useEffect, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Keyboard } from "@capacitor/keyboard";
import { ArrowUp, Camera, Mic, Package, Plus, Wallet } from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AlertBanner from "./AlertBanner";

const ScanAssistant = lazy(() => import("./ScanAssistant"));
const VoiceAssistant = lazy(() => import("./VoiceAssistant"));

const NAV_ITEMS = [
  { to: "/dashboard",  label: "📊 Dashboard" },
  { to: "/purchases",  label: "Purchases" },
  { to: "/sales",      label: "Sales" },
  { to: "/expenses",   label: "Expenses" },
  { to: "/suppliers",  label: "Suppliers" },
  { to: "/entries",    label: "Entries" },
];

const MOBILE_TABS = [
  { to: "/dashboard", label: "Home", icon: "home" },
  { to: "/entries", label: "Entries", icon: "entries" },
  { to: "/suppliers", label: "Suppliers", icon: "suppliers" },
  { to: "/more", label: "More", icon: "more" },
];

const PAGE_TITLES = {
  "/dashboard": "Home",
  "/entries": "Entries",
  "/suppliers": "Suppliers",
  "/purchases": "Purchases",
  "/sales": "Sales",
  "/expenses": "Expenses",
  "/insights": "Insights",
  "/forecast": "Forecast",
  "/more": "More",
};

function MobileIcon({ name }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    entries: <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>,
    suppliers: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      {paths[name]}
    </svg>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [createOpen, setCreateOpen] = useState(false);
  const [voiceTrigger, setVoiceTrigger] = useState(0);
  const [scanTrigger,  setScanTrigger]  = useState(0);
  const [voiceSuccess, setVoiceSuccess] = useState(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (!voiceSuccess || !window.matchMedia("(max-width: 767px)").matches) return undefined;
    const timeout = window.setTimeout(() => setVoiceSuccess(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [voiceSuccess]);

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

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      let active = true;
      const listeners = [];
      const addListener = (eventName, callback) => {
        Keyboard.addListener(eventName, callback).then((listener) => {
          if (active) listeners.push(listener);
          else listener.remove();
        });
      };
      addListener("keyboardWillShow", () => setKeyboardOpen(true));
      addListener("keyboardDidShow", () => setKeyboardOpen(true));
      addListener("keyboardWillHide", () => setKeyboardOpen(false));
      addListener("keyboardDidHide", () => setKeyboardOpen(false));
      return () => {
        active = false;
        listeners.forEach((listener) => listener.remove());
      };
    }

    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const updateKeyboardState = () => {
      setKeyboardOpen(window.innerHeight - viewport.height - viewport.offsetTop > 120);
    };
    updateKeyboardState();
    viewport.addEventListener("resize", updateKeyboardState);
    viewport.addEventListener("scroll", updateKeyboardState);
    return () => {
      viewport.removeEventListener("resize", updateKeyboardState);
      viewport.removeEventListener("scroll", updateKeyboardState);
    };
  }, []);

  const linkClass = ({ isActive }) =>
    `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? "bg-indigo-600 text-white"
        : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
    }`;

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Mobile top bar */}
      <header
        className="flex min-h-14 items-center border-b border-slate-200 bg-white px-4 md:hidden"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <span className="truncate text-xl font-semibold text-slate-900">
          {location.pathname === "/dashboard"
            ? user?.shop_name || "Business Voice Ledger"
            : PAGE_TITLES[location.pathname] || "Business Voice Ledger"}
        </span>
      </header>

      {/* Sidebar */}
      <aside
        className="hidden w-full border-b border-slate-200 bg-white md:block md:w-60 md:shrink-0 md:border-b-0 md:border-r"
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
            >
              {item.label}
            </NavLink>
          ))}

          {/* Voice entry button */}
          <button
            type="button"
            onClick={() => {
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
      <main className={`min-w-0 flex-1 overflow-x-clip p-4 ${keyboardOpen ? "pb-6" : "pb-28"} sm:p-6 md:overflow-auto md:pb-6 lg:p-8`}>
        <div className="mx-auto max-w-7xl space-y-4">
          {voiceSuccess && (
            <>
              <div className="hidden md:block">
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
              </div>
              <div
                role="status"
                className="fixed left-4 right-4 z-[70] rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-sm md:hidden"
                style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}
              >
                {voiceSuccess}
              </div>
            </>
          )}
          <Outlet context={{
            openSpeak: () => setVoiceTrigger((n) => n + 1),
            openScan: () => setScanTrigger((n) => n + 1),
            openCreate: () => setCreateOpen(true),
          }} />
        </div>
      </main>

      {!keyboardOpen && <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-2 pt-1 backdrop-blur md:hidden"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 4px)" }}
      >
        {MOBILE_TABS.slice(0, 2).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end
            className={() => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
              location.pathname === item.to ? "text-indigo-700" : "text-slate-500"
            }`}
          >
            <MobileIcon name={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          aria-label="Create entry"
          onClick={() => setCreateOpen(true)}
          className="relative -top-3 mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-3xl font-light text-white shadow-md ring-4 ring-white"
        >
          <Plus aria-hidden="true" size={28} strokeWidth={2} />
        </button>
        {MOBILE_TABS.slice(2).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end
            className={() => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
              location.pathname === item.to
                || (item.to === "/more" && ["/purchases", "/sales", "/expenses", "/insights", "/forecast"].includes(location.pathname))
                ? "text-indigo-700"
                : "text-slate-500"
            }`}
          >
            <MobileIcon name={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>}

      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/40 md:hidden"
          onClick={() => setCreateOpen(false)}
        >
          <section
            aria-label="Create an entry"
            aria-modal="true"
            role="dialog"
            className="w-full rounded-t-2xl bg-white px-4 pb-6 pt-3"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300" />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Add an entry</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-xl text-slate-500"
                aria-label="Close create menu"
              >
                ×
              </button>
            </div>
            {[
              { label: "Speak", icon: Mic, action: () => setVoiceTrigger((n) => n + 1) },
              { label: "Scan bill", icon: Camera, action: () => setScanTrigger((n) => n + 1) },
              { label: "Purchase", icon: Package, action: () => navigate("/purchases") },
              { label: "Sale", icon: ArrowUp, action: () => navigate("/sales") },
              { label: "Expense", icon: Wallet, action: () => navigate("/expenses") },
            ].map((option) => (
              <button
                key={option.label}
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  option.action();
                }}
                className="mb-2 flex min-h-12 w-full items-center gap-3 rounded-xl border border-slate-200 px-4 text-left text-sm font-medium text-slate-800"
              >
                <option.icon aria-hidden="true" size={20} strokeWidth={2} className="text-slate-600" />
                {option.label}
              </button>
            ))}
          </section>
        </div>
      )}

      {scanTrigger > 0 && (
        <Suspense fallback={null}>
          <ScanAssistant
            openTrigger={scanTrigger}
            onSuccessBanner={(msg) => setVoiceSuccess(msg)}
          />
        </Suspense>
      )}

      {voiceTrigger > 0 && (
        <Suspense fallback={null}>
          <VoiceAssistant
            openTrigger={voiceTrigger}
            onSuccessBanner={(msg) => setVoiceSuccess(msg)}
          />
        </Suspense>
      )}
    </div>
  );
}
