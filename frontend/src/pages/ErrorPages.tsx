import { AlertTriangle, ShieldOff } from "lucide-react";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidMetalButton } from "../components/ui/LiquidMetal";

export function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16">
      <TextureCard accent="cobalt" beam innerClassName="p-8 text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center">
          <AlertTriangle className="w-6 h-6 text-[#1D4ED8]" />
        </div>
        <div className="font-mono text-xs font-bold uppercase tracking-widest text-slate-500">
          Error 404
        </div>
        <h1 className="text-2xl font-extrabold text-[#07122b]">Page not found</h1>
        <p className="text-sm text-slate-600">
          The page or case you requested could not be found.
        </p>
        <div className="pt-2">
          <LiquidMetalButton to="/" variant="cobalt" size="md">
            Back to Home
          </LiquidMetalButton>
        </div>
      </TextureCard>
    </div>
  );
}

export function AccessDeniedPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16">
      <TextureCard accent="crimson" beam innerClassName="p-8 text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
          <ShieldOff className="w-6 h-6 text-[#B91C1C]" />
        </div>
        <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#B91C1C]">
          Error 403
        </div>
        <h1 className="text-2xl font-extrabold text-[#07122b]">Access denied</h1>
        <p className="text-sm text-slate-600">
          Your account does not have permission to view this page or agency case.
        </p>
        <div className="pt-2">
          <LiquidMetalButton to="/" variant="cobalt" size="md">
            Back to Home
          </LiquidMetalButton>
        </div>
      </TextureCard>
    </div>
  );
}
