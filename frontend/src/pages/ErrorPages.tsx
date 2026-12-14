import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
      <div className="text-sm font-bold text-[#64748B]">404</div>
      <h1 className="text-2xl font-bold text-[#0B2A5B]">Page not found</h1>
      <p className="text-sm text-[#64748B]">
        The page or case you requested could not be found.
      </p>
      <Link
        to="/"
        className="min-h-[44px] inline-flex items-center px-5 py-2 rounded bg-[#1D4ED8] text-white text-sm font-semibold"
      >
        Back to Home
      </Link>
    </div>
  );
}

export function AccessDeniedPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
      <div className="text-sm font-bold text-[#B91C1C]">403</div>
      <h1 className="text-2xl font-bold text-[#0B2A5B]">Access denied</h1>
      <p className="text-sm text-[#64748B]">
        Your account does not have permission to view this page or agency case.
      </p>
      <Link
        to="/"
        className="min-h-[44px] inline-flex items-center px-5 py-2 rounded bg-[#0B2A5B] text-white text-sm font-semibold"
      >
        Back to Home
      </Link>
    </div>
  );
}
