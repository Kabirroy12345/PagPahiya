import { AlertCircle, Inbox, Loader2 } from "lucide-react";

export function LoadingState({ message = "Loading..." }: { message?: string }) {
  return (
    <div
      role="status"
      className="bg-white border border-[#E2E8F0] rounded p-8 flex flex-col items-center justify-center text-center gap-3"
    >
      <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" aria-hidden="true" />
      <p className="text-sm text-[#64748B]">{message}</p>
    </div>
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
    <div className="bg-white border border-[#E2E8F0] rounded p-8 flex flex-col items-center justify-center text-center gap-2">
      <Inbox className="w-8 h-8 text-[#64748B]" aria-hidden="true" />
      <h3 className="text-base font-semibold text-[#0B2A5B]">{title}</h3>
      <p className="text-sm text-[#64748B] max-w-md">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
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
      className="bg-red-50 border border-red-200 rounded p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold text-[#B91C1C]">Unable to load data</h3>
          <p className="text-sm text-[#1E293B] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] px-4 py-2 rounded bg-white border border-red-300 text-sm font-medium text-[#B91C1C] hover:bg-red-100 shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  );
}
