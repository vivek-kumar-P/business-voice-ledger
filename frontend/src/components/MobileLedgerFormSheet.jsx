import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Keyboard } from "@capacitor/keyboard";
import { Trash2, X } from "lucide-react";

export default function MobileLedgerFormSheet({
  title,
  editing = false,
  formId,
  mobileStatus,
  onMobileStatusChange,
  onClose,
  onDelete,
  onSaved,
  children,
}) {
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState(null);
  const saveAnotherRef = useRef(false);
  const contentRef = useRef(null);

  const updateStatus = useCallback((status) => {
    onMobileStatusChange(status);
  }, [onMobileStatusChange]);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      let active = true;
      const listeners = [];
      const addListener = (name, callback) => {
        Keyboard.addListener(name, callback).then((listener) => {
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
    const updateInset = () => setKeyboardInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    updateInset();
    viewport.addEventListener("resize", updateInset);
    viewport.addEventListener("scroll", updateInset);
    return () => {
      viewport.removeEventListener("resize", updateInset);
      viewport.removeEventListener("scroll", updateInset);
    };
  }, []);

  useEffect(() => {
    const container = contentRef.current;
    if (!container) return undefined;
    const scrollFocusedInput = (event) => {
      if (event.target.matches("input, textarea, select")) {
        window.setTimeout(() => event.target.scrollIntoView({ block: "center", behavior: "smooth" }), 120);
      }
    };
    container.addEventListener("focusin", scrollFocusedInput);
    return () => container.removeEventListener("focusin", scrollFocusedInput);
  }, []);

  useEffect(() => {
    const handleBack = () => requestClose();
    window.addEventListener("ledger:back-button", handleBack);
    return () => window.removeEventListener("ledger:back-button", handleBack);
  });

  function requestClose() {
    if (dirty) setConfirm({ type: "discard" });
    else onClose();
  }

  function handleSaveAnother() {
    saveAnotherRef.current = true;
  }

  async function handleSaved(saved) {
    const saveAnother = saveAnotherRef.current;
    saveAnotherRef.current = false;
    setDirty(false);
    await onSaved(saved, saveAnother);
  }

  async function confirmDelete() {
    setDeleting(true);
    setActionError(null);
    try {
      await onDelete();
      setConfirm(null);
    } catch (error) {
      setActionError(error.message || "Couldn’t delete this entry. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      data-native-modal
      className="fixed inset-0 z-[60] flex flex-col bg-slate-50 md:hidden"
      style={{ height: "100dvh", paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <header className="flex min-h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
        <h2 className="min-w-0 truncate text-xl font-semibold text-slate-900">{title}</h2>
        <div className="flex items-center">
          {editing && (
            <button
              type="button"
              aria-label={`Delete ${title}`}
              onClick={() => {
                setActionError(null);
                setConfirm({ type: "delete" });
              }}
              className="flex h-11 w-11 items-center justify-center rounded-full text-rose-700"
            >
              <Trash2 aria-hidden="true" size={20} />
            </button>
          )}
          <button type="button" aria-label="Close form" onClick={requestClose} className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600">
            <X aria-hidden="true" size={22} />
          </button>
        </div>
      </header>

      <main
        ref={contentRef}
        className="min-h-0 flex-1 overflow-y-auto px-4 pb-44 pt-4"
        onChangeCapture={(event) => {
          if (!event.target.hasAttribute("data-no-dirty")) setDirty(true);
        }}
        onClickCapture={(event) => {
          const button = event.target.closest("button");
          if (button && !button.hasAttribute("data-no-dirty")) setDirty(true);
        }}
      >
        {children({
          onSaved: handleSaved,
          onMobileStatusChange: updateStatus,
          formId,
        })}
      </main>

      <footer
        className="fixed inset-x-0 z-[61] border-t border-slate-200 bg-white px-4 pt-2"
        style={{
          bottom: keyboardInset,
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 8px)",
        }}
      >
        <div className="mb-1 flex min-h-6 items-center justify-between gap-2">
          {mobileStatus.billTotal && (
            <span className="text-sm font-semibold text-slate-800">
              Bill total <span className="text-indigo-700">{mobileStatus.billTotal}</span>
            </span>
          )}
          <span className="min-w-0 truncate text-xs text-rose-700">{mobileStatus.ready ? "" : mobileStatus.reason}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={requestClose} className="col-span-1 min-h-11 rounded-xl border border-slate-300 px-2 text-sm font-medium text-slate-700">
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            onClick={() => { saveAnotherRef.current = false; }}
            disabled={!mobileStatus.ready || mobileStatus.saving}
            className="col-span-2 min-h-11 w-full rounded-xl bg-indigo-600 px-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mobileStatus.saving ? "Saving…" : editing ? "Save changes" : "Save"}
          </button>
        </div>
        {!editing && (
          <button
            type="submit"
            form={formId}
            onClick={handleSaveAnother}
            disabled={!mobileStatus.ready || mobileStatus.saving}
            className="mt-1 min-h-11 w-full rounded-xl text-sm font-semibold text-indigo-700 disabled:opacity-50"
          >
            Save &amp; add another
          </button>
        )}
      </footer>

      {confirm && (
        <div className="fixed inset-0 z-[70] flex items-end bg-slate-950/40" onClick={() => setConfirm(null)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label={confirm.type === "delete" ? "Confirm delete" : "Discard changes"}
            className="w-full rounded-t-2xl bg-white px-4 pb-6 pt-4"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900">
              {confirm.type === "delete" ? "Delete this entry?" : "Discard changes?"}
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              {confirm.type === "delete"
                ? "This entry will be permanently deleted."
                : "Your unsaved changes will be lost."}
            </p>
            {actionError && <p role="alert" className="mt-2 text-sm text-rose-700">{actionError}</p>}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setConfirm(null)} className="min-h-11 rounded-xl border border-slate-300 text-sm font-medium text-slate-700">
                Keep editing
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirm.type === "delete" ? confirmDelete : onClose}
                className="min-h-11 rounded-xl bg-rose-600 text-sm font-semibold text-white disabled:opacity-50"
              >
                {deleting ? "Deleting…" : confirm.type === "delete" ? "Delete" : "Discard"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
