import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { useQuery } from "@tanstack/react-query";
import { Camera as CameraIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { scanApi, suppliersApi } from "../api/client";
import { formatINR, formatMoney } from "../utils/format";
import { queryKeys } from "../queryKeys";
import AlertBanner from "./AlertBanner";
import ExpenseForm, { formatExpenseCategory } from "./ExpenseForm";
import MobileEntryReview from "./MobileEntryReview";
import PurchaseForm from "./PurchaseForm";
import SalesForm from "./SalesForm";

export default function ScanAssistant({ openTrigger, onSuccessBanner }) {
  const navigate = useNavigate();
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [mobileStage, setMobileStage] = useState("source");
  const [mobileStatus, setMobileStatus] = useState({
    ready: false,
    reason: "Fill the required fields to save.",
    billTotal: "",
    saving: false,
  });

  const [previewUrl, setPreviewUrl] = useState(null);
  const [photoCollapsed, setPhotoCollapsed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState(false);

  const [docType, setDocType] = useState(null);
  const [draft, setDraft] = useState(null);
  const [activeType, setActiveType] = useState("purchase");
  const suppliersQuery = useQuery({
    queryKey: queryKeys.suppliers,
    queryFn: suppliersApi.list,
    enabled: modalOpen,
  });
  const suppliers = suppliersQuery.data || [];

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const selectedFileRef = useRef(null);
  const parseControllerRef = useRef(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const updateViewport = (event) => setIsMobile(event.matches);
    mediaQuery.addEventListener("change", updateViewport);
    return () => mediaQuery.removeEventListener("change", updateViewport);
  }, []);

  // Allow sidebar "Scan bill" item to open the modal
  useEffect(() => {
    if (openTrigger > 0) {
      setError(null);
      if (window.matchMedia("(max-width: 767px)").matches) setMobileStage("source");
      setModalOpen(true);
    }
  }, [openTrigger]);

  // Revoke object URL on change/unmount
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function handleImageFile(file) {
    if (!file) return;

    setCameraPermissionDenied(false);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setPhotoCollapsed(false);
    setZoomed(false);
    setDraft(null);
    setDocType(null);
    setError(null);
    setModalOpen(true);
    selectedFileRef.current = file;
    if (isMobile) {
      setMobileStage("preview");
      setLoading(false);
      return;
    }
    setLoading(true);

    try {
      const res = await scanApi.parseImage(file);
      setDocType(res.doc_type || "unclear");
      setDraft(res.draft || null);
      if (res.draft?.type && res.draft.type !== "unclear") {
        setActiveType(res.draft.type);
      }
    } catch (err) {
      setError(err.message || "Could not scan bill photo. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function readSelectedPhoto() {
    const file = selectedFileRef.current;
    if (!file) {
      setError("Choose a bill photo first.");
      setMobileStage("source");
      return;
    }
    setMobileStage("reading");
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    parseControllerRef.current = controller;
    try {
      const res = await scanApi.parseImage(file, { signal: controller.signal });
      const nextType = res.doc_type || "unclear";
      setDocType(nextType);
      setDraft(res.draft || null);
      if (res.draft?.type && res.draft.type !== "unclear") setActiveType(res.draft.type);
      setMobileStage(nextType === "unclear" || res.draft?.type === "unclear" ? "unclear" : "review");
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.message || "The bill reader is busy right now. Please try again in a minute.");
        setMobileStage("error");
      }
    } finally {
      if (parseControllerRef.current === controller) {
        parseControllerRef.current = null;
        setLoading(false);
      }
    }
  }

  async function handleFileSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    await handleImageFile(file);
  }

  async function compressImage(blob) {
    const image = await createImageBitmap(blob);
    const maxDimension = 1200;
    const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();

    const compressed = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error("Could not compress bill photo.")),
        "image/jpeg",
        0.8
      );
    });
    return new File([compressed], "bill.jpg", { type: "image/jpeg" });
  }

  async function selectNativePhoto(source = CameraSource.Prompt) {
    setCameraPermissionDenied(false);
    try {
      const photo = await Camera.getPhoto({
        quality: 90,
        allowEditing: false,
        correctOrientation: true,
        resultType: CameraResultType.Uri,
        source,
      });
      if (!photo.webPath) throw new Error("Could not load the selected bill photo.");
      const response = await fetch(photo.webPath);
      if (!response.ok) throw new Error("Could not load the selected bill photo.");
      await handleImageFile(await compressImage(await response.blob()));
    } catch (err) {
      if (/cancelled/i.test(err.message || "")) return;
      const denied = /permission|denied/i.test(err.message || "");
      setCameraPermissionDenied(Capacitor.isNativePlatform() && denied);
      setError(denied && Capacitor.isNativePlatform()
        ? "Allow camera in Settings to scan bills"
        : err.message || "Could not scan bill photo. Please try again.");
      setModalOpen(true);
    }
  }

  function chooseCamera() {
    if (Capacitor.isNativePlatform()) {
      selectNativePhoto(CameraSource.Camera);
    } else {
      cameraInputRef.current?.click();
    }
  }

  function chooseGallery() {
    if (Capacitor.isNativePlatform()) {
      selectNativePhoto(CameraSource.Photos);
    } else {
      galleryInputRef.current?.click();
    }
  }

  useEffect(() => {
    if (!modalOpen) return;
    const closeOnBack = () => {
      if (zoomed) setZoomed(false);
      else handleDiscard();
    };
    window.addEventListener("ledger:back-button", closeOnBack);
    return () => window.removeEventListener("ledger:back-button", closeOnBack);
  }, [modalOpen, previewUrl, zoomed]);

  function handleDiscard() {
    parseControllerRef.current?.abort();
    parseControllerRef.current = null;
    setModalOpen(false);
    setLoading(false);
    setError(null);
    setCameraPermissionDenied(false);
    setDraft(null);
    setDocType(null);
    setMobileStage("source");
    setZoomed(false);
    setMobileStatus({
      ready: false,
      reason: "Fill the required fields to save.",
      billTotal: "",
      saving: false,
    });
    selectedFileRef.current = null;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  }

  function handleSaved(saved) {
    const formatSavedMoney = isMobile ? formatMoney : formatINR;
    let banner = "Scanned entry saved.";
    if (activeType === "purchase") {
      banner = `Scanned purchase saved for ${saved.supplier_name || "supplier"} (${formatSavedMoney(saved.bill_total)}).`;
    } else if (activeType === "sales") {
      banner = `Scanned ${saved.period_type} sales saved for ${saved.entry_date} (${formatSavedMoney(saved.total_sales)}).`;
    } else if (activeType === "expense") {
      banner = `Scanned ${formatExpenseCategory(saved.category)} expense saved (${formatSavedMoney(saved.amount)}).`;
    }

    handleDiscard();
    if (onSuccessBanner) {
      onSuccessBanner(banner);
    }
    window.dispatchEvent(new CustomEvent("ledger:entry-saved"));
  }

  const allNotes = Array.isArray(draft?.confidence_notes) ? draft.confidence_notes : [];
  const mismatchNotes = allNotes.filter((n) => n.toLowerCase().includes("does not match"));
  const otherNotes = allNotes.filter((n) => !n.toLowerCase().includes("does not match"));
  const missingFields = Array.isArray(draft?.missing_fields) ? draft.missing_fields : [];
  const isUnclear = docType === "unclear" || draft?.type === "unclear";

  return (
    <>
      {/* Hidden file inputs: camera (environment) + gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Floating Scan Bill Camera Button (next to floating mic on all pages) */}
      <button
        type="button"
        onClick={() => Capacitor.isNativePlatform()
          ? selectNativePhoto(CameraSource.Prompt)
          : cameraInputRef.current?.click()}
        aria-label="Scan bill photo"
        title="Scan bill photo"
        className="fixed right-20 bottom-4 z-40 hidden h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-emerald-700 active:scale-95 sm:right-24 sm:bottom-6 md:flex"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-6 w-6"
        >
          <path d="M9 3a1 1 0 0 0-.894.553L7.382 5H5a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3h-2.382l-.724-1.447A1 1 0 0 0 15 3H9Zm3 5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" />
        </svg>
      </button>

      {modalOpen && isMobile && (
        <div
          data-native-modal
          className="fixed inset-0 z-50 flex flex-col bg-slate-50"
          style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        >
          <header className="flex min-h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
            <h2 className="text-xl font-semibold text-slate-900">
              {mobileStage === "source"
                ? "Scan bill"
                : mobileStage === "preview"
                  ? "Check photo"
                  : mobileStage === "reading"
                    ? "Reading bill"
                    : mobileStage === "error"
                      ? "Scan failed"
                      : mobileStage === "unclear"
                        ? "Photo unclear"
                        : "Review bill"}
            </h2>
            <button type="button" onClick={handleDiscard} aria-label="Close scan" className="flex h-11 w-11 items-center justify-center rounded-full text-slate-500">
              <span aria-hidden="true" className="text-2xl">×</span>
            </button>
          </header>

          {mobileStage === "source" && (
            <div className="fixed inset-0 z-10 flex items-end bg-slate-950/40" onClick={handleDiscard}>
              <section
                role="dialog"
                aria-modal="true"
                aria-label="Choose bill photo source"
                className="w-full space-y-3 rounded-t-2xl bg-white px-4 pb-6 pt-3"
                style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300" />
                <h3 className="text-base font-semibold text-slate-900">Add bill photo</h3>
                <button type="button" onClick={chooseCamera} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-slate-200 px-4 text-left text-sm font-medium text-slate-800">
                  <CameraIcon aria-hidden="true" size={20} /> Take photo
                </button>
                <button type="button" onClick={chooseGallery} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-slate-200 px-4 text-left text-sm font-medium text-slate-800">
                  <span aria-hidden="true">▧</span> Choose from gallery
                </button>
                <p className="text-xs text-slate-500">Flat bill, good light, all edges visible</p>
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                {cameraPermissionDenied && (
                  <button type="button" onClick={() => window.BvlNative?.openAppSettings()} className="min-h-11 text-sm font-semibold text-indigo-700 underline">
                    Open app settings
                  </button>
                )}
              </section>
            </div>
          )}

          {mobileStage === "preview" && (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
              {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
              {previewUrl && <img src={previewUrl} alt="Bill photo preview" className="max-h-[65vh] w-full rounded-xl border border-slate-200 bg-white object-contain" />}
              <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                <button type="button" onClick={chooseCamera} className="min-h-12 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700">Retake</button>
                <button type="button" onClick={readSelectedPhoto} disabled={!previewUrl} className="min-h-12 rounded-xl bg-indigo-600 text-sm font-semibold text-white disabled:opacity-50">Use photo</button>
              </div>
              <button type="button" onClick={chooseGallery} className="mt-2 min-h-11 text-sm font-medium text-indigo-700">Choose another photo</button>
            </div>
          )}

          {mobileStage === "reading" && (
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {previewUrl && (
                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                  <img src={previewUrl} alt="Reading bill photo" className="max-h-56 w-full object-contain opacity-40" />
                  <p className="absolute inset-0 flex items-center justify-center text-base font-semibold text-white">Reading bill…</p>
                </div>
              )}
              <p className="my-3 text-center text-xs text-slate-600">This can take up to 30 seconds.</p>
              <div role="status" aria-label="Reading bill" className="space-y-3">
                {[1, 2, 3, 4].map((row) => <div key={row} className="h-14 animate-pulse rounded-xl bg-slate-200" />)}
              </div>
              <button type="button" onClick={handleDiscard} className="mt-4 min-h-12 w-full rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700">Cancel</button>
            </div>
          )}

          {mobileStage === "error" && (
            <div className="flex flex-1 flex-col justify-center p-5">
              <section className="space-y-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-950">
                <p role="alert" className="text-sm font-medium">
                  {error || "The bill reader is busy right now. Please try again in a minute."}
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={readSelectedPhoto}
                    className="min-h-12 w-full rounded-xl bg-indigo-600 text-sm font-semibold text-white"
                  >
                    Try again
                  </button>
                  <button
                    type="button"
                    onClick={chooseGallery}
                    className="min-h-12 w-full rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700"
                  >
                    Choose another photo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleDiscard();
                      navigate("/purchases", { state: { openNew: true } });
                    }}
                    className="min-h-11 w-full rounded-xl text-sm font-semibold text-indigo-700"
                  >
                    Enter manually
                  </button>
                </div>
              </section>
            </div>
          )}

          {mobileStage === "unclear" && (
            <div className="flex flex-1 flex-col justify-center p-5">
              <section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
                <h3 className="text-base font-semibold">We couldn’t read this photo clearly</h3>
                <p className="text-sm">{allNotes[0] || "Try a flatter bill, brighter light, and include all edges."}</p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button type="button" onClick={chooseCamera} className="min-h-12 rounded-xl bg-indigo-600 text-sm font-semibold text-white">Retake</button>
                  <button type="button" onClick={chooseGallery} className="min-h-12 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700">Choose another</button>
                </div>
              </section>
            </div>
          )}

          {mobileStage === "review" && draft && (
            <MobileEntryReview
              draft={draft}
              activeType={activeType}
              setActiveType={setActiveType}
              showTranscript={false}
              hints={otherNotes}
              missingFields={missingFields}
              mismatchNotes={mismatchNotes}
              suppliers={suppliers}
              error={error}
              onCancel={handleDiscard}
              mobileStatus={{
                ...mobileStatus,
                onChange: setMobileStatus,
                onSaved: handleSaved,
              }}
              source="scan"
              photoThumbnail={previewUrl}
              onPreviewImage={() => setZoomed(true)}
            />
          )}
        </div>
      )}

      {/* Scan Review Modal */}
      {modalOpen && !isMobile && (
        <div
          data-native-modal
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
        >
          <div className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-t-2xl bg-slate-50 shadow-2xl sm:rounded-2xl">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Scan Bill</h2>
                <p className="text-xs text-slate-500">
                  Check the extracted fields against your bill photo before saving.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={chooseCamera}
                  disabled={loading}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                >
                  📷 Retake
                </button>
                <button
                  type="button"
                  onClick={chooseGallery}
                  disabled={loading}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  🖼 Gallery
                </button>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  ✕ Close
                </button>
              </div>
            </div>

            <div className="space-y-4 p-4 sm:p-6">
              <AlertBanner type="error">
                {error}
                {cameraPermissionDenied && (
                  <button
                    type="button"
                    onClick={() => window.BvlNative?.openAppSettings()}
                    className="ml-2 font-semibold underline"
                  >
                    Open app settings
                  </button>
                )}
              </AlertBanner>

              {/* Empty state when opened from sidebar without a photo yet */}
              {!previewUrl && !loading && (
                <div className="flex flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed border-slate-300 bg-white p-8 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    Take a clear photo of a purchase bill, sales slip, or expense receipt.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={chooseCamera}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                    >
                      📷 Take Photo
                    </button>
                    <button
                      type="button"
                      onClick={chooseGallery}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      🖼 Choose from Gallery
                    </button>
                  </div>
                </div>
              )}

              {/* Preview + Loading / Review Layout */}
              {previewUrl && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Photo Column (collapsible on mobile, sticky side-by-side on desktop) */}
                  <div className="lg:col-span-5">
                    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs lg:sticky lg:top-20">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Bill Photo (tap to zoom)
                        </span>
                        <button
                          type="button"
                          onClick={() => setPhotoCollapsed((c) => !c)}
                          className="text-xs font-semibold text-indigo-600 lg:hidden"
                        >
                          {photoCollapsed ? "Show photo" : "Hide photo"}
                        </button>
                      </div>
                      {!photoCollapsed && (
                        <button
                          type="button"
                          onClick={() => setZoomed(true)}
                          className="block w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100 focus:outline-none"
                          title="Tap to zoom"
                        >
                          <img
                            src={previewUrl}
                            alt="Uploaded bill preview"
                            className="max-h-72 w-full object-contain lg:max-h-[65vh]"
                          />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Loading / Unclear / Form */}
                  <div className="space-y-4 lg:col-span-7">
                    {loading && (
                      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-8 text-center text-emerald-900">
                        <div className="flex items-center gap-3 text-sm font-semibold">
                          <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                          <span>Reading bill…</span>
                        </div>
                        <p className="text-xs text-emerald-700">
                          This may take up to 30 seconds for handwritten or detailed bills.
                        </p>
                      </div>
                    )}

                    {!loading && isUnclear && (
                      <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
                        <h3 className="text-sm font-bold">Could not read this photo clearly</h3>
                        <p className="text-sm">
                          {allNotes[0] || "Photo is blurry, please retake in good light."}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={chooseCamera}
                            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                          >
                            📷 Retake Photo
                          </button>
                          <button
                            type="button"
                            onClick={chooseGallery}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            🖼 Choose Another
                          </button>
                        </div>
                      </div>
                    )}

                    {!loading && draft && !isUnclear && (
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

                        {/* Prominent Total Mismatch Warning */}
                        {mismatchNotes.length > 0 && (
                          <div className="rounded-lg border-2 border-orange-400 bg-orange-50 px-4 py-3 text-sm text-orange-950 shadow-xs">
                            <div className="font-bold">⚠️ Total mismatch — please check numbers</div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs sm:text-sm">
                              {mismatchNotes.map((note, i) => (
                                <li key={i}>{note}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Missing Fields Summary */}
                        {missingFields.length > 0 && (
                          <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                            <span className="font-semibold">Missing required fields: </span>
                            <span>{missingFields.join(", ")}</span>
                          </div>
                        )}

                        {/* Yellow Confidence Notes */}
                        {otherNotes.length > 0 && (
                          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                            <div className="mb-1 font-semibold">Notes to verify:</div>
                            <ul className="list-disc space-y-0.5 pl-5 text-xs sm:text-sm">
                              {otherNotes.map((note, i) => (
                                <li key={i}>{note}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Reused Tab Form with source="scan" */}
                        {activeType === "purchase" && (
                          <PurchaseForm
                            suppliers={suppliers}
                            initialData={draft.type === "purchase" ? draft : null}
                            missingFields={draft.type === "purchase" ? missingFields : []}
                            source="scan"
                            onSaved={handleSaved}
                            onCancel={handleDiscard}
                            submitLabel="Save Purchase"
                          />
                        )}

                        {activeType === "sales" && (
                          <SalesForm
                            initialData={draft.type === "sales" ? draft : null}
                            missingFields={draft.type === "sales" ? missingFields : []}
                            source="scan"
                            onSaved={handleSaved}
                            onCancel={handleDiscard}
                            submitLabel="Save Sales"
                          />
                        )}

                        {activeType === "expense" && (
                          <ExpenseForm
                            initialData={draft.type === "expense" ? draft : null}
                            missingFields={draft.type === "expense" ? missingFields : []}
                            source="scan"
                            onSaved={handleSaved}
                            onCancel={handleDiscard}
                            submitLabel="Save Expense"
                          />
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Tap-to-Zoom Lightbox */}
      {zoomed && previewUrl && (
        <div
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            onClick={() => setZoomed(false)}
            className="fixed top-4 right-4 rounded-lg bg-white/90 px-3 py-1.5 text-sm font-semibold text-slate-900"
          >
            ✕ Close Zoom
          </button>
          <img
            src={previewUrl}
            alt="Zoomed bill"
            className="max-h-[92vh] max-w-[95vw] object-contain"
            style={{ touchAction: "pinch-zoom" }}
          />
        </div>
      )}
    </>
  );
}
