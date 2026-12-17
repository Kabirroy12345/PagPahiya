import { AlertCircle, Inbox, RefreshCw } from "lucide-react";
import { DotMatrixLoader } from "./ui/DotMatrix";
import { TextureCard } from "./ui/TextureCard";

export function LoadingState({ message = "Loading..." }: { message?: string }) {
  return (
    <TextureCard spotlight={false} innerClassName="p-8">
      <div
        role="status"
        className="flex flex-col items-center justify-center text-center gap-3.5"
      >
        <DotMatrixLoader pattern="radar-arc" tone="amber" size={5} />
        <p className="text-sm font-medium text-slate-600">{message}</p>
      </div>
    </TextureCard>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <TextureCard spotlight={false} innerClassName="p-8">
      <div className="flex flex-col items-center justify-center text-center gap-2.5">
        <div className="h-12 w-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center shadow-inner">
          <Inbox className="w-6 h-6 text-slate-500" aria-hidden="true" />
        </div>
        <h3 className="text-base font-bold text-[#0B2A5B]">{title}</h3>
        <p className="text-sm text-slate-500 max-w-md">{description}</p>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </TextureCard>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl bg-gradient-to-r from-red-50 via-rose-50/90 to-white border border-red-200/90 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-red-100 border border-red-200 flex items-center justify-center shrink-0">
          <AlertCircle className="w-5 h-5 text-[#B91C1C]" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[#B91C1C]">Unable to load data</h3>
          <p className="text-sm text-slate-700 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-red-300 text-sm font-semibold text-[#B91C1C] hover:bg-red-50 shadow-sm transition-colors shrink-0"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
