import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  MapPin,
  ShieldCheck,
  Trash2,
  Zap,
} from "lucide-react";
import { api, ApiError } from "../api/client";
import { DraggablePinMap } from "../components/CaseMap";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { ErrorState, LoadingState } from "../components/States";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidMetalButton } from "../components/ui/LiquidMetal";
import { LiquidGlassPanel } from "../components/ui/WatermelonControls";
import { DotMatrixLoader } from "../components/ui/DotMatrix";
import {
  DarkSpotLampSign,
  PageHeading,
  RoadworkConeSign,
  SchoolZoneSign,
  VerifiedSafeShieldSign,
  WarningTriangleSign,
  ZebraCrossingSign,
} from "../components/ui/RoadSafetySymbols";
import { useToast } from "../components/ui/Toast";
import { celebrateSafety } from "../lib/utils";
import type { NearbyCase, ReportCreateOut } from "../types";

const reportSchema = z.object({
  title: z.string().min(4, "Short title must be at least 4 characters").max(160),
  description: z.string().min(10, "Please describe the hazard (at least 10 characters)"),
  address_note: z.string().max(255).optional(),
});

type ReportFormValues = z.infer<typeof reportSchema>;

const WIZARD_STEPS = [
  { id: 1, label: "Category" },
  { id: 2, label: "Photos" },
  { id: 3, label: "Location" },
  { id: 4, label: "Duplicates" },
  { id: 5, label: "Details" },
  { id: 6, label: "Submit" },
];

function CategorySymbol({ categoryKey }: { categoryKey: string }) {
  switch (categoryKey) {
    case "missing_crossing":
    case "faded_crossing":
      return <ZebraCrossingSign className="w-7 h-7 shrink-0" />;
    case "poor_lighting":
      return <DarkSpotLampSign className="w-7 h-7 shrink-0" />;
    case "obstruction_into_traffic":
    case "pothole":
      return <RoadworkConeSign className="w-7 h-7 shrink-0" />;
    case "blocked_footpath":
    case "damaged_footpath":
      return <SchoolZoneSign className="w-7 h-7 shrink-0" />;
    default:
      return <WarningTriangleSign className="w-7 h-7 shrink-0" />;
  }
}

export function ReportPage() {
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { data: meta, isLoading: metaLoading, isError: metaError, refetch: refetchMeta } = useQuery({
    queryKey: ["meta"],
    queryFn: api.getMeta,
  });

  const [step, setStep] = useState<number>(1);
  const [category, setCategory] = useState<string>(searchParams.get("category") || "");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [lat, setLat] = useState<number>(() => Number(searchParams.get("lat")) || 22.7196);
  const [lng, setLng] = useState<number>(() => Number(searchParams.get("lng")) || 75.8577);
  const [gpsStatus, setGpsStatus] = useState<string>("");
  const [isStationary, setIsStationary] = useState<boolean>(false);
  const [speedNote, setSpeedNote] = useState<string>("Checking device motion...");
  const [nearby, setNearby] = useState<NearbyCase[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [joinCaseId, setJoinCaseId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ReportCreateOut | null>(null);
  const [copied, setCopied] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<ReportFormValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: {
      title: searchParams.get("title") || "",
      description: "",
      address_note: "",
    },
  });

  useEffect(() => {
    if (!navigator.geolocation) {
      setIsStationary(true);
      setSpeedNote("GPS speed unavailable; confirm you are parked before quick report.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const spd = pos.coords.speed;
        if (spd === null || spd <= 1.5) {
          setIsStationary(true);
          setSpeedNote("Stationary verified · One-tap delivery rider quick report unlocked");
        } else {
          setIsStationary(false);
          setSpeedNote(`Moving (${spd.toFixed(1)} m/s) · Stop safely before reporting`);
        }
      },
      () => {
        setIsStationary(true);
        setSpeedNote("Using pinned ward coordinates · One-tap quick report ready");
      },
      { enableHighAccuracy: true, timeout: 4000 }
    );
  }, []);

  const submitQuickReport = async (catKey: string, catLabel: string) => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("category", catKey);
      fd.append("title", `Quick report: ${catLabel}`);
      fd.append("description", `Delivery rider quick report for ${catLabel} while stationary.`);
      fd.append("lat", String(lat));
      fd.append("lng", String(lng));
      fd.append("address_note", "Quick GPS report");
      const res = await api.submitReport(fd);
      setResult(res);
      setStep(7);
      toast(`Quick report filed as ${res.public_id}`, "success");
      celebrateSafety("REPORTED!");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Quick report failed.";
      setSubmitError(msg);
      toast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (metaLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <LoadingState message="Loading report console..." />
      </div>
    );
  }
  if (metaError || !meta) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <ErrorState message="Could not load categories." onRetry={() => refetchMeta()} />
      </div>
    );
  }

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    const combined = [...files, ...selected].slice(0, 3);
    setFiles(combined);
    setPreviews(combined.map((f) => URL.createObjectURL(f)));
  };

  const removeFile = (idx: number) => {
    const next = files.filter((_, i) => i !== idx);
    setFiles(next);
    setPreviews(next.map((f) => URL.createObjectURL(f)));
  };

  const useGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus("GPS is not supported on this browser. Please drag the pin.");
      return;
    }
    setGpsStatus("Acquiring high-accuracy GPS...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus("Location locked from device GPS.");
        toast("GPS coordinates updated.", "info");
      },
      () => {
        setGpsStatus("Could not read GPS. Please drag the pin on the map.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const checkDuplicatesAndNext = async () => {
    setNearbyLoading(true);
    try {
      const found = await api.getNearbyCases(lat, lng, category);
      setNearby(found);
      setJoinCaseId(null);
      setStep(4);
    } catch {
      setNearby([]);
      setStep(4);
    } finally {
      setNearbyLoading(false);
    }
  };

  const onFinalSubmit = async () => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      const vals = getValues();
      const fd = new FormData();
      fd.append("category", category);
      fd.append("title", vals.title);
      fd.append("description", vals.description);
      fd.append("lat", String(lat));
      fd.append("lng", String(lng));
      fd.append("address_note", vals.address_note || "");
      if (joinCaseId) {
        fd.append("join_case_id", joinCaseId);
      }
      files.forEach((f) => fd.append("photos", f));
      const res = await api.submitReport(fd);
      setResult(res);
      setStep(7);
      toast(`Case ${res.public_id} submitted successfully!`, "success");
      celebrateSafety("REPORTED!");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to submit report. Please try again.";
      setSubmitError(msg);
      toast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const copyTracking = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.tracking_code);
    setCopied(true);
    toast("Private tracking code copied to clipboard.", "success");
    setTimeout(() => setCopied(false), 2000);
  };

  const selectedCat = meta.categories.find((c) => c.key === category);
  const progressPct = Math.min(100, Math.round((Math.min(step, 6) / 6) * 100));

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Executive Header + 6-Step Animated Progress Stepper */}
      <LiquidGlassPanel className="space-y-4">
        <PageHeading
          eyebrow="CITIZEN HAZARD INTAKE · NO LOGIN REQUIRED"
          title="Report a Road Danger"
          subtitle="Pin any pothole, missing crossing, dark spot, or blocked footpath in ~60 seconds with automatic privacy protection."
          symbol={<WarningTriangleSign className="w-8 h-8" />}
          actions={
            step < 7 ? (
              <div className="flex items-center gap-2 rounded-2xl bg-[#07122b] text-white px-4 py-2 shadow-md">
                <span className="font-mono text-xs font-bold text-amber-300">
                  STEP {step} / 6
                </span>
                <span className="text-[11px] font-mono text-slate-400">{progressPct}%</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Recorded</span>
              </div>
            )
          }
        />

        {step < 7 && (
          <div className="space-y-2 pt-1">
            <div className="h-1.5 w-full rounded-full bg-slate-200/90 overflow-hidden">
              <motion.div
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={{ type: "spring", stiffness: 260, damping: 28 }}
                className="h-full rounded-full bg-gradient-to-r from-[#1D4ED8] via-sky-500 to-emerald-500"
              />
            </div>
            <ol className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-[11px]">
              {WIZARD_STEPS.map((s) => {
                const done = step > s.id;
                const current = step === s.id;
                return (
                  <li
                    key={s.id}
                    className={`flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold transition-colors ${
                      current
                        ? "bg-blue-50 border border-blue-200 text-[#1D4ED8]"
                        : done
                          ? "text-emerald-700"
                          : "text-slate-400"
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full inline-flex items-center justify-center text-[10px] font-mono font-bold ${
                        current
                          ? "bg-[#1D4ED8] text-white"
                          : done
                            ? "bg-emerald-500 text-white"
                            : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      {done ? "✓" : s.id}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </LiquidGlassPanel>

      {/* Step 1: Quick Report Console + Interactive Category Grid */}
      {step === 1 && (
        <div className="space-y-5">
          {/* Obsidian Delivery Rider One-Tap Quick Report Console */}
          <section className="pp-liquid-glass-dark rounded-2xl border border-white/15 p-5 text-white space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <DotMatrixLoader
                  pattern={isStationary ? "radar-arc" : "pulse-ladder"}
                  tone={isStationary ? "emerald" : "amber"}
                  size={4}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                    <h2 className="font-display text-sm font-bold text-white tracking-tight">
                      Delivery Rider One-Tap Quick Report
                    </h2>
                  </div>
                  <p className="text-[11px] font-mono text-slate-300 mt-0.5">{speedNote}</p>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider border ${
                  isStationary
                    ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                    : "bg-amber-500/20 border-amber-400/40 text-amber-200"
                }`}
              >
                {isStationary ? "Stationary Ready" : "Motion Guard"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { k: "pothole", l: "Pothole", Icon: RoadworkConeSign },
                { k: "obstruction_into_traffic", l: "Missing Barrier / Obstruction", Icon: WarningTriangleSign },
                { k: "poor_lighting", l: "Dark Spot", Icon: DarkSpotLampSign },
              ].map((q) => {
                const QIcon = q.Icon;
                return (
                  <button
                    key={q.k}
                    type="button"
                    disabled={!isStationary || submitting}
                    onClick={() => submitQuickReport(q.k, q.l)}
                    className="group min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 hover:border-amber-300/60 text-left text-xs font-bold text-white disabled:opacity-40 transition-all"
                  >
                    <QIcon className="w-6 h-6 shrink-0 group-hover:scale-110 transition-transform" />
                    <span className="leading-snug">Quick: {q.l}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Main Category Grid */}
          <TextureCard accent="cobalt" beam innerClassName="p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#07122b]">
                  1. What kind of danger is it?
                </h2>
                <p className="text-xs text-slate-500">
                  Higher base severity routes directly into accelerated agency SLA &amp; Proof of Safety.
                </p>
              </div>
              {selectedCat && (
                <span className="rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-bold text-[#1D4ED8]">
                  Selected: {selectedCat.label}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {meta.categories.map((cat) => {
                const active = category === cat.key;
                const highSev = cat.seriousness >= 80;
                const medSev = cat.seriousness >= 65 && cat.seriousness < 80;
                const barColor = highSev
                  ? "bg-gradient-to-r from-red-500 to-rose-600"
                  : medSev
                    ? "bg-gradient-to-r from-amber-400 to-orange-500"
                    : "bg-gradient-to-r from-blue-500 to-sky-500";
                const badgeColor = highSev
                  ? "bg-red-50 text-[#B91C1C] border-red-200"
                  : medSev
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-blue-50 text-[#1D4ED8] border-blue-200";

                return (
                  <motion.button
                    key={cat.key}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => setCategory(cat.key)}
                    className={`group relative rounded-2xl border-2 p-4 text-left transition-all space-y-2.5 ${
                      active
                        ? "border-[#1D4ED8] bg-gradient-to-br from-blue-50 via-white to-sky-50/70 shadow-md shadow-blue-900/10"
                        : "border-slate-200/90 bg-white/95 hover:border-blue-300 hover:shadow-sm"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <CategorySymbol categoryKey={cat.key} />
                        <span className="font-display font-bold text-sm text-[#07122b]">
                          {cat.label}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full border text-[11px] font-mono font-bold ${badgeColor}`}
                      >
                        {cat.seriousness}
                      </span>
                    </div>

                    {/* Visual Severity Meter Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500">
                        <span>Base Severity Index</span>
                        <span className="font-mono">{cat.seriousness} / 100</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${cat.seriousness}%` }}
                        />
                      </div>
                    </div>

                    {active && (
                      <span className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-[#1D4ED8] text-white flex items-center justify-center shadow-md border-2 border-white">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200/70">
              <LiquidMetalButton
                variant="cobalt"
                size="md"
                disabled={!category}
                onClick={() => setStep(2)}
              >
                <span>Continue to Photo</span>
                <ArrowRight className="w-4 h-4" />
              </LiquidMetalButton>
            </div>
          </TextureCard>
        </div>
      )}

      {/* Step 2: Photo */}
      {step === 2 && (
        <TextureCard accent="cobalt" beam innerClassName="p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-extrabold text-[#07122b]">
              2. Add photos (optional, up to 3)
            </h2>
            <p className="text-sm text-slate-600">
              JPG, PNG or WebP (max 8 MB each). EXIF GPS metadata is automatically stripped for privacy; citizen photos stay private until admin review.
            </p>
          </div>

          <label className="group flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#1D4ED8] bg-slate-50/70 hover:bg-blue-50/40 p-7 cursor-pointer transition-all text-center">
            <div className="h-12 w-12 rounded-2xl bg-[#07122b] text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
              <Camera className="w-6 h-6 text-amber-300" aria-hidden="true" />
            </div>
            <div className="text-sm font-bold text-[#07122b]">Click to attach street photos</div>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Faces &amp; license plates reviewed before public display</span>
            </div>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleFilesChange}
              className="sr-only"
            />
          </label>

          {previews.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              {previews.map((src, i) => (
                <div key={src} className="relative border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <img src={src} alt={`Preview ${i + 1}`} className="w-full h-32 object-cover" />
                  <button
                    type="button"
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => removeFile(i)}
                    className="absolute top-1.5 right-1.5 w-8 h-8 rounded-lg bg-white/95 border border-slate-200 flex items-center justify-center text-[#B91C1C] shadow-sm hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-between pt-2 border-t border-slate-200/70">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <LiquidMetalButton variant="cobalt" size="md" onClick={() => setStep(3)}>
              <span>Continue to Location</span>
              <ArrowRight className="w-4 h-4" />
            </LiquidMetalButton>
          </div>
        </TextureCard>
      )}

      {/* Step 3: Location */}
      {step === 3 && (
        <TextureCard accent="cobalt" beam innerClassName="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#07122b]">
                3. Pin the exact location
              </h2>
              <p className="text-xs text-slate-500">
                Click the map or drag the blue pin to mark the exact hazard spot.
              </p>
            </div>
            <button
              type="button"
              onClick={useGps}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#07122b] hover:bg-[#133575] text-white text-xs font-bold shadow-sm transition-colors"
            >
              <Crosshair className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>Use my GPS</span>
            </button>
          </div>
          {gpsStatus && <p className="text-xs font-medium text-[#1D4ED8]">{gpsStatus}</p>}

          <DraggablePinMap
            lat={lat}
            lng={lng}
            onChange={(newLat, newLng) => {
              setLat(newLat);
              setLng(newLng);
            }}
          />

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="block">
              <span className="text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                Latitude
              </span>
              <input
                type="number"
                step="0.000001"
                value={lat}
                onChange={(e) => setLat(Number(e.target.value))}
                className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white font-mono font-semibold shadow-sm"
              />
            </label>
            <label className="block">
              <span className="text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                Longitude
              </span>
              <input
                type="number"
                step="0.000001"
                value={lng}
                onChange={(e) => setLng(Number(e.target.value))}
                className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white font-mono font-semibold shadow-sm"
              />
            </label>
          </div>

          <div className="flex justify-between pt-2 border-t border-slate-200/70">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <LiquidMetalButton
              variant="cobalt"
              size="md"
              disabled={nearbyLoading}
              onClick={checkDuplicatesAndNext}
            >
              <span>{nearbyLoading ? "Scanning 30 m radius..." : "Check Nearby Cases"}</span>
              <ArrowRight className="w-4 h-4" />
            </LiquidMetalButton>
          </div>
        </TextureCard>
      )}

      {/* Step 4: Possible duplicates */}
      {step === 4 && (
        <TextureCard accent="amber" beam innerClassName="p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-lg font-extrabold text-[#07122b]">
            4. Possible duplicates within 30 m
          </h2>
          {nearby.length === 0 ? (
            <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 text-sm text-emerald-900 font-medium flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>No open cases of this category were found within 30 m. Ready to open a new case.</span>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-700">
                Similar open hazards already exist nearby. Join one to boost its priority score, or create a separate case.
              </p>
              {nearby.map((c) => {
                const selected = joinCaseId === c.public_id;
                return (
                  <div
                    key={c.public_id}
                    className={`p-4 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                      selected ? "border-[#1D4ED8] bg-blue-50/70" : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-[#07122b]">{c.public_id}</span>
                        <PriorityBadge band={c.priority_band} />
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="text-sm font-bold text-slate-900">{c.title}</div>
                      <div className="text-xs text-slate-500">
                        {c.distance_m} m away · {c.supporters_count} supporter(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setJoinCaseId(selected ? null : c.public_id)}
                      className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold border shrink-0 transition-colors ${
                        selected
                          ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                          : "bg-white text-[#07122b] border-slate-200 hover:border-blue-300"
                      }`}
                    >
                      {selected ? "Selected to Join" : "Join this case"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-between pt-2 border-t border-slate-200/70">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <LiquidMetalButton variant="cobalt" size="md" onClick={() => setStep(5)}>
              <span>{joinCaseId ? `Continue Joining ${joinCaseId}` : "Create New Case"}</span>
              <ArrowRight className="w-4 h-4" />
            </LiquidMetalButton>
          </div>
        </TextureCard>
      )}

      {/* Step 5: Description */}
      {step === 5 && (
        <TextureCard accent="cobalt" beam innerClassName="p-5 sm:p-6">
          <form onSubmit={handleSubmit(() => setStep(6))} className="space-y-4">
            <h2 className="font-display text-lg font-extrabold text-[#07122b]">
              5. Describe the danger
            </h2>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Short title
              </span>
              <input
                type="text"
                placeholder="e.g. Missing zebra crossing outside Demo School A"
                {...register("title")}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-medium shadow-sm"
              />
              {errors.title && (
                <p className="text-xs font-semibold text-[#B91C1C]">{errors.title.message}</p>
              )}
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                What makes it unsafe for riders or walkers?
              </span>
              <textarea
                rows={3}
                placeholder="Explain visibility, speed, footpath blockage, or surface damage..."
                {...register("description")}
                className="w-full p-3.5 rounded-xl border border-slate-200 bg-white text-sm shadow-sm"
              />
              {errors.description && (
                <p className="text-xs font-semibold text-[#B91C1C]">{errors.description.message}</p>
              )}
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Landmark / Address note (optional)
              </span>
              <input
                type="text"
                placeholder="e.g. Opposite Gate 2, MG Road"
                {...register("address_note")}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm shadow-sm"
              />
            </label>

            <div className="flex justify-between pt-2 border-t border-slate-200/70">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <LiquidMetalButton type="submit" variant="cobalt" size="md">
                <span>Review Report</span>
                <ArrowRight className="w-4 h-4" />
              </LiquidMetalButton>
            </div>
          </form>
        </TextureCard>
      )}

      {/* Step 6: Review */}
      {step === 6 && (
        <TextureCard accent="emerald" beam innerClassName="p-5 sm:p-6 space-y-5">
          <h2 className="font-display text-lg font-extrabold text-[#07122b]">
            6. Review &amp; Submit
          </h2>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm border border-slate-200/90 rounded-2xl p-4 bg-slate-50/80">
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Category</dt>
              <dd className="font-bold text-[#07122b] mt-0.5">{selectedCat?.label || category}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Action</dt>
              <dd className="font-bold text-[#07122b] mt-0.5">
                {joinCaseId ? `Join existing case ${joinCaseId}` : "Create new live case"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Location</dt>
              <dd className="font-mono font-semibold text-slate-800 mt-0.5 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                {lat.toFixed(5)}, {lng.toFixed(5)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Photos</dt>
              <dd className="font-bold text-[#07122b] mt-0.5">{files.length} attached</dd>
            </div>
            <div className="sm:col-span-2 pt-2 border-t border-slate-200/80">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Title</dt>
              <dd className="font-bold text-[#07122b] mt-0.5">{getValues("title")}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Description</dt>
              <dd className="text-slate-700 mt-0.5 leading-relaxed">{getValues("description")}</dd>
            </div>
          </dl>

          {submitError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-[#B91C1C] font-semibold flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex justify-between pt-2 border-t border-slate-200/70">
            <button
              type="button"
              onClick={() => setStep(5)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <LiquidMetalButton
              variant="emerald"
              size="lg"
              disabled={submitting}
              onClick={onFinalSubmit}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{submitting ? "Submitting..." : "Submit Danger Report"}</span>
            </LiquidMetalButton>
          </div>
        </TextureCard>
      )}

      {/* Step 7: Success */}
      {step === 7 && result && (
        <TextureCard accent="emerald" beam innerClassName="p-6 sm:p-7 space-y-5">
          <div className="flex items-start gap-3.5">
            <VerifiedSafeShieldSign className="w-10 h-10 shrink-0" />
            <div className="space-y-1">
              <div className="font-mono text-xs font-bold text-emerald-700 uppercase tracking-widest">
                Report Recorded Successfully
              </div>
              <h2 className="font-display text-2xl font-extrabold text-[#07122b]">
                Case {result.public_id}
              </h2>
              <p className="text-sm text-slate-600">{result.message}</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950 text-white border border-slate-800 space-y-2.5">
            <div className="text-xs font-mono uppercase tracking-wider text-amber-300">
              Your Private Tracking Code (save to verify or reject the repair)
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <code className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-base font-mono font-bold tracking-widest text-emerald-300">
                {result.tracking_code}
              </code>
              <button
                type="button"
                onClick={copyTracking}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-sm font-semibold text-white transition-colors"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? "Copied!" : "Copy code"}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <LiquidMetalButton to={`/cases/${result.public_id}`} variant="cobalt" size="md">
              <span>View Case Page</span>
              <ArrowRight className="w-4 h-4" />
            </LiquidMetalButton>
            <Link
              to={`/track?code=${encodeURIComponent(result.tracking_code)}`}
              className="min-h-[44px] inline-flex items-center justify-center px-5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold text-[#07122b]"
            >
              Open Track Page
            </Link>
          </div>
        </TextureCard>
      )}
    </div>
  );
}
