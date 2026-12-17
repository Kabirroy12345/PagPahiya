import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Layout } from "./components/Layout";
import { LoadingState } from "./components/States";
import { I18nProvider } from "./lib/i18n";
import { ToastProvider } from "./components/ui/Toast";

const HomePage = lazy(() => import("./pages/HomePage").then((m) => ({ default: m.HomePage })));
const ReportPage = lazy(() => import("./pages/ReportPage").then((m) => ({ default: m.ReportPage })));
const MapPage = lazy(() => import("./pages/MapPage").then((m) => ({ default: m.MapPage })));
const CaseDetailPage = lazy(() => import("./pages/CaseDetailPage").then((m) => ({ default: m.CaseDetailPage })));
const TrackPage = lazy(() => import("./pages/TrackPage").then((m) => ({ default: m.TrackPage })));
const StaffLoginPage = lazy(() => import("./pages/StaffLoginPage").then((m) => ({ default: m.StaffLoginPage })));
const StaffDashboardPage = lazy(() => import("./pages/StaffDashboardPage").then((m) => ({ default: m.StaffDashboardPage })));
const StaffCasePage = lazy(() => import("./pages/StaffCasePage").then((m) => ({ default: m.StaffCasePage })));
const AdminPage = lazy(() => import("./pages/AdminPage").then((m) => ({ default: m.AdminPage })));
const RidePage = lazy(() => import("./pages/RidePage").then((m) => ({ default: m.RidePage })));
const SchoolsPage = lazy(() => import("./pages/SchoolsPage").then((m) => ({ default: m.SchoolsPage })));
const WalkPage = lazy(() => import("./pages/WalkPage").then((m) => ({ default: m.WalkPage })));
const ScorecardPage = lazy(() => import("./pages/ScorecardPage").then((m) => ({ default: m.ScorecardPage })));
const CommitteeReportPage = lazy(() => import("./pages/CommitteeReportPage").then((m) => ({ default: m.CommitteeReportPage })));
const AboutPage = lazy(() => import("./pages/AboutPage").then((m) => ({ default: m.AboutPage })));
const NotFoundPage = lazy(() => import("./pages/ErrorPages").then((m) => ({ default: m.NotFoundPage })));
const AccessDeniedPage = lazy(() => import("./pages/ErrorPages").then((m) => ({ default: m.AccessDeniedPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <ToastProvider>
          <BrowserRouter>
            <Layout>
              <Suspense
                fallback={
                  <div className="max-w-4xl mx-auto px-4 py-8">
                    <LoadingState message="Loading page..." />
                  </div>
                }
              >
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/report" element={<ReportPage />} />
                  <Route path="/map" element={<MapPage />} />
                  <Route path="/cases/:publicId" element={<CaseDetailPage />} />
                  <Route path="/track" element={<TrackPage />} />
                  <Route path="/ride" element={<RidePage />} />
                  <Route path="/schools" element={<SchoolsPage />} />
                  <Route path="/walk" element={<WalkPage />} />
                  <Route path="/scorecard" element={<ScorecardPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/staff/login" element={<StaffLoginPage />} />
                  <Route path="/staff" element={<StaffDashboardPage />} />
                  <Route path="/staff/committee" element={<CommitteeReportPage />} />
                  <Route path="/staff/cases/:id" element={<StaffCasePage />} />
                  <Route path="/admin" element={<AdminPage />} />
                  <Route path="/access-denied" element={<AccessDeniedPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </Layout>
          </BrowserRouter>
        </ToastProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}

export default App;
