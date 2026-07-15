import { NavLink } from "react-router-dom";
import { useEffect, useState } from "react";
import { LayoutGrid, ScanBarcode, Boxes, LogOut, Store, Tag, Receipt, Building2, ClipboardList, BarChart3, Users, ArrowLeftRight, UserCog, Settings as SettingsIcon, Gift, CloudOff, RefreshCw, Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { isDesktopApp, getPendingSalesCount, syncPendingSales } from "@/utils/offlineQueue";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/billing", label: "Billing", icon: ScanBarcode },
  { to: "/inventory", label: "Inventory", icon: Boxes },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/gift-cards", label: "Gift Cards", icon: Gift },
  { to: "/suppliers", label: "Suppliers", icon: Building2 },
  { to: "/purchase-orders", label: "Purchase Orders", icon: ClipboardList },
  { to: "/stock-transfers", label: "Stock Transfers", icon: ArrowLeftRight },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/ai-insights", label: "AI Insights", icon: Sparkles },
  { to: "/labels", label: "Label Designer", icon: Tag },
  { to: "/receipts", label: "Receipt Designer", icon: Receipt },
  { to: "/employees", label: "Employees", icon: UserCog },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (!isDesktopApp()) return;
    const check = () => getPendingSalesCount().then(setPendingCount);
    check();
    const interval = setInterval(check, 15000);
    return () => clearInterval(interval);
  }, []);

  async function handleSync() {
    await syncPendingSales();
    setPendingCount(await getPendingSalesCount());
  }

  return (
    <aside className="w-60 shrink-0 h-full bg-ink text-paper flex flex-col">
      <div className="px-5 py-6 flex items-center gap-2">
        <div className="w-9 h-9 rounded-lg bg-accent flex items-center justify-center">
          <Store size={18} className="text-ink" strokeWidth={2.5} />
        </div>
        <div>
          <div className="font-display font-semibold text-lg leading-none">ERA MART</div>
          <div className="text-[10px] tracking-[0.2em] text-paper/50 mt-1">POINT OF SALE</div>
        </div>
      </div>

      <nav className="flex-1 px-3 mt-4 space-y-1">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive ? "bg-primary text-white" : "text-paper/70 hover:bg-white/5 hover:text-paper"
              }`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="px-3 pb-5 pt-3 border-t border-white/10">
        {pendingCount > 0 && (
          <button
            onClick={handleSync}
            className="flex w-full items-center gap-2 px-3 py-2 mb-2 rounded-lg text-xs font-medium bg-accent/20 text-accent hover:bg-accent/30 transition-colors"
          >
            <CloudOff size={14} />
            {pendingCount} sale{pendingCount > 1 ? "s" : ""} pending sync
            <RefreshCw size={12} className="ml-auto" />
          </button>
        )}
        <div className="px-3 py-2 mb-1">
          <div className="text-sm font-medium">{user?.name}</div>
          <div className="text-xs text-paper/50 capitalize">{user?.role.toLowerCase().replace("_", " ")}</div>
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-paper/70 hover:bg-white/5 hover:text-paper transition-colors"
        >
          <LogOut size={18} />
          Log out
        </button>
      </div>
    </aside>
  );
}
