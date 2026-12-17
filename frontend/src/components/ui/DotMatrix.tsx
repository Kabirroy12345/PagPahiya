import { cn } from "../../lib/utils";

type DotPattern = "radar-arc" | "pulse-ladder" | "neon-drift" | "helix-glow";
type DotTone = "cobalt" | "amber" | "emerald" | "crimson";

const TONE_COLOR: Record<DotTone, { on: string; glow: string }> = {
  cobalt: { on: "bg-blue-400", glow: "shadow-[0_0_8px_rgba(96,165,250,0.9)]" },
  amber: { on: "bg-amber-400", glow: "shadow-[0_0_8px_rgba(251,191,36,0.95)]" },
  emerald: { on: "bg-emerald-400", glow: "shadow-[0_0_8px_rgba(52,211,153,0.9)]" },
  crimson: { on: "bg-red-400", glow: "shadow-[0_0_8px_rgba(248,113,113,0.95)]" },
};

function getDotDelay(pattern: DotPattern, row: number, col: number, cols: number): number {
  const cx = (cols - 1) / 2;
  const cy = (cols - 1) / 2;
  switch (pattern) {
    case "radar-arc": {
      const angle = Math.atan2(row - cy, col - cx);
      return ((angle + Math.PI) / (2 * Math.PI)) * 1.1;
    }
    case "pulse-ladder":
      return (row * 0.14 + col * 0.08) % 1.2;
    case "neon-drift":
      return ((col + row * 0.5) / (cols * 1.5)) * 1.05;
    case "helix-glow":
      return (Math.abs(row - col) * 0.16 + col * 0.09) % 1.1;
  }
}

/**
 * Inspired by dotmatrix.zzzzshawn.cloud:
 * Expressive animated LED dot-grid loader (Radar Arc, Pulse Ladder, Neon Drift, Helix Glow).
 */
export function DotMatrixLoader({
  pattern = "radar-arc",
  tone = "amber",
  size = 5,
  className,
}: {
  pattern?: DotPattern;
  tone?: DotTone;
  size?: 4 | 5 | 6;
  className?: string;
}) {
  const palette = TONE_COLOR[tone];
  const cells = Array.from({ length: size * size }, (_, i) => ({
    row: Math.floor(i / size),
    col: i % size,
  }));

  return (
    <div
      aria-hidden="true"
      className={cn(
        "inline-grid gap-1 p-2 rounded-lg bg-[#060c1a] border border-slate-700/70 shadow-inner",
        className
      )}
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
    >
      {cells.map(({ row, col }) => {
        const delay = getDotDelay(pattern, row, col, size);
        return (
          <span
            key={`${row}-${col}`}
            className={cn("h-1.5 w-1.5 rounded-full", palette.on, palette.glow)}
            style={{
              animation: `pp-dot-pulse 1.15s ease-in-out ${delay.toFixed(2)}s infinite`,
            }}
          />
        );
      })}
    </div>
  );
}

/**
 * Highway Variable Message Sign (VMS) LED Dot-Matrix Banner.
 * Turns live civic road-safety telemetry into an illuminated roadside LED sign.
 */
export function DotMatrixBanner({
  items,
  tone = "amber",
  className,
}: {
  items: Array<{ label: string; value: string; alert?: boolean }>;
  tone?: DotTone;
  className?: string;
}) {
  const textTone =
    tone === "emerald"
      ? "text-emerald-300"
      : tone === "cobalt"
        ? "text-sky-300"
        : tone === "crimson"
          ? "text-red-300"
          : "text-amber-300";

  return (
    <div
      className={cn(
        "pp-led-matrix-bg relative overflow-hidden rounded-xl border border-slate-800/90 shadow-[inset_0_2px_12px_rgba(0,0,0,0.85),0_10px_28px_-14px_rgba(2,6,23,0.7)]",
        className
      )}
    >
      <div className="flex items-center gap-3 px-3 py-2.5">
        <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-800">
          <DotMatrixLoader pattern="radar-arc" tone={tone} size={4} className="p-1.5 border-slate-800" />
          <div className="leading-tight">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
              VMS Live
            </div>
            <div className={cn("text-xs font-mono font-bold tracking-wider", textTone)}>
              INDORE WARD
            </div>
          </div>
        </div>

        <div className="relative flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
          <div className="pp-marquee-track gap-8">
            {[...items, ...items].map((item, idx) => (
              <div
                key={`${item.label}-${idx}`}
                className="inline-flex items-center gap-2 font-mono text-xs whitespace-nowrap"
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    item.alert
                      ? "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.95)] animate-pulse"
                      : "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                  )}
                />
                <span className="uppercase tracking-wider text-slate-400">{item.label}:</span>
                <span
                  className={cn(
                    "font-bold tracking-wide",
                    item.alert ? "text-red-300" : textTone
                  )}
                >
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
