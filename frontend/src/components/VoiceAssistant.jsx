import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useQuery } from "@tanstack/react-query";
import { Mic, Square, X } from "lucide-react";
import { suppliersApi, voiceApi } from "../api/client";
import { formatINR, formatMoney } from "../utils/format";
import { queryKeys } from "../queryKeys";
import AlertBanner from "./AlertBanner";
import ExpenseForm, { formatExpenseCategory } from "./ExpenseForm";
import MobileEntryReview from "./MobileEntryReview";
import PurchaseForm from "./PurchaseForm";
import SalesForm from "./SalesForm";

const MAX_RECORDING_SECONDS = 60;

function formatTimer(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function deduplicateNotes(notes) {
  if (!Array.isArray(notes)) return [];
  const result = [];
  for (const raw of notes) {
    const text = String(raw || "").trim();
    if (!text) continue;
    const norm = text.toLowerCase().replace(/[^a-z0-9\s]/g, "");
    const isDuplicate = result.some((existing) => {
      const exNorm = existing.toLowerCase().replace(/[^a-z0-9\s]/g, "");
      if (exNorm === norm) return true;
      if (exNorm.includes(norm) || norm.includes(exNorm)) return true;
      // Check high word overlap for similar notes (e.g. two notes about amount_paid / half payment)
      const wordsA = new Set(norm.split(/\s+/).filter((w) => w.length > 3));
      const wordsB = new Set(exNorm.split(/\s+/).filter((w) => w.length > 3));
      if (wordsA.size > 0 && wordsB.size > 0) {
        let overlap = 0;
        for (const w of wordsA) {
          if (wordsB.has(w)) overlap += 1;
        }
        const ratio = overlap / Math.min(wordsA.size, wordsB.size);
        if (ratio >= 0.65) return true;
      }
      return false;
    });
    if (!isDuplicate) result.push(text);
  }
  return result;
}

function MobileVoiceFlow({
  stage,
  setStage,
  recording,
  elapsedSec,
  transcript,
  setTranscript,
  transcriptEditing,
  setTranscriptEditing,
  draft,
  activeType,
  setActiveType,
  loading,
  error,
  hints,
  missingFields,
  suppliers,
  onParseText,
  onCancel,
  onStop,
  onExample,
  microphonePermissionDenied,
  mobileStatus,
}) {
  const examples = [
    "Kal Ravi se 50 shirt 250 mein liye",
    "Aaj ka sale 18 hazaar",
  ];

  const chooseExample = (text) => {
    onExample(text);
    setStage("type");
  };

  return (
    <div
      data-native-modal
      className="mobile-voice-flow fixed inset-0 z-[60] flex flex-col bg-slate-50 md:hidden"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <header className="flex min-h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
        <div>
          <h2 className="font-sans text-xl font-semibold text-slate-900">
            {stage === "recording" ? "Speak an entry" : stage === "type" ? "Type an entry" : "Review entry"}
          </h2>
          {stage === "review" && draft && <p className="text-xs text-slate-500">Check details before saving</p>}
        </div>
        <button type="button" onClick={onCancel} aria-label="Close voice entry" className="flex h-11 w-11 items-center justify-center rounded-full text-slate-500">
          <X size={22} />
        </button>
      </header>

      {stage === "recording" && (
        <div className="flex flex-1 flex-col items-center overflow-y-auto px-5 pb-8 pt-8 text-center">
          <div className="relative mb-5 flex h-28 w-28 items-center justify-center">
            {recording && <span className="absolute inset-0 animate-ping rounded-full bg-indigo-200 opacity-60" />}
            <div className={`relative flex h-24 w-24 items-center justify-center rounded-full text-white shadow-sm ${recording ? "bg-rose-600" : "bg-indigo-600"}`}>
              <Mic size={42} aria-hidden="true" />
            </div>
          </div>
          <p className="font-sans text-2xl font-semibold tabular-nums text-slate-900">
            {formatTimer(elapsedSec)}
          </p>
          <p className="mt-2 max-w-xs text-sm text-slate-600">Say what you bought, sold or spent</p>
          {recording && <div aria-label="Recording audio level" className="mt-5 flex h-8 items-center gap-1" role="status">{[1, 2, 3, 4, 5, 6, 7].map((bar) => <span key={bar} className="w-1.5 animate-pulse rounded-full bg-indigo-500" style={{ height: `${10 + (bar % 3) * 7}px`, animationDelay: `${bar * 80}ms` }} />)}</div>}
          <div className="mt-7 w-full max-w-sm">
            <p className="mb-2 text-xs font-medium text-slate-500">Try saying</p>
            <div className="flex flex-wrap justify-center gap-2">
              {examples.map((example) => (
                <button key={example} type="button" onClick={() => chooseExample(example)} className="min-h-11 rounded-full border border-slate-200 bg-white px-3 text-xs text-slate-700">
                  {example}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-auto flex w-full max-w-sm flex-col gap-2 pt-8">
            <button type="button" onClick={onStop} disabled={!recording} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-base font-semibold text-white disabled:opacity-50">
              <Square size={18} fill="currentColor" /> Stop
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700">Cancel</button>
              <button type="button" onClick={() => { onExample(transcript); setStage("type"); }} className="min-h-11 rounded-xl border border-indigo-200 bg-indigo-50 text-sm font-semibold text-indigo-700">Type instead</button>
            </div>
          </div>
        </div>
      )}

      {stage === "type" && (
        <div className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
          <p className="mb-3 text-sm text-slate-600">Describe what you bought, sold or spent.</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {examples.map((example) => (
              <button key={example} type="button" onClick={() => setTranscript(example)} className="min-h-11 rounded-full border border-slate-200 bg-white px-3 text-xs text-slate-700">
                {example}
              </button>
            ))}
          </div>
          <textarea
            autoFocus
            rows={4}
            value={transcript}
            onChange={(event) => setTranscript(event.target.value)}
            placeholder="Type your entry here"
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base"
          />
          {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
          <div className="mt-auto flex gap-2 pt-4">
            <button type="button" onClick={onCancel} className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700">Cancel</button>
            <button type="button" onClick={onParseText} disabled={loading || !transcript.trim()} className="min-h-11 flex-1 rounded-xl bg-indigo-600 text-sm font-semibold text-white disabled:opacity-50">
              {loading ? "Understanding…" : "Continue"}
            </button>
          </div>
        </div>
      )}

      {stage === "review" && (
        <MobileEntryReview
          draft={draft}
          activeType={activeType}
          setActiveType={setActiveType}
          transcript={transcript}
          setTranscript={setTranscript}
          transcriptEditing={transcriptEditing}
          setTranscriptEditing={setTranscriptEditing}
          hints={hints}
          missingFields={missingFields}
          suppliers={suppliers}
          loading={loading}
          error={error}
          microphonePermissionDenied={microphonePermissionDenied}
          onParseText={onParseText}
          onCancel={onCancel}
          mobileStatus={mobileStatus}
          source="voice"
        />
      )}
    </div>
  );
}

export default function VoiceAssistant({ openTrigger, onSuccessBanner }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [mobileFlow, setMobileFlow] = useState(false);
  const [mobileStage, setMobileStage] = useState("recording");
  const [transcriptEditing, setTranscriptEditing] = useState(false);
  const [mobileStatus, setMobileStatus] = useState({
    ready: false,
    reason: "Fill the required fields to save.",
    billTotal: "",
    saving: false,
  });
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("Understanding…");
  const [error, setError] = useState(null);
  const [microphonePermissionDenied, setMicrophonePermissionDenied] = useState(false);

  const [transcript, setTranscript] = useState("");
  const [draft, setDraft] = useState(null);
  const [activeType, setActiveType] = useState("purchase");
  const suppliersQuery = useQuery({
    queryKey: queryKeys.suppliers,
    queryFn: suppliersApi.list,
    enabled: modalOpen,
  });
  const suppliers = suppliersQuery.data || [];

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const cancelledRef = useRef(false);

  // Allow sidebar "Voice entry" item to open the modal in "Type instead" / ready state
  useEffect(() => {
    if (openTrigger > 0) {
      setError(null);
      if (window.matchMedia("(max-width: 767px)").matches) {
        startRecording();
      } else {
        setModalOpen(true);
      }
    }
  }, [openTrigger]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  function stopStream() {
    clearInterval(timerRef.current);
    timerRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  async function startRecording() {
    setError(null);
    setMicrophonePermissionDenied(false);

    const mobile = window.matchMedia("(max-width: 767px)").matches;
    if (mobile) {
      setMobileFlow(true);
      setMobileStage("recording");
      setModalOpen(true);
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Microphone recording is not supported in this browser. Use 'Type instead' below.");
      setModalOpen(true);
      if (mobile) setMobileStage("type");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      cancelledRef.current = false;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stopStream();
        setRecording(false);
        if (cancelledRef.current) return;

        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size === 0) {
          setError("No audio was captured. Please try again or type your entry below.");
          setModalOpen(true);
          if (mobile) setMobileStage("type");
          return;
        }

        setModalOpen(true);
        if (mobile) setMobileStage("review");
        setLoading(true);
        setLoadingText("Understanding…");
        setError(null);
        try {
          const res = await voiceApi.parseAudio(blob, "recording.webm");
          setTranscript(res.transcript || "");
          setDraft(res.draft || null);
          setActiveType(res.draft?.type || "purchase");
        } catch (err) {
          setError(err.message || "Could not process audio.");
        } finally {
          setLoading(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setElapsedSec(0);

      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            if (mediaRecorderRef.current?.state === "recording") {
              mediaRecorderRef.current.stop();
            }
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      stopStream();
      setRecording(false);
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        const isNative = Capacitor.isNativePlatform();
        setMicrophonePermissionDenied(isNative);
        setError(isNative
          ? "Allow microphone in Settings to use voice entry"
          : "Microphone permission was denied. Allow mic access in browser settings or use 'Type instead' below.");
      } else {
        setError(`Could not access microphone: ${err.message}. Use 'Type instead' below.`);
      }
      setModalOpen(true);
      if (mobile) setMobileStage("type");
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }

  function cancelRecording() {
    cancelledRef.current = true;
    stopRecording();
    stopStream();
    setRecording(false);
    setElapsedSec(0);
    if (mobileFlow) handleDiscard();
  }

  async function handleParseText(e) {
    if (e) e.preventDefault();
    const cleaned = transcript.trim();
    if (!cleaned) {
      setError("Please speak or type an entry first.");
      return;
    }

    setLoading(true);
    setLoadingText("Understanding…");
    setError(null);
    if (mobileFlow) {
      setModalOpen(true);
      setMobileStage("review");
    }
    try {
      const parsed = await voiceApi.parse(cleaned);
      setDraft(parsed);
      setActiveType(parsed.type || "purchase");
    } catch (err) {
      setError(err.message || "Failed to parse text.");
    } finally {
      setLoading(false);
    }
  }

  function handleDiscard() {
    cancelledRef.current = true;
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
    stopStream();
    setModalOpen(false);
    setMobileFlow(false);
    setMobileStage("recording");
    setTranscriptEditing(false);
    setDraft(null);
    setTranscript("");
    setError(null);
    setMicrophonePermissionDenied(false);
    setLoading(false);
    setMobileStatus({ ready: false, reason: "Fill the required fields to save.", billTotal: "", saving: false });
  }

  function handleMobileExample(text) {
    cancelledRef.current = true;
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
    stopStream();
    setRecording(false);
    setTranscript(text);
    setError(null);
  }

  useEffect(() => {
    if (!modalOpen) return;
    const closeOnBack = () => handleDiscard();
    window.addEventListener("ledger:back-button", closeOnBack);
    return () => window.removeEventListener("ledger:back-button", closeOnBack);
  }, [modalOpen]);

  async function handleSaved(saved) {
    const formatSavedMoney = mobileFlow ? formatMoney : formatINR;
    let banner = "Voice entry saved.";
    if (activeType === "purchase") {
      banner = `Voice purchase saved for ${saved.supplier_name || "supplier"} (${formatSavedMoney(saved.bill_total)}).`;
    } else if (activeType === "sales") {
      banner = `Voice ${saved.period_type} sales saved for ${saved.entry_date} (${formatSavedMoney(saved.total_sales)}).`;
    } else if (activeType === "expense") {
      banner = `Voice ${formatExpenseCategory(saved.category)} expense saved (${formatSavedMoney(saved.amount)}).`;
    }

    handleDiscard();
    if (onSuccessBanner) {
      onSuccessBanner(banner);
    }
    window.dispatchEvent(new CustomEvent("ledger:entry-saved"));
  }

  const hints = deduplicateNotes(draft?.confidence_notes);
  const missingFields = Array.isArray(draft?.missing_fields) ? draft.missing_fields : [];
  const mobileFlowProps = {
    stage: mobileStage,
    setStage: setMobileStage,
    recording,
    elapsedSec,
    transcript,
    setTranscript,
    transcriptEditing,
    setTranscriptEditing,
    draft,
    activeType,
    setActiveType,
    loading,
    error,
    hints,
    missingFields,
    suppliers,
    onParseText: handleParseText,
    onCancel: handleDiscard,
    onStop: stopRecording,
    onExample: handleMobileExample,
    microphonePermissionDenied,
    mobileStatus: {
      ...mobileStatus,
      onChange: setMobileStatus,
      onSaved: handleSaved,
    },
  };

  return (
    <>
      {/* Floating Mic / Recording Pill (bottom-right on all pages) */}
      <div className="fixed right-4 bottom-4 z-40 hidden items-center gap-2 sm:right-6 sm:bottom-6 md:flex">
        {recording ? (
          <div className="flex items-center gap-3 rounded-full border border-rose-300 bg-rose-600 px-4 py-2.5 text-white shadow-lg">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-white" />
            </span>
            <span className="text-sm font-semibold tabular-nums">
              {formatTimer(elapsedSec)} / 1:00
            </span>
            <button
              type="button"
              onClick={stopRecording}
              className="rounded-full bg-white px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
            >
              Stop
            </button>
            <button
              type="button"
              onClick={cancelRecording}
              aria-label="Cancel recording"
              className="rounded-full px-1.5 py-0.5 text-sm font-bold text-white/90 hover:bg-rose-700"
            >
              ✕
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={startRecording}
            aria-label="Record voice entry"
            title="Tap to record voice entry"
            className="hidden h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-indigo-700 active:scale-95 md:flex"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-6 w-6"
            >
              <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z" />
              <path d="M19 11a1 1 0 1 0-2 0 5 5 0 0 1-10 0 1 1 0 1 0-2 0 7 7 0 0 0 6 6.92V20H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-2.08A7 7 0 0 0 19 11Z" />
            </svg>
          </button>
        )}
      </div>

      {/* Voice Review / Type-Instead Modal */}
      {modalOpen && mobileFlow && <MobileVoiceFlow {...mobileFlowProps} />}
      {modalOpen && !mobileFlow && (
        <div
          data-native-modal
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
        >
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-2xl bg-slate-50 shadow-2xl sm:rounded-2xl">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Voice Entry</h2>
                <p className="text-xs text-slate-500">
                  Review, edit any field, and confirm before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDiscard}
                className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                ✕ Close
              </button>
            </div>

            <div className="space-y-4 p-4 sm:p-6">
              <AlertBanner type="error">
                {error}
                {microphonePermissionDenied && (
                  <button
                    type="button"
                    onClick={() => window.BvlNative?.openAppSettings()}
                    className="ml-2 font-semibold underline"
                  >
                    Open app settings
                  </button>
                )}
              </AlertBanner>

              {/* Transcript / Type Instead Box */}
              <form
                onSubmit={handleParseText}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-slate-800">
                    {draft ? "Transcript (editable)" : "Speak or type your entry"}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setModalOpen(false);
                      startRecording();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    🎙 Record audio
                  </button>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <textarea
                    rows={2}
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    placeholder='e.g. "Kal Mahalaxmi Textile se 50 piece cotton shirt 250 mein udhaar liya"'
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {draft ? "Re-parse" : "Parse text"}
                  </button>
                </div>
              </form>

              {/* Loading State */}
              {loading && (
                <div className="flex items-center justify-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-6 text-sm font-medium text-indigo-800">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
                  <span>{loadingText}</span>
                </div>
              )}

              {/* Draft Review */}
              {!loading && draft && (
                <div className="space-y-4">
                  {/* Type Selector */}
                  <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                    <span className="text-sm font-medium text-slate-700">
                      Entry type:
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-1">
                      {["purchase", "sales", "expense"].map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setActiveType(t)}
                          className={`rounded-md px-4 py-1.5 text-sm font-medium capitalize transition-colors ${
                            activeType === t
                              ? "bg-indigo-600 text-white shadow-xs"
                              : "text-slate-700 hover:text-slate-900"
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Missing Fields Summary */}
                  {missingFields.length > 0 && (
                    <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                      <span className="font-semibold">Missing required fields: </span>
                      <span>{missingFields.join(", ")}</span>
                    </div>
                  )}

                  {/* Yellow Confidence Hints */}
                  {hints.length > 0 && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      <div className="mb-1 font-semibold">Notes to verify:</div>
                      <ul className="list-disc space-y-0.5 pl-5 text-xs sm:text-sm">
                        {hints.map((note, i) => (
                          <li key={i}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Reused Tab Form */}
                  {activeType === "purchase" && (
                    <PurchaseForm
                      suppliers={suppliers}
                      initialData={draft.type === "purchase" ? draft : null}
                      missingFields={draft.type === "purchase" ? missingFields : []}
                      source="voice"
                      onSaved={handleSaved}
                      onCancel={handleDiscard}
                      submitLabel="Save Purchase"
                    />
                  )}

                  {activeType === "sales" && (
                    <SalesForm
                      initialData={draft.type === "sales" ? draft : null}
                      missingFields={draft.type === "sales" ? missingFields : []}
                      source="voice"
                      onSaved={handleSaved}
                      onCancel={handleDiscard}
                      submitLabel="Save Sales"
                    />
                  )}

                  {activeType === "expense" && (
                    <ExpenseForm
                      initialData={draft.type === "expense" ? draft : null}
                      missingFields={draft.type === "expense" ? missingFields : []}
                      source="voice"
                      onSaved={handleSaved}
                      onCancel={handleDiscard}
                      submitLabel="Save Expense"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
