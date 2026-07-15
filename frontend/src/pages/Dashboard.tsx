import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { TrendingUp, Wallet, PackageX, AlertTriangle, CreditCard } from "lucide-react";
import { api } from "@/api/client";
import { DashboardSummary } from "@/types";

function formatPKR(value: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(
    value
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  tone?: "default" | "danger" | "accent";
}

function KpiCard({ label, value, sub, icon: Icon, tone = "default" }: KpiCardProps) {
  const toneClasses = {
    default: "bg-primary-light text-primary",
    danger: "bg-danger-light text-danger",
    accent: "bg-accent-light text-accent",
  }[tone];

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs font-medium text-slate uppercase tracking-wide">{label}</div>
          <div className="text-2xl font-display font-semibold mt-2">{value}</div>
          {sub && <div className="text-xs text-slate mt-1">{sub}</div>}
        </div>
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${toneClasses}`}>
          <Icon size={18} />
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [trend, setTrend] = useState<{ day: string; total: number }[]>([]);
  const [topProducts, setTopProducts] = useState<{ name: string; quantitySold: number; revenue: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [s, t, p] = await Promise.all([
          api.get("/dashboard/summary"),
          api.get("/dashboard/sales-trend", { params: { days: 14 } }),
          api.get("/dashboard/top-products", { params: { limit: 5 } }),
        ]);
        setSummary(s.data);
        setTrend(t.data);
        setTopProducts(p.data);
      } catch (err: any) {
        setError(err.response?.data?.message || "Could not reach the backend. Is the API server running?");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return <div className="p-8 text-slate">Loading dashboard...</div>;
  }

  if (error) {
    return (
      <div className="p-8">
        <div className="card p-5 bg-danger-light text-danger">{error}</div>
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="p-8 max-w-7xl">
      <div className="mb-7">
        <h1 className="text-2xl font-display font-semibold">Dashboard</h1>
        <p className="text-slate text-sm mt-1">Here's how the store is doing today.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <KpiCard label="Today's Sales" value={formatPKR(summary.todaySales.total)} sub={`${summary.todaySales.count} invoices`} icon={TrendingUp} />
        <KpiCard label="Today's Profit" value={formatPKR(summary.todaySales.profit)} icon={Wallet} tone="accent" />
        <KpiCard label="Monthly Sales" value={formatPKR(summary.monthSales.total)} sub={`${summary.monthSales.count} invoices`} icon={TrendingUp} />
        <KpiCard label="Low Stock Items" value={String(summary.lowStockCount)} icon={AlertTriangle} tone="danger" />
        <KpiCard label="Out of Stock" value={String(summary.outOfStockCount)} icon={PackageX} tone="danger" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-6 lg:col-span-2">
          <h2 className="font-display font-semibold mb-4">Sales — last 14 days</h2>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={trend}>
              <CartesianGrid stroke="#14261F" strokeOpacity={0.06} vertical={false} />
              <XAxis
                dataKey="day"
                tickFormatter={(d) => d.slice(5)}
                tick={{ fontSize: 11, fill: "#5B6B66" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={{ fontSize: 11, fill: "#5B6B66" }} axisLine={false} tickLine={false} width={40} />
              <Tooltip
                formatter={(v: number) => formatPKR(v)}
                contentStyle={{ borderRadius: 8, border: "1px solid rgba(20,38,31,0.1)", fontSize: 12 }}
              />
              <Line type="monotone" dataKey="total" stroke="#0F6B4C" strokeWidth={2.5} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card p-6">
          <h2 className="font-display font-semibold mb-4">Top Products</h2>
          <div className="space-y-3">
            {topProducts.length === 0 && <p className="text-sm text-slate">No sales recorded yet.</p>}
            {topProducts.map((p, i) => (
              <div key={p.name} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-mono text-slate w-5">{i + 1}</span>
                  <span className="truncate">{p.name}</span>
                </div>
                <span className="font-medium shrink-0 ml-2">{p.quantitySold} sold</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card p-6 mt-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold">Recent Sales</h2>
          {summary.pendingCredit > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-danger">
              <CreditCard size={14} /> {formatPKR(summary.pendingCredit)} pending credit
            </div>
          )}
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate uppercase tracking-wide border-b border-black/5">
              <th className="pb-2 font-medium">Invoice</th>
              <th className="pb-2 font-medium">Customer</th>
              <th className="pb-2 font-medium">Cashier</th>
              <th className="pb-2 font-medium text-right">Amount</th>
              <th className="pb-2 font-medium text-right">Time</th>
            </tr>
          </thead>
          <tbody>
            {summary.recentSales.map((s) => (
              <tr key={s.id} className="border-b border-black/5 last:border-0">
                <td className="py-2.5 font-mono text-xs">{s.invoiceNo}</td>
                <td className="py-2.5">{s.customer}</td>
                <td className="py-2.5">{s.cashier}</td>
                <td className="py-2.5 text-right font-medium">{formatPKR(s.totalAmount)}</td>
                <td className="py-2.5 text-right text-slate text-xs">
                  {new Date(s.createdAt).toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit" })}
                </td>
              </tr>
            ))}
            {summary.recentSales.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate">
                  No sales yet today. Head to Billing to ring up the first one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
