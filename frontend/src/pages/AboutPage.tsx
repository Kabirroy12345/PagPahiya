import { ShieldCheck, Sparkles, Video } from "lucide-react";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidGlassPanel } from "../components/ui/WatermelonControls";
import {
  HelmetMandatorySign,
  PageHeading,
  PagPahiyaLogo,
  VerifiedSafeShieldSign,
  ZebraCrossingSign,
} from "../components/ui/RoadSafetySymbols";

export function AboutPage() {
  const pillars = [
    {
      title: "Two-Wheeler Rider Shield",
      desc: "Hands-free 150 m directional voice alerts in English & हिंदी, dark-spot priority boosting after sunset, and live moving radar HUD.",
      symbol: <HelmetMandatorySign className="w-7 h-7" />,
      accent: "amber" as const,
    },
    {
      title: "Pedestrian & School Safety",
      desc: "200 m school-gate safety perimeters, 30 m walking corridor safety scores, and parent/teacher guided safety-walk checklists.",
      symbol: <ZebraCrossingSign className="w-7 h-7" />,
      accent: "cobalt" as const,
    },
    {
      title: "Proof of Safety Closure Gate",
      desc: "Serious hazards cannot close on a contractor photo alone — citizen verification and Before/After PET <= 1.5s video near-miss reduction decide closure.",
      symbol: <VerifiedSafeShieldSign className="w-7 h-7" />,
      accent: "emerald" as const,
    },
  ];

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
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <LiquidGlassPanel className="space-y-4">
        <PageHeading
          eyebrow="ROAD SAFETY INNOVATION CHALLENGE 2027"
          title="About PagPahiya"
          subtitle="PagPahiya (pag = foot, pahiya = wheel) is built by team Safety-Wizards to protect India's two-wheeler riders and pedestrians through measurable Proof of Safety."
          symbol={<PagPahiyaLogo className="w-9 h-9" />}
        />
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200/70 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-bold text-emerald-800">
            <ShieldCheck className="w-3.5 h-3.5" /> Zero Blind Closures
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 font-bold text-[#1D4ED8]">
            <Video className="w-3.5 h-3.5" /> Privacy-First Auto-Blur
          </span>
          <span>
            Phone testing note: GPS geolocation &amp; Wake Lock require HTTPS or{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">localhost</code>.
          </span>
        </div>
      </LiquidGlassPanel>

      {/* Core Architecture Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {pillars.map((p) => (
          <TextureCard key={p.title} accent={p.accent} innerClassName="p-5 space-y-3">
            <div className="h-11 w-11 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center shadow-sm">
              {p.symbol}
            </div>
            <h2 className="font-display text-base font-extrabold text-[#07122b]">{p.title}</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{p.desc}</p>
          </TextureCard>
        ))}
      </div>

      <TextureCard spotlight={false} innerClassName="p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-display text-lg font-extrabold text-[#07122b] flex items-center gap-2">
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
