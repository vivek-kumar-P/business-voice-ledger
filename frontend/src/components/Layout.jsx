import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import AlertBanner from "./AlertBanner";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [voiceTrigger, setVoiceTrigger] = useState(0);
  const [voiceSuccess, setVoiceSuccess] = useState(null);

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
          Business Voice Ledger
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
        <div className="hidden border-b border-slate-200 px-5 py-4 md:block">
          <h1 className="text-lg font-bold text-slate-900">
            Business Voice Ledger
          </h1>
          <p className="text-xs text-slate-500">Garment Shop Bookkeeping</p>
        </div>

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
        </nav>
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

      <VoiceAssistant
        openTrigger={voiceTrigger}
        onSuccessBanner={(msg) => setVoiceSuccess(msg)}
      />
    </div>
  );
}
