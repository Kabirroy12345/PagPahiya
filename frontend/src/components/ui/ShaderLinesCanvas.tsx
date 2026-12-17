import { useEffect, useRef } from "react";
import { cn } from "../../lib/utils";

/**
 * Inspired by aliimam.in/docs/components (Shader Lines):
 * Smooth 60fps flowing highway light-ribbon shader lines rendered on HTML5 canvas.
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
    let pointerY = 0.5;
    let startTime = performance.now();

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
      if (rect.height > 0) {
        pointerY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const lines = [
      { color: "rgba(59, 130, 246, 0.42)", amp: 28, freq: 0.0055, speed: 0.75, yOffset: 0.28, width: 2.0 },
      { color: "rgba(56, 189, 248, 0.34)", amp: 22, freq: 0.007, speed: 1.05, yOffset: 0.42, width: 1.6 },
      { color: "rgba(245, 158, 11, 0.38)", amp: 32, freq: 0.0046, speed: 0.62, yOffset: 0.58, width: 2.2 },
      { color: "rgba(16, 185, 129, 0.30)", amp: 20, freq: 0.0062, speed: 0.9, yOffset: 0.72, width: 1.5 },
      { color: "rgba(147, 197, 253, 0.22)", amp: 36, freq: 0.0038, speed: 0.48, yOffset: 0.5, width: 1.2 },
    ];

    const draw = (now: number) => {
      const t = reducedMotion ? 0.5 : (now - startTime) * 0.001;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        ctx.beginPath();
        const baseY = height * l.yOffset + (pointerY - 0.5) * 26 * (i % 2 === 0 ? 1 : -1);
        for (let x = 0; x <= width; x += 12) {
          const wave =
            Math.sin(x * l.freq + t * l.speed + i * 1.3) * l.amp +
            Math.cos(x * (l.freq * 0.5) - t * l.speed * 0.7) * (l.amp * 0.45);
          const y = baseY + wave;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = l.color;
        ctx.lineWidth = l.width;
        ctx.shadowColor = l.color;
        ctx.shadowBlur = 14;
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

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
      className={cn("pointer-events-none absolute inset-0 h-full w-full opacity-85", className)}
    />
  );
}
