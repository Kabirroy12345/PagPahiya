import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Crosshair,
  MapPin,
  Trash2,
} from "lucide-react";
import { api, ApiError } from "../api/client";
import { DraggablePinMap } from "../components/CaseMap";
import { PriorityBadge, StatusBadge } from "../components/Badges";
import { ErrorState, LoadingState } from "../components/States";
import type { NearbyCase, ReportCreateOut } from "../types";

const reportSchema = z.object({
  title: z.string().min(4, "Short title must be at least 4 characters").max(160),
  description: z.string().min(10, "Please describe the hazard (at least 10 characters)"),
  address_note: z.string().max(255).optional(),
});

type ReportFormValues = z.infer<typeof reportSchema>;

export function ReportPage() {
  const [searchParams] = useSearchParams();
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
      setSpeedNote("GPS speed unavailable; confirm you are parked before using quick report.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const spd = pos.coords.speed;
        if (spd === null || spd <= 1.5) {
          setIsStationary(true);
          setSpeedNote("Device appears stationary. One-tap delivery rider quick report unlocked.");
        } else {
          setIsStationary(false);
          setSpeedNote(`Moving (${spd.toFixed(1)} m/s). Stop safely before reporting.`);
        }
      },
      () => {
        setIsStationary(true);
        setSpeedNote("Location permission not granted; using pinned coordinates.");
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
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Quick report failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (metaLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <LoadingState message="Loading report form..." />
      </div>
    );
  }
  if (metaError || !meta) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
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
    setGpsStatus("Getting location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus("Location updated from GPS.");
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
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError("Failed to submit report. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const copyTracking = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.tracking_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const selectedCat = meta.categories.find((c) => c.key === category);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B2A5B]">Report a Road Danger</h1>
          <p className="text-sm text-[#64748B]">No account needed. Takes about 60 seconds.</p>
        </div>
        {step < 7 && (
          <span className="text-xs font-semibold text-[#0B2A5B] bg-white border border-[#E2E8F0] px-3 py-1.5 rounded">
            Step {step} of 6
          </span>
        )}
      </div>

      {/* Step 1: Category */}
      {step === 1 && (
        <div className="space-y-4">
          <section className="bg-white border border-[#E2E8F0] rounded p-4 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-bold text-[#0B2A5B]">Delivery Rider One-Tap Quick Report</h2>
              <span className="text-xs text-[#64748B]">{speedNote}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { k: "pothole", l: "Pothole" },
                { k: "obstruction_into_traffic", l: "Missing Barrier / Obstruction" },
                { k: "poor_lighting", l: "Dark Spot" },
              ].map((q) => (
                <button
                  key={q.k}
                  type="button"
                  disabled={!isStationary || submitting}
                  onClick={() => submitQuickReport(q.k, q.l)}
                  className="min-h-[44px] px-3.5 py-2 rounded border border-[#1D4ED8] text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 disabled:opacity-40"
                >
                  Quick: {q.l}
                </button>
              ))}
            </div>
          </section>

          <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#0B2A5B]">1. What kind of danger is it?</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {meta.categories.map((cat) => {
              const active = category === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategory(cat.key)}
                  className={`min-h-[56px] p-3.5 rounded border text-left transition-colors flex items-center justify-between ${
                    active
                      ? "border-[#1D4ED8] bg-blue-50 text-[#0B2A5B]"
                      : "border-[#E2E8F0] bg-white hover:bg-slate-50"
                  }`}
                >
                  <span className="font-medium text-sm">{cat.label}</span>
                  <span className="text-xs text-[#64748B]">Severity {cat.seriousness}</span>
                </button>
              );
            })}
          </div>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={!category}
              onClick={() => setStep(2)}
              className="min-h-[44px] px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-40"
            >
              Continue to Photo
            </button>
          </div>
        </section>
        </div>
      )}

      {/* Step 2: Photo */}
      {step === 2 && (
        <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#0B2A5B]">2. Add photos (optional, up to 3)</h2>
          <p className="text-sm text-[#64748B]">
            JPG, PNG or WebP (max 8 MB each). EXIF location metadata is automatically stripped for privacy; citizen photos stay private until approved by an admin.
          </p>
          <label className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 cursor-pointer text-sm font-medium text-[#0B2A5B]">
            <Camera className="w-4 h-4" aria-hidden="true" />
            <span>Choose photo(s)</span>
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
                <div key={src} className="relative border border-[#E2E8F0] rounded overflow-hidden">
                  <img src={src} alt={`Preview ${i + 1}`} className="w-full h-28 object-cover" />
                  <button
                    type="button"
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => removeFile(i)}
                    className="absolute top-1 right-1 w-8 h-8 rounded bg-white/90 border border-[#E2E8F0] flex items-center justify-center text-[#B91C1C]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[44px] px-4 py-2 rounded border border-[#E2E8F0] text-sm font-medium"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[44px] px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold"
            >
              Continue to Location
            </button>
          </div>
        </section>
      )}

      {/* Step 3: Location */}
      {step === 3 && (
        <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#0B2A5B]">3. Pin the exact location</h2>
            <button
              type="button"
              onClick={useGps}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-sm font-medium text-[#0B2A5B]"
            >
              <Crosshair className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <span>Use my GPS</span>
            </button>
          </div>
          {gpsStatus && <p className="text-xs text-[#64748B]">{gpsStatus}</p>}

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
              <span className="text-[#64748B] font-medium">Latitude</span>
              <input
                type="number"
                step="0.000001"
                value={lat}
                onChange={(e) => setLat(Number(e.target.value))}
                className="mt-1 w-full min-h-[44px] px-3 rounded border border-[#E2E8F0] bg-white"
              />
            </label>
            <label className="block">
              <span className="text-[#64748B] font-medium">Longitude</span>
              <input
                type="number"
                step="0.000001"
                value={lng}
                onChange={(e) => setLng(Number(e.target.value))}
                className="mt-1 w-full min-h-[44px] px-3 rounded border border-[#E2E8F0] bg-white"
              />
            </label>
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[44px] px-4 py-2 rounded border border-[#E2E8F0] text-sm font-medium"
            >
              Back
            </button>
            <button
              type="button"
              disabled={nearbyLoading}
              onClick={checkDuplicatesAndNext}
              className="min-h-[44px] px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50"
            >
              {nearbyLoading ? "Checking nearby..." : "Check Nearby Cases"}
            </button>
          </div>
        </section>
      )}

      {/* Step 4: Possible duplicates */}
      {step === 4 && (
        <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#0B2A5B]">4. Possible duplicates within 30 m</h2>
          {nearby.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              No open cases of this category were found within 30 m. You can create a new case.
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#1E293B]">
                Similar open hazards already exist nearby. Join one to boost its priority, or create a separate case.
              </p>
              {nearby.map((c) => {
                const selected = joinCaseId === c.public_id;
                return (
                  <div
                    key={c.public_id}
                    className={`p-3.5 rounded border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      selected ? "border-[#1D4ED8] bg-blue-50" : "border-[#E2E8F0]"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[#0B2A5B]">{c.public_id}</span>
                        <PriorityBadge band={c.priority_band} />
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="text-sm font-medium">{c.title}</div>
                      <div className="text-xs text-[#64748B]">
                        {c.distance_m} m away · {c.supporters_count} supporter(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setJoinCaseId(selected ? null : c.public_id)}
                      className={`min-h-[44px] px-4 py-2 rounded text-sm font-semibold border shrink-0 ${
                        selected
                          ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                          : "bg-white text-[#0B2A5B] border-[#E2E8F0]"
                      }`}
                    >
                      {selected ? "Selected to Join" : "Join this case"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[44px] px-4 py-2 rounded border border-[#E2E8F0] text-sm font-medium"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(5)}
              className="min-h-[44px] px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold"
            >
              {joinCaseId ? `Continue Joining ${joinCaseId}` : "Create New Case"}
            </button>
          </div>
        </section>
      )}

      {/* Step 5: Description */}
      {step === 5 && (
        <form
          onSubmit={handleSubmit(() => setStep(6))}
          className="bg-white border border-[#E2E8F0] rounded p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-[#0B2A5B]">5. Describe the danger</h2>

          <label className="block space-y-1">
            <span className="text-sm font-medium text-[#1E293B]">Short title</span>
            <input
              type="text"
              placeholder="e.g. Missing zebra crossing outside Demo School A"
              {...register("title")}
              className="w-full min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm"
            />
            {errors.title && <p className="text-xs text-[#B91C1C]">{errors.title.message}</p>}
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium text-[#1E293B]">What makes it unsafe for riders or walkers?</span>
            <textarea
              rows={3}
              placeholder="Explain visibility, speed, footpath blockage, or surface damage..."
              {...register("description")}
              className="w-full p-3 rounded border border-[#E2E8F0] text-sm"
            />
            {errors.description && (
              <p className="text-xs text-[#B91C1C]">{errors.description.message}</p>
            )}
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium text-[#1E293B]">Landmark / Address note (optional)</span>
            <input
              type="text"
              placeholder="e.g. Opposite Gate 2, MG Road"
              {...register("address_note")}
              className="w-full min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm"
            />
          </label>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(4)}
              className="min-h-[44px] px-4 py-2 rounded border border-[#E2E8F0] text-sm font-medium"
            >
              Back
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold"
            >
              Review Report
            </button>
          </div>
        </form>
      )}

      {/* Step 6: Review */}
      {step === 6 && (
        <section className="bg-white border border-[#E2E8F0] rounded p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#0B2A5B]">6. Review &amp; Submit</h2>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm border border-[#E2E8F0] rounded p-4 bg-[#F8FAFC]">
            <div>
              <dt className="text-xs text-[#64748B]">Category</dt>
              <dd className="font-medium">{selectedCat?.label || category}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Action</dt>
              <dd className="font-medium">
                {joinCaseId ? `Join existing case ${joinCaseId}` : "Create new case"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Location</dt>
              <dd className="font-medium flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                {lat.toFixed(5)}, {lng.toFixed(5)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Photos</dt>
              <dd className="font-medium">{files.length} attached</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#64748B]">Title</dt>
              <dd className="font-medium">{getValues("title")}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#64748B]">Description</dt>
              <dd className="text-[#1E293B]">{getValues("description")}</dd>
            </div>
          </dl>

          {submitError && (
            <div role="alert" className="p-3 rounded bg-red-50 border border-red-200 text-sm text-[#B91C1C] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(5)}
              className="min-h-[44px] px-4 py-2 rounded border border-[#E2E8F0] text-sm font-medium"
            >
              Back
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={onFinalSubmit}
              className="min-h-[44px] px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit Danger Report"}
            </button>
          </div>
        </section>
      )}

      {/* Step 7: Success */}
      {step === 7 && result && (
        <section className="bg-white border border-[#E2E8F0] rounded p-6 space-y-5">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
              Report Recorded
            </div>
            <h2 className="text-xl font-bold text-[#0B2A5B]">
              Case {result.public_id}
            </h2>
            <p className="text-sm text-[#64748B]">{result.message}</p>
          </div>

          <div className="p-4 rounded bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
            <div className="text-xs font-semibold text-[#0B2A5B]">
              Your Private Tracking Code (save this to confirm or reject the repair)
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <code className="px-3 py-2 rounded bg-white border border-[#E2E8F0] text-base font-bold tracking-wider text-[#0B2A5B]">
                {result.tracking_code}
              </code>
              <button
                type="button"
                onClick={copyTracking}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded border border-[#E2E8F0] bg-white hover:bg-slate-50 text-sm font-medium"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? "Copied" : "Copy code"}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              to={`/cases/${result.public_id}`}
              className="min-h-[44px] inline-flex items-center justify-center px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold"
            >
              View Case Page
            </Link>
            <Link
              to={`/track?code=${encodeURIComponent(result.tracking_code)}`}
              className="min-h-[44px] inline-flex items-center justify-center px-5 py-2 rounded border border-[#E2E8F0] text-sm font-medium text-[#0B2A5B]"
            >
              Open Track Page
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
