import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Keyboard } from "@capacitor/keyboard";
import { Pencil } from "lucide-react";
import { formatMoney } from "../utils/format";
import ExpenseForm from "./ExpenseForm";
import PurchaseForm from "./PurchaseForm";
import SalesForm from "./SalesForm";

export default function MobileEntryReview({
  draft,
  activeType,
  setActiveType,
  transcript = "",
  setTranscript,
  transcriptEditing = false,
  setTranscriptEditing,
  showTranscript = true,
  hints = [],
  missingFields = [],
  mismatchNotes = [],
  suppliers = [],
  loading = false,
  error,
  microphonePermissionDenied = false,
  onParseText,
  onCancel,
  mobileStatus,
  source = "voice",
  photoThumbnail,
  onPreviewImage,
}) {
  const [keyboardInset, setKeyboardInset] = useState(0);
  const scrollRef = useRef(null);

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
      addListener("keyboardWillShow", ({ keyboardHeight }) => setKeyboardInset(keyboardHeight));
      addListener("keyboardDidShow", ({ keyboardHeight }) => setKeyboardInset(keyboardHeight));
      addListener("keyboardWillHide", () => setKeyboardInset(0));
      addListener("keyboardDidHide", () => setKeyboardInset(0));
      return () => {
        active = false;
        listeners.forEach((listener) => listener.remove());
      };
    }

    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const updateInset = () => {
      setKeyboardInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    };
    updateInset();
    viewport.addEventListener("resize", updateInset);
    viewport.addEventListener("scroll", updateInset);
    return () => {
      viewport.removeEventListener("resize", updateInset);
      viewport.removeEventListener("scroll", updateInset);
    };
  }, []);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return undefined;
    const scrollFocusedInput = (event) => {
      if (event.target.matches("input, textarea, select")) {
        window.setTimeout(() => event.target.scrollIntoView({ block: "center", behavior: "smooth" }), 120);
      }
    };
    container.addEventListener("focusin", scrollFocusedInput);
    return () => container.removeEventListener("focusin", scrollFocusedInput);
  }, []);

  const formProps = {
    mobileReview: true,
    onMobileStatusChange: mobileStatus.onChange,
  };

  return (
    <>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-36 pt-4">
        {error && (
          <div role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
            {microphonePermissionDenied && <button type="button" onClick={() => window.BvlNative?.openAppSettings()} className="ml-1 font-semibold underline">Open app settings</button>}
          </div>
        )}
        {loading ? (
          <div className="space-y-4" aria-label="Understanding entry" role="status">
            <p className="text-sm font-medium text-indigo-700">Understanding…</p>
            {[1, 2, 3, 4].map((row) => <div key={row} className="h-14 animate-pulse rounded-xl bg-slate-200" />)}
          </div>
        ) : draft ? (
          <div className="space-y-4">
            {photoThumbnail && (
              <button
                type="button"
                onClick={onPreviewImage}
                aria-label="Open bill photo"
                className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <img src={photoThumbnail} alt="Bill thumbnail" className="h-full w-full object-cover" />
              </button>
            )}
            {mismatchNotes.length > 0 && (
              <div role="alert" className="rounded-xl border border-orange-300 bg-orange-50 px-3 py-2 text-sm text-orange-950">
                <p className="font-semibold">
                  {activeType === "sales" ? "Sales total and item total do not match" : "Bill total and item total do not match"}
                </p>
                {mismatchNotes.map((note, index) => {
                  const match = note.match(/Line items total \(([\d.]+)\) does not match (bill total|total sales) \(([\d.]+)\)/i);
                  return (
                    <div key={index} className="mt-1 text-xs">
                      {match && <p>Items {formatMoney(Number(match[1]))} · {match[2][0].toUpperCase() + match[2].slice(1)} {formatMoney(Number(match[3]))}</p>}
                      <p>{note}</p>
                    </div>
                  );
                })}
              </div>
            )}
            <div role="tablist" aria-label="Entry type" className="grid grid-cols-3 rounded-xl border border-slate-200 bg-white p-1">
              {["purchase", "sales", "expense"].map((type) => (
                <button key={type} type="button" role="tab" aria-selected={activeType === type} onClick={() => setActiveType(type)} className={`min-h-11 rounded-lg text-sm font-semibold capitalize ${activeType === type ? "bg-indigo-600 text-white" : "text-slate-600"}`}>
                  {type === "sales" ? "Sale" : type === "expense" ? "Expense" : "Purchase"}
                </button>
              ))}
            </div>

            {showTranscript && (
              <section className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className={`min-w-0 text-sm leading-5 text-slate-700 ${transcriptEditing ? "" : "line-clamp-2"}`}>{transcript || "No transcript available"}</p>
                  <button type="button" aria-label="Edit transcript" onClick={() => setTranscriptEditing((editing) => !editing)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-indigo-700">
                    <Pencil size={18} />
                  </button>
                </div>
                {transcriptEditing && (
                  <form onSubmit={onParseText} className="mt-2 space-y-2">
                    <textarea rows={3} value={transcript} onChange={(event) => setTranscript(event.target.value)} className="w-full rounded-lg border border-slate-300 p-3 text-sm" />
                    <button type="submit" disabled={loading || !transcript.trim()} className="min-h-11 rounded-lg bg-indigo-50 px-4 text-sm font-semibold text-indigo-700 disabled:opacity-50">Re-parse</button>
                  </form>
                )}
              </section>
            )}

            {hints.length > 0 && <div className="flex flex-wrap gap-2">{hints.map((hint, index) => <span key={index} className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">{hint}</span>)}</div>}
            {missingFields.length > 0 && <p className="text-sm font-medium text-red-700">{missingFields.length} {missingFields.length === 1 ? "field needs" : "fields need"} attention</p>}

            <div className="voice-form-review">
              {activeType === "purchase" && <PurchaseForm {...formProps} suppliers={suppliers} initialData={draft.type === "purchase" ? draft : null} missingFields={draft.type === "purchase" ? missingFields : []} source={source} onSaved={mobileStatus.onSaved} onCancel={onCancel} submitLabel="Save Purchase" />}
              {activeType === "sales" && <SalesForm {...formProps} initialData={draft.type === "sales" ? draft : null} missingFields={draft.type === "sales" ? missingFields : []} source={source} onSaved={mobileStatus.onSaved} onCancel={onCancel} submitLabel="Save Sale" />}
              {activeType === "expense" && <ExpenseForm {...formProps} initialData={draft.type === "expense" ? draft : null} missingFields={draft.type === "expense" ? missingFields : []} source={source} onSaved={mobileStatus.onSaved} onCancel={onCancel} submitLabel="Save Expense" />}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
            I couldn’t understand that entry. <button type="button" onClick={onCancel} className="font-semibold text-indigo-700 underline">Close</button>
          </div>
        )}
      </div>
      {!loading && draft && (
        <footer
          className="voice-review-footer fixed inset-x-0 z-10 border-t border-slate-200 bg-white px-4 pt-2"
          style={{ bottom: keyboardInset, paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 8px)" }}
        >
          <div className="mb-1 flex min-h-6 items-center justify-between gap-3">
            {activeType === "purchase" && <span className="text-sm font-semibold text-slate-800">Bill total <span className="text-indigo-700">{mobileStatus.billTotal}</span></span>}
            <span className="min-w-0 truncate text-xs text-red-700">{mobileStatus.ready ? "" : mobileStatus.reason}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={onCancel} className="col-span-1 min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700">Cancel</button>
            <button type="submit" form="voice-review-form" disabled={!mobileStatus.ready || mobileStatus.saving} className="col-span-2 min-h-11 w-full rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
              {mobileStatus.saving ? "Saving…" : "Save"}
            </button>
          </div>
        </footer>
      )}
    </>
  );
}
