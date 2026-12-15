import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { ReportPage } from "./pages/ReportPage";
import { MapPage } from "./pages/MapPage";
import { CaseDetailPage } from "./pages/CaseDetailPage";
import { TrackPage } from "./pages/TrackPage";
import { StaffLoginPage } from "./pages/StaffLoginPage";
import { StaffDashboardPage } from "./pages/StaffDashboardPage";
import { StaffCasePage } from "./pages/StaffCasePage";
import { AdminPage } from "./pages/AdminPage";
import { RidePage } from "./pages/RidePage";
import { SchoolsPage } from "./pages/SchoolsPage";
import { WalkPage } from "./pages/WalkPage";
import { ScorecardPage } from "./pages/ScorecardPage";
import { CommitteeReportPage } from "./pages/CommitteeReportPage";
import { AboutPage } from "./pages/AboutPage";
import { AccessDeniedPage, NotFoundPage } from "./pages/ErrorPages";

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
      <BrowserRouter>
        <Layout>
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
        </Layout>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
