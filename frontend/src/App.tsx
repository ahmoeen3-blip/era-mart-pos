import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import Sidebar from "@/components/Sidebar";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import Billing from "@/pages/Billing";
import Inventory from "@/pages/Inventory";
import LabelDesigner from "@/pages/LabelDesigner";
import ReceiptDesigner from "@/pages/ReceiptDesigner";
import Suppliers from "@/pages/Suppliers";
import PurchaseOrders from "@/pages/PurchaseOrders";
import Reports from "@/pages/Reports";
import Customers from "@/pages/Customers";
import StockTransfers from "@/pages/StockTransfers";
import Employees from "@/pages/Employees";
import Settings from "@/pages/Settings";
import GiftCards from "@/pages/GiftCards";
import AiInsights from "@/pages/AiInsights";

function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  return (
    <div className="h-screen w-screen flex overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <ProtectedLayout>
            <Dashboard />
          </ProtectedLayout>
        }
      />
      <Route
        path="/billing"
        element={
          <ProtectedLayout>
            <Billing />
          </ProtectedLayout>
        }
      />
      <Route
        path="/inventory"
        element={
          <ProtectedLayout>
            <Inventory />
          </ProtectedLayout>
        }
      />
      <Route
        path="/labels"
        element={
          <ProtectedLayout>
            <LabelDesigner />
          </ProtectedLayout>
        }
      />
      <Route
        path="/receipts"
        element={
          <ProtectedLayout>
            <ReceiptDesigner />
          </ProtectedLayout>
        }
      />
      <Route
        path="/suppliers"
        element={
          <ProtectedLayout>
            <Suppliers />
          </ProtectedLayout>
        }
      />
      <Route
        path="/purchase-orders"
        element={
          <ProtectedLayout>
            <PurchaseOrders />
          </ProtectedLayout>
        }
      />
      <Route
        path="/reports"
        element={
          <ProtectedLayout>
            <Reports />
          </ProtectedLayout>
        }
      />
      <Route
        path="/customers"
        element={
          <ProtectedLayout>
            <Customers />
          </ProtectedLayout>
        }
      />
      <Route
        path="/stock-transfers"
        element={
          <ProtectedLayout>
            <StockTransfers />
          </ProtectedLayout>
        }
      />
      <Route
        path="/employees"
        element={
          <ProtectedLayout>
            <Employees />
          </ProtectedLayout>
        }
      />
      <Route
        path="/gift-cards"
        element={
          <ProtectedLayout>
            <GiftCards />
          </ProtectedLayout>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedLayout>
            <Settings />
          </ProtectedLayout>
        }
      />
      <Route
        path="/ai-insights"
        element={
          <ProtectedLayout>
            <AiInsights />
          </ProtectedLayout>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AuthProvider>
  );
}
