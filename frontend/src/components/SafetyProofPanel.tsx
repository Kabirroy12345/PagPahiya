import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Play, Plus, Upload, X } from "lucide-react";
import { api, ApiError } from "../api/client";
import { formatIST } from "../lib/format";
import { SecureImage, SecureVideo } from "./SecureMedia";
import { LoadingState } from "./States";

export function SafetyProofPanel({
  caseId,
  userRole,
  userName,
}: {
  caseId: string;
  userRole: "officer" | "admin";
  userName?: string;
}) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<"before" | "after">("before");
  const [recordedAt, setRecordedAt] = useState(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [activeZoneVideoId, setActiveZoneVideoId] = useState<string | null>(null);
  const [polyPoints, setPolyPoints] = useState<number[][]>([]);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const [manualVideoId, setManualVideoId] = useState<string | null>(null);
  const [manualTime, setManualTime] = useState("5.0");
  const [manualPet, setManualPet] = useState("1.0");
  const [manualNote, setManualNote] = useState("");

  const [toggleReason, setToggleReason] = useState("");
  const [closeReason, setCloseReason] = useState("");
  const [adminMsg, setAdminMsg] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["safety-proof", caseId],
    queryFn: () => api.getSafetyProof(caseId),
    refetchInterval: (q) => {
      const vids = q.state.data?.videos || [];
      const active = vids.some(
        (v) => v.latest_job && (v.latest_job.status === "queued" || v.latest_job.status === "running")
      );
      return active ? 2500 : false;
    },
  });

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!videoFile) throw new Error("Choose an MP4 or MOV video.");
      const fd = new FormData();
      fd.append("kind", kind);
      fd.append("recorded_at", new Date(recordedAt).toISOString());
      fd.append("file", videoFile);
      return api.uploadSafetyVideo(caseId, fd);
    },
    onSuccess: (vid) => {
      setUploadError(null);
      setVideoFile(null);
      setActiveZoneVideoId(vid.id);
      setPolyPoints([]);
      queryClient.invalidateQueries({ queryKey: ["safety-proof", caseId] });
    },
    onError: (err) => setUploadError(err instanceof ApiError ? err.message : "Upload failed."),
  });

  const zoneMutation = useMutation({
    mutationFn: (videoId: string) => api.setVideoZone(videoId, polyPoints),
    onSuccess: () => {
      setActiveZoneVideoId(null);
      setPolyPoints([]);
      queryClient.invalidateQueries({ queryKey: ["safety-proof", caseId] });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ eventId, status }: { eventId: string; status: "confirmed" | "false_detection" }) => {
      const note = (reviewNotes[eventId] || "").trim();
      if (status === "false_detection" && note.length < 5) {
        throw new Error("A note of at least 5 characters is required to mark false detection.");
      }
      return api.reviewEvent(eventId, status, note);
    },
    onSuccess: () => {
      setReviewError(null);
      queryClient.invalidateQueries({ queryKey: ["safety-proof", caseId] });
      queryClient.invalidateQueries({ queryKey: ["staff-case", caseId] });
    },
    onError: (err) => {
      setReviewError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Review failed.");
    },
  });

  const manualMutation = useMutation({
    mutationFn: (videoId: string) =>
      api.addManualEvent(videoId, Number(manualTime), Number(manualPet), manualNote),
    onSuccess: () => {
      setManualVideoId(null);
      setManualNote("");
      queryClient.invalidateQueries({ queryKey: ["safety-proof", caseId] });
      queryClient.invalidateQueries({ queryKey: ["staff-case", caseId] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (nextVal: boolean) => api.toggleSafetyProof(caseId, nextVal, toggleReason),
    onSuccess: () => {
      setToggleReason("");
      setAdminMsg("Safety proof requirement updated.");
      queryClient.invalidateQueries({ queryKey: ["safety-proof", caseId] });
      queryClient.invalidateQueries({ queryKey: ["staff-case", caseId] });
    },
  });

  const closeWithoutMutation = useMutation({
    mutationFn: () => api.closeWithoutProof(caseId, closeReason),
    onSuccess: () => {
      setCloseReason("");
      setAdminMsg("Case closed without safety proof.");
      queryClient.invalidateQueries({ queryKey: ["safety-proof", caseId] });
      queryClient.invalidateQueries({ queryKey: ["staff-case", caseId] });
    },
  });

  const markReviewedMutation = useMutation({
    mutationFn: (videoId: string) => api.markVideoReviewed(videoId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["safety-proof", caseId] });
      queryClient.invalidateQueries({ queryKey: ["staff-case", caseId] });
    },
  });

  if (isLoading || !data) {
    return <LoadingState message="Loading Proof of Safety panel..." />;
  }

  const { comparison, videos } = data;
  const beforeVideo = videos.find((v) => v.kind === "before");

  const handleFrameClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Number(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)).toFixed(4));
    const y = Number(Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)).toFixed(4));
    setPolyPoints((pts) => [...pts, [x, y]]);
  };

  return (
    <section className="bg-white border border-[#E2E8F0] rounded p-5 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[#0B2A5B]">Proof of Safety (Video Comparison)</h2>
          <p className="text-xs text-[#64748B]">
            {data.requires_safety_proof
              ? "Required for closing: both citizen confirmation and a Passed video comparison are needed."
              : "Optional for this case."}
          </p>
        </div>
        <span className="px-3 py-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-[#0B2A5B]">
          Verdict: {comparison.verdict}
        </span>
      </div>

      {/* Side-by-side comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div className="p-4 rounded border border-[#E2E8F0] bg-[#F8FAFC] space-y-1">
          <div className="text-xs font-bold text-[#0B2A5B]">Before Repair</div>
          {comparison.before ? (
            <>
              <div>Crossings: <strong>{comparison.before.walker_crossings}</strong></div>
              <div>Confirmed near-misses: <strong>{comparison.before.confirmed_near_misses}</strong></div>
              <div>Rate / 100 crossings: <strong>{comparison.before.rate_per_100 ?? "—"}</strong></div>
              <div className="text-xs text-[#64748B]">
                Length: {comparison.before.duration_s}s · Recorded: {formatIST(comparison.before.recorded_at)}
              </div>
            </>
          ) : (
            <div className="text-xs text-[#64748B]">No before video analysed yet.</div>
          )}
        </div>
        <div className="p-4 rounded border border-[#E2E8F0] bg-[#F8FAFC] space-y-1">
          <div className="text-xs font-bold text-[#0B2A5B]">After Repair (Current Round)</div>
          {comparison.after ? (
            <>
              <div>Crossings: <strong>{comparison.after.walker_crossings}</strong></div>
              <div>Confirmed near-misses: <strong>{comparison.after.confirmed_near_misses}</strong></div>
              <div>Rate / 100 crossings: <strong>{comparison.after.rate_per_100 ?? "—"}</strong></div>
              <div className="text-xs text-[#64748B]">
                Length: {comparison.after.duration_s}s · Recorded: {formatIST(comparison.after.recorded_at)}
              </div>
            </>
          ) : (
            <div className="text-xs text-[#64748B]">No after video analysed for this round yet.</div>
          )}
        </div>
      </div>

      {comparison.time_of_day_warning && (
        <div className="p-3 rounded bg-amber-50 border border-amber-200 text-xs text-amber-900">
          {comparison.time_of_day_warning}
        </div>
      )}
      <p className="text-xs text-[#64748B]">{comparison.reason} {comparison.disclaimer}</p>

      {/* Upload Video */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          uploadMutation.mutate();
        }}
        className="p-4 rounded border border-[#E2E8F0] space-y-3"
      >
        <h3 className="text-sm font-bold text-[#0B2A5B]">Upload Video (MP4/MOV, max 200 MB, 10 min)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            aria-label="Video kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as "before" | "after")}
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm bg-white"
          >
            <option value="before">Before repair</option>
            <option value="after">After repair</option>
          </select>
          <input
            type="datetime-local"
            aria-label="Recorded date and time"
            value={recordedAt}
            onChange={(e) => setRecordedAt(e.target.value)}
            className="min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm bg-white"
          />
          <input
            type="file"
            accept="video/mp4,video/quicktime,.mp4,.mov"
            onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
            className="text-xs text-[#64748B] self-center"
          />
        </div>
        {uploadError && <p className="text-xs text-[#B91C1C]">{uploadError}</p>}
        <button
          type="submit"
          disabled={!videoFile || uploadMutation.isPending}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50"
        >
          <Upload className="w-4 h-4" />
          <span>{uploadMutation.isPending ? "Uploading..." : "Upload Video"}</span>
        </button>
      </form>

      {/* Videos, Zone Drawing, Job Progress & Event Review */}
      <div className="space-y-4">
        {videos.map((v) => {
          const isDrawing = activeZoneVideoId === v.id;
          const canReviewVideo = userRole === "admin" && (!userName || v.uploaded_by !== userName);
          return (
            <div key={v.id} className="border border-[#E2E8F0] rounded p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-[#0B2A5B] capitalize">
                  {v.kind} Video (Round {v.repair_round}) · {v.duration_s}s
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {v.latest_job && (
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-100 border border-[#E2E8F0]">
                      Job: {v.latest_job.status} ({v.latest_job.progress}%)
                    </span>
                  )}
                  {v.reviewed_at ? (
                    <span className="text-xs px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">
                      Reviewed by {v.reviewed_by}
                    </span>
                  ) : (
                    v.latest_job?.status === "done" &&
                    (canReviewVideo ? (
                      <button
                        type="button"
                        disabled={markReviewedMutation.isPending}
                        onClick={() => markReviewedMutation.mutate(v.id)}
                        className="min-h-[36px] px-3 py-1 rounded bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                      >
                        I reviewed the whole video
                      </button>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-medium">
                        {userRole === "admin"
                          ? "Awaiting another admin to review"
                          : "Awaiting admin review"}
                      </span>
                    ))
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveZoneVideoId(isDrawing ? null : v.id);
                      setPolyPoints(v.zone_polygon || []);
                    }}
                    className="min-h-[36px] px-3 py-1 rounded border border-[#E2E8F0] text-xs font-semibold text-[#1D4ED8]"
                  >
                    {isDrawing ? "Close Zone Editor" : "Draw Crossing Zone & Run"}
                  </button>
                </div>
              </div>

              {v.latest_job?.status === "failed" && v.latest_job.error_message && (
                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
                  Processing failed: {v.latest_job.error_message}
                </div>
              )}

              {isDrawing && (
                <div className="space-y-3 p-3 rounded bg-[#F8FAFC] border border-[#E2E8F0]">
                  <p className="text-xs text-[#64748B]">
                    Click 3 or more points on the first frame to outline the crossing zone.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div
                      onClick={handleFrameClick}
                      className="relative cursor-crosshair border border-[#1D4ED8] rounded overflow-hidden select-none"
                    >
                      <SecureImage src={v.frame_url} alt="First video frame" className="w-full block" />
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                      >
                        {polyPoints.length >= 2 && (
                          <polygon
                            points={polyPoints.map((p) => `${p[0] * 100},${p[1] * 100}`).join(" ")}
                            fill="rgba(29,78,216,0.22)"
                            stroke="#1D4ED8"
                            strokeWidth="0.8"
                          />
                        )}
                        {polyPoints.map((p, idx) => (
                          <circle key={idx} cx={p[0] * 100} cy={p[1] * 100} r="1.5" fill="#B91C1C" />
                        ))}
                      </svg>
                    </div>
                    {v.kind === "after" && beforeVideo && (
                      <div className="space-y-1">
                        <div className="text-xs font-medium text-[#64748B]">Before frame (viewpoint guide)</div>
                        <SecureImage
                          src={beforeVideo.frame_url}
                          alt="Before viewpoint guide"
                          className="w-full rounded border border-[#E2E8F0]"
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPolyPoints([])}
                      className="min-h-[40px] px-3 py-1.5 rounded border border-[#E2E8F0] bg-white text-xs font-medium"
                    >
                      Clear points
                    </button>
                    <button
                      type="button"
                      disabled={polyPoints.length < 3 || zoneMutation.isPending}
                      onClick={() => zoneMutation.mutate(v.id)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Save Zone &amp; Queue Analysis</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Events review */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0B2A5B]">
                    Detected Near-Miss Events ({v.events.length})
                  </span>
                  {canReviewVideo && (
                    <button
                      type="button"
                      onClick={() => setManualVideoId(manualVideoId === v.id ? null : v.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add missed event</span>
                    </button>
                  )}
                </div>
                {reviewError && <p className="text-xs text-[#B91C1C] font-medium">{reviewError}</p>}

                {manualVideoId === v.id && (
                  <div className="p-3 rounded border border-[#E2E8F0] bg-[#F8FAFC] grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Time (s)"
                      value={manualTime}
                      onChange={(e) => setManualTime(e.target.value)}
                      className="min-h-[40px] px-2.5 rounded border border-[#E2E8F0] text-xs bg-white"
                    />
                    <input
                      type="number"
                      step="0.1"
                      placeholder="PET (s)"
                      value={manualPet}
                      onChange={(e) => setManualPet(e.target.value)}
                      className="min-h-[40px] px-2.5 rounded border border-[#E2E8F0] text-xs bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Note"
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value)}
                      className="min-h-[40px] px-2.5 rounded border border-[#E2E8F0] text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => manualMutation.mutate(v.id)}
                      className="min-h-[40px] rounded bg-[#1D4ED8] text-white text-xs font-semibold"
                    >
                      Save Event
                    </button>
                  </div>
                )}

                {v.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded border border-[#E2E8F0] bg-[#F8FAFC] flex flex-col md:flex-row gap-3 justify-between"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="text-xs font-semibold text-[#0B2A5B]">
                        At {ev.event_time_s}s · PET: {ev.pet_s}s · Status:{" "}
                        <span className="uppercase">{ev.review_status}</span>
                        {ev.is_manual && " (Manual)"}
                      </div>
                      {ev.clip_url && <SecureVideo src={ev.clip_url} className="w-full max-w-sm rounded border border-[#E2E8F0]" />}
                    </div>
                    {canReviewVideo ? (
                      <div className="flex flex-col gap-2 min-w-[200px]">
                        <input
                          type="text"
                          placeholder="Review note (min 5 chars for False)"
                          value={reviewNotes[ev.id] ?? ev.review_note}
                          onChange={(e) =>
                            setReviewNotes((m) => ({ ...m, [ev.id]: e.target.value }))
                          }
                          className="min-h-[38px] px-2.5 rounded border border-[#E2E8F0] text-xs bg-white"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => reviewMutation.mutate({ eventId: ev.id, status: "confirmed" })}
                            className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded bg-emerald-700 text-white text-xs font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Confirmed</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              reviewMutation.mutate({ eventId: ev.id, status: "false_detection" })
                            }
                            className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded border border-red-300 bg-white text-[#B91C1C] text-xs font-semibold"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>False</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-[#64748B] self-center">
                        {userRole === "admin"
                          ? "Awaiting another admin to review"
                          : "Awaiting admin review"}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Admin overrides */}
      {userRole === "admin" && (
        <div className="p-4 rounded border border-[#E2E8F0] bg-[#F8FAFC] space-y-4">
          <h3 className="text-sm font-bold text-[#0B2A5B]">Admin Proof of Safety Controls</h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Reason for toggling safety proof requirement..."
              value={toggleReason}
              onChange={(e) => setToggleReason(e.target.value)}
              className="flex-1 min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm bg-white"
            />
            <button
              type="button"
              disabled={toggleReason.trim().length < 5 || toggleMutation.isPending}
              onClick={() => toggleMutation.mutate(!data.requires_safety_proof)}
              className="min-h-[44px] px-4 py-2 rounded border border-[#E2E8F0] bg-white text-sm font-semibold text-[#0B2A5B] disabled:opacity-40"
            >
              {data.requires_safety_proof ? "Disable Safety Proof" : "Require Safety Proof"}
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Reason for closing without safety proof..."
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value)}
              className="flex-1 min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm bg-white"
            />
            <button
              type="button"
              disabled={closeReason.trim().length < 5 || closeWithoutMutation.isPending}
              onClick={() => closeWithoutMutation.mutate()}
              className="min-h-[44px] px-4 py-2 rounded bg-[#0B2A5B] text-white text-sm font-semibold disabled:opacity-40"
            >
              Close without safety proof
            </button>
          </div>
          {adminMsg && <p className="text-xs text-emerald-700 font-medium">{adminMsg}</p>}
        </div>
      )}
    </section>
  );
}
