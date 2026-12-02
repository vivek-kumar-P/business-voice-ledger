import { lazy, Suspense, useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { set401Handler } from "./api/client";
import Layout from "./components/Layout";
import ProtectedRoute, { PublicOnlyRoute } from "./components/ProtectedRoute";
import { useAuth } from "./context/AuthContext";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Entries = lazy(() => import("./pages/Entries"));
const Expenses = lazy(() => import("./pages/Expenses"));
const Forecast = lazy(() => import("./pages/Forecast"));
const Insights = lazy(() => import("./pages/Insights"));
const Login = lazy(() => import("./pages/Login"));
const More = lazy(() => import("./pages/More"));
const Purchases = lazy(() => import("./pages/Purchases"));
const Register = lazy(() => import("./pages/Register"));
const Sales = lazy(() => import("./pages/Sales"));
const Suppliers = lazy(() => import("./pages/Suppliers"));

function PageSkeleton() {
  return (
    <div className="space-y-3 p-4" role="status" aria-label="Loading page">
      <div className="h-11 animate-pulse rounded-xl bg-slate-200" />
      <div className="h-32 animate-pulse rounded-xl bg-slate-200" />
      <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
    </div>
  );
}

function AppRoutes() {
  const { expireSession } = useAuth();

  // Wire the global 401 handler once, so any API call that gets a 401
  // clears the session and the login page shows the "Session expired" banner.
  useEffect(() => {
    set401Handler(expireSession);
  }, [expireSession]);

  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        {/* Public-only routes (redirect to /dashboard if already logged in) */}
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <Login />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnlyRoute>
              <Register />
            </PublicOnlyRoute>
          }
        />

        {/* Protected app routes */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="purchases" element={<Purchases />} />
          <Route path="sales" element={<Sales />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="suppliers" element={<Suppliers />} />
          <Route path="entries" element={<Entries />} />
          <Route path="more" element={<More />} />
          <Route path="insights" element={<Insights />} />
          <Route path="forecast" element={<Forecast />} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    SplashScreen.hide().catch((error) => {
      console.error("Could not hide the native splash screen.", error);
    });
  }, []);

  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
