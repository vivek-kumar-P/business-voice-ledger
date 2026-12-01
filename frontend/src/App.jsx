import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { set401Handler } from "./api/client";
import Layout from "./components/Layout";
import ProtectedRoute, { PublicOnlyRoute } from "./components/ProtectedRoute";
import { useAuth } from "./context/AuthContext";
import Dashboard from "./pages/Dashboard";
import Entries from "./pages/Entries";
import Expenses from "./pages/Expenses";
import Forecast from "./pages/Forecast";
import Insights from "./pages/Insights";
import Login from "./pages/Login";
import More from "./pages/More";
import Purchases from "./pages/Purchases";
import Register from "./pages/Register";
import Sales from "./pages/Sales";
import Suppliers from "./pages/Suppliers";

function AppRoutes() {
  const { expireSession } = useAuth();

  // Wire the global 401 handler once, so any API call that gets a 401
  // clears the session and the login page shows the "Session expired" banner.
  useEffect(() => {
    set401Handler(expireSession);
  }, [expireSession]);

  return (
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
        <Route path="dashboard"  element={<Dashboard />} />
        <Route path="purchases"  element={<Purchases />} />
        <Route path="sales"      element={<Sales />} />
        <Route path="expenses"   element={<Expenses />} />
        <Route path="suppliers"  element={<Suppliers />} />
        <Route path="entries"    element={<Entries />} />
        <Route path="more"       element={<More />} />
        <Route path="insights"   element={<Insights />} />
        <Route path="forecast"   element={<Forecast />} />
      </Route>

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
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
