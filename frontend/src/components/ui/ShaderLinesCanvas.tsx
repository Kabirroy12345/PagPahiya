import { useEffect, useRef } from "react";
import { cn } from "../../lib/utils";

interface LightPacket {
  ribbonIdx: number;
  offset: number;
  speed: number;
  length: number;
  color: string;
  core: string;
}

/**
 * Advanced Smart-City Road Telemetry & Luminous Light-Stream Canvas:
 * 1) Subtle 3D perspective highway telemetry grid with forward motion.
 * 2) Multi-layer feathered silk shader ribbons (cobalt, cyan, amber, emerald).
 * 3) Moving comet-like vehicle telemetry light-packets gliding along the lanes.
 * 4) Soft expanding Lidar/Radar safety pulse rings with gentle pointer parallax.
 */
export function ShaderLinesCanvas({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let width = 0;
    let height = 0;
    let targetX = 0.62;
    let targetY = 0.5;
    let smoothX = 0.62;
    let smoothY = 0.5;
    const startTime = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        targetX = Math.max(0.15, Math.min(0.85, (e.clientX - rect.left) / rect.width));
        targetY = Math.max(0.15, Math.min(0.85, (e.clientY - rect.top) / rect.height));
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const ribbons = [
      { yBase: 0.30, amp: 24, freq: 0.0048, speed: 0.65, phase: 0.2, width: 2.2, c1: "rgba(37, 99, 235, 0.0)", c2: "rgba(56, 189, 248, 0.45)", c3: "rgba(37, 99, 235, 0.0)" },
      { yBase: 0.44, amp: 30, freq: 0.0040, speed: 0.52, phase: 1.5, width: 2.6, c1: "rgba(59, 130, 246, 0.0)", c2: "rgba(96, 165, 250, 0.38)", c3: "rgba(16, 185, 129, 0.0)" },
      { yBase: 0.58, amp: 26, freq: 0.0052, speed: 0.78, phase: 2.8, width: 2.4, c1: "rgba(245, 158, 11, 0.0)", c2: "rgba(251, 191, 36, 0.44)", c3: "rgba(239, 68, 68, 0.0)" },
      { yBase: 0.72, amp: 20, freq: 0.0058, speed: 0.60, phase: 4.1, width: 1.8, c1: "rgba(16, 185, 129, 0.0)", c2: "rgba(52, 211, 153, 0.34)", c3: "rgba(56, 189, 248, 0.0)" },
      { yBase: 0.82, amp: 16, freq: 0.0044, speed: 0.44, phase: 5.2, width: 1.4, c1: "rgba(147, 197, 253, 0.0)", c2: "rgba(147, 197, 253, 0.24)", c3: "rgba(59, 130, 246, 0.0)" },
    ];

    const packets: LightPacket[] = [
      { ribbonIdx: 0, offset: 0.1, speed: 0.19, length: 110, color: "rgba(56, 189, 248, 0.85)", core: "#E0F2FE" },
      { ribbonIdx: 1, offset: 0.55, speed: 0.14, length: 95, color: "rgba(96, 165, 250, 0.8)", core: "#DBEAFE" },
      { ribbonIdx: 2, offset: 0.25, speed: 0.22, length: 130, color: "rgba(251, 191, 36, 0.9)", core: "#FEF3C7" },
      { ribbonIdx: 2, offset: 0.78, speed: 0.16, length: 85, color: "rgba(248, 113, 113, 0.75)", core: "#FEE2E2" },
      { ribbonIdx: 3, offset: 0.4, speed: 0.17, length: 105, color: "rgba(52, 211, 153, 0.85)", core: "#D1FAE5" },
    ];

    const ribbonY = (idx: number, x: number, t: number, parallaxY: number): number => {
      const r = ribbons[idx];
      const baseY = height * r.yBase + parallaxY * (idx % 2 === 0 ? 1 : -1) * 14;
      return (
        baseY +
        Math.sin(x * r.freq + t * r.speed + r.phase) * r.amp +
        Math.cos(x * (r.freq * 0.55) - t * r.speed * 0.68 + idx) * (r.amp * 0.42)
      );
    };

    const drawPerspectiveGrid = (t: number, vx: number, horizonY: number) => {
      ctx.save();
      // Subtle horizon glow
      const hGlow = ctx.createRadialGradient(vx, horizonY, 8, vx, horizonY, width * 0.48);
      hGlow.addColorStop(0, "rgba(56, 189, 248, 0.14)");
      hGlow.addColorStop(0.45, "rgba(29, 78, 216, 0.06)");
      hGlow.addColorStop(1, "rgba(7, 16, 36, 0)");
      ctx.fillStyle = hGlow;
      ctx.fillRect(0, 0, width, height);

      // Perspective lane meridians converging to vanishing point
      const laneCount = 12;
      ctx.lineWidth = 1;
      for (let i = -laneCount; i <= laneCount; i++) {
        const bottomX = vx + i * (width * 0.115);
        const grad = ctx.createLinearGradient(vx, horizonY, bottomX, height);
        grad.addColorStop(0, "rgba(148, 163, 184, 0.0)");
        grad.addColorStop(0.35, "rgba(56, 189, 248, 0.07)");
        grad.addColorStop(1, "rgba(56, 189, 248, 0.16)");
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(vx, horizonY);
        ctx.lineTo(bottomX, height);
        ctx.stroke();
      }

      // Forward-scrolling horizontal distance markers (exponential perspective spacing)
      const rows = 10;
      const scroll = (t * 0.42) % 1;
      for (let r = 0; r < rows; r++) {
        const raw = (r + scroll) / rows;
        const eased = raw * raw; // perspective compression near horizon
        const y = horizonY + eased * (height - horizonY);
        const alpha = Math.min(0.18, eased * 0.22);
        ctx.strokeStyle = `rgba(148, 163, 184, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawRadarPulses = (t: number, cx: number, cy: number) => {
      ctx.save();
      const maxR = Math.min(width, height) * 0.62;
      for (let i = 0; i < 3; i++) {
        const phase = (t * 0.24 + i / 3) % 1;
        const radius = 24 + phase * maxR;
        const alpha = (1 - phase) * 0.22;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle =
          i === 1
            ? `rgba(251, 191, 36, ${(alpha * 0.9).toFixed(3)})`
            : `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
      // Subtle sensor crosshair
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(cx - 56, cy);
      ctx.lineTo(cx + 56, cy);
      ctx.moveTo(cx, cy - 56);
      ctx.lineTo(cx, cy + 56);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    };

    const draw = (now: number) => {
      const t = reducedMotion ? 1.2 : (now - startTime) * 0.001;
      smoothX += (targetX - smoothX) * 0.04;
      smoothY += (targetY - smoothY) * 0.04;
      const parallaxY = smoothY - 0.5;

      ctx.clearRect(0, 0, width, height);

      // 1. Tactical 3D Highway Perspective Floor Grid
      const vx = width * (0.58 + (smoothX - 0.5) * 0.14);
      const horizonY = height * (0.42 + parallaxY * 0.08);
      drawPerspectiveGrid(t, vx, horizonY);

      // 2. Subtle Lidar/Radar Pulses near the right command hub
      drawRadarPulses(t, width * 0.78, height * 0.50);

      // 3. Multi-layer Silk Shader Ribbons with soft translucent fills
      for (let i = 0; i < ribbons.length; i++) {
        const r = ribbons[i];
        const strokeGrad = ctx.createLinearGradient(0, 0, width, 0);
        strokeGrad.addColorStop(0, r.c1);
        strokeGrad.addColorStop(0.28, r.c2);
        strokeGrad.addColorStop(0.72, r.c2);
        strokeGrad.addColorStop(1, r.c3);

        // Soft ribbon under-glow band
        ctx.beginPath();
        for (let x = 0; x <= width; x += 14) {
          const y = ribbonY(i, x, t, parallaxY);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = strokeGrad;
        ctx.lineWidth = r.width * 3.8;
        ctx.globalAlpha = 0.22;
        ctx.stroke();

        // Crisp luminous filament core
        ctx.globalAlpha = 1;
        ctx.lineWidth = r.width;
        ctx.shadowColor = r.c2;
        ctx.shadowBlur = 12;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // 4. Moving Vehicle Telemetry Light-Packets (Comet Trails)
      for (const pkt of packets) {
        const progress = (t * pkt.speed + pkt.offset) % 1.25;
        const headX = (progress - 0.12) * width;
        const tailX = headX - pkt.length;
        if (headX < -20 || tailX > width + 20) continue;

        const steps = 14;
        const grad = ctx.createLinearGradient(tailX, 0, headX, 0);
        grad.addColorStop(0, "rgba(255, 255, 255, 0)");
        grad.addColorStop(0.7, pkt.color);
        grad.addColorStop(1, pkt.core);

        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const x = tailX + (pkt.length * s) / steps;
          const y = ribbonY(pkt.ribbonIdx, x, t, parallaxY);
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.8;
        ctx.lineCap = "round";
        ctx.shadowColor = pkt.color;
        ctx.shadowBlur = 14;
        ctx.stroke();

        // Bright headlight bead at packet tip
        const headY = ribbonY(pkt.ribbonIdx, headX, t, parallaxY);
        ctx.beginPath();
        ctx.arc(headX, headY, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = pkt.core;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // 5. Left-side readability vignette so white display headline pops crisply
      const vignette = ctx.createLinearGradient(0, 0, width * 0.62, 0);
      vignette.addColorStop(0, "rgba(6, 12, 28, 0.52)");
      vignette.addColorStop(0.55, "rgba(6, 12, 28, 0.16)");
      vignette.addColorStop(1, "rgba(6, 12, 28, 0)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 h-full w-full opacity-95", className)}
    />
  );
}
