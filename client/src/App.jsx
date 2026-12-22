import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";
import { ProtectedRoute } from "./components/ProtectedRoute.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import { DashboardLayout } from "./layouts/DashboardLayout.jsx";
import { PublicLayout } from "./layouts/PublicLayout.jsx";

// Route-level code splitting keeps initial bundle fast on production websites
const LandingPage = lazy(() =>
  import("./pages/LandingPage.jsx").then((m) => ({ default: m.LandingPage }))
);
const LoginPage = lazy(() =>
  import("./pages/LoginPage.jsx").then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import("./pages/RegisterPage.jsx").then((m) => ({ default: m.RegisterPage }))
);
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage.jsx").then((m) => ({ default: m.DashboardPage }))
);
const AIGeneratorPage = lazy(() =>
  import("./pages/AIGeneratorPage.jsx").then((m) => ({ default: m.AIGeneratorPage }))
);
const ContentLibraryPage = lazy(() =>
  import("./pages/ContentLibraryPage.jsx").then((m) => ({ default: m.ContentLibraryPage }))
);
const ContentEditorPage = lazy(() =>
  import("./pages/ContentEditorPage.jsx").then((m) => ({ default: m.ContentEditorPage }))
);
const ApprovalQueuePage = lazy(() =>
  import("./pages/ApprovalQueuePage.jsx").then((m) => ({ default: m.ApprovalQueuePage }))
);
const CalendarPage = lazy(() =>
  import("./pages/CalendarPage.jsx").then((m) => ({ default: m.CalendarPage }))
);
const ConnectedAccountsPage = lazy(() =>
  import("./pages/ConnectedAccountsPage.jsx").then((m) => ({ default: m.ConnectedAccountsPage }))
);
const AnalyticsPage = lazy(() =>
  import("./pages/AnalyticsPage.jsx").then((m) => ({ default: m.AnalyticsPage }))
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage.jsx").then((m) => ({ default: m.SettingsPage }))
);
const ProfilePage = lazy(() =>
  import("./pages/ProfilePage.jsx").then((m) => ({ default: m.ProfilePage }))
);

function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route element={<PublicLayout />}>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                  </Route>

                  <Route element={<ProtectedRoute />}>
                    <Route element={<DashboardLayout />}>
                      <Route path="/dashboard" element={<DashboardPage />} />
                      <Route path="/generator" element={<AIGeneratorPage />} />
                      <Route path="/content" element={<ContentLibraryPage />} />
                      <Route path="/content/new" element={<ContentEditorPage />} />
                      <Route path="/content/:id" element={<ContentEditorPage />} />
                      <Route path="/approvals" element={<ApprovalQueuePage />} />
                      <Route path="/calendar" element={<CalendarPage />} />
                      <Route path="/accounts" element={<ConnectedAccountsPage />} />
                      <Route path="/analytics" element={<AnalyticsPage />} />
                      <Route path="/settings" element={<SettingsPage />} />
                      <Route path="/profile" element={<ProfilePage />} />
                    </Route>
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
