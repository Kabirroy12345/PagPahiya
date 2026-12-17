import { ShieldAlert, Sparkles } from "lucide-react";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidGlassPanel } from "../components/ui/WatermelonControls";
import { MetalChip } from "../components/ui/LiquidMetal";

export function AboutPage() {
  const planned = [
    {
      title: "Citizen Rewards & Recognition",
      desc: "Verified civic safety badges or municipal recognition for repeat reporters and confirmed fixes.",
    },
    {
      title: "WhatsApp & Phone Intake",
      desc: "Submit danger reports and receive status updates over WhatsApp or an IVR helpline without opening a browser.",
    },
    {
      title: "AI Category Suggestion",
      desc: "Suggest the hazard category automatically from the uploaded photo while keeping citizen confirmation.",
    },
    {
      title: "Offline Background Sync",
      desc: "Queue full photo uploads in IndexedDB with Background Sync when 4G connectivity returns.",
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <LiquidGlassPanel className="space-y-3">
        <MetalChip variant="cobalt">
          <ShieldAlert className="w-3.5 h-3.5 text-sky-300" />
          <span>Road Safety Innovation Challenge 2027</span>
        </MetalChip>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#07122b] tracking-tight">
          About PagPahiya
        </h1>
        <p className="text-sm text-slate-700 leading-relaxed">
          PagPahiya (<em>pag</em> = foot, <em>pahiya</em> = wheel) is built by team{" "}
          <strong>Safety-Wizards</strong> under the theme{" "}
          <strong>Protecting Two-Wheeler Riders and Pedestrians</strong>.
        </p>
        <p className="text-xs text-slate-500">
          Phone testing note: browser GPS geolocation and Screen Wake Lock require HTTPS or{" "}
          <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">localhost</code>.
        </p>
      </LiquidGlassPanel>

      <TextureCard spotlight={false} innerClassName="p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-lg font-extrabold text-[#07122b] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#1D4ED8]" />
            <span>Planned Roadmap</span>
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600">
            Future Phases
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {planned.map((item) => (
            <div
              key={item.title}
              className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/80 space-y-1.5"
            >
              <div className="text-sm font-bold text-[#07122b]">{item.title}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </TextureCard>
    </div>
  );
}
