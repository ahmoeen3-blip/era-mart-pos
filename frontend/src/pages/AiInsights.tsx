import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { TrendingUp, TrendingDown, Minus, AlertTriangle, ShoppingCart, Users } from "lucide-react";
import { api } from "@/api/client";

function formatPKR(v: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(v);
}

export default function AiInsights() {
  const [forecast, setForecast] = useState<any>(null);
  const [demand, setDemand] = useState<any>(null);
  const [suggestions, setSuggestions] = useState<any>(null);
  const [customers, setCustomers] = useState<any>(null);

  useEffect(() => {
    api.get("/ai/sales-forecast").then((r) => setForecast(r.data));
    api.get("/ai/demand-forecast").then((r) => setDemand(r.data));
    api.get("/ai/purchase-suggestions").then((r) => setSuggestions(r.data));
    api.get("/ai/customer-analytics").then((r) => setCustomers(r.data));
  }, []);

  const chartData = forecast
    ? [...forecast.historical.slice(-14), ...forecast.forecast.map((f: any) => ({ date: f.date, total: null, predicted: f.predictedTotal }))]
    : [];

  const TrendIcon = forecast?.trend === "up" ? TrendingUp : forecast?.trend === "down" ? TrendingDown : Minus;

  return (
    <div className="p-8 max-w-6xl">
      <div className="mb-2 flex items-center gap-2">
        <h1 className="text-2xl font-display font-semibold">AI Insights</h1>
      </div>
      <p className="text-slate text-sm mb-6">
        Statistical forecasts from your own sales history — not a trained ML model. Accuracy improves as more data accumulates.
      </p>

      <div className="card p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold">Sales Forecast — next 7 days</h2>
          {forecast && (
            <span className="flex items-center gap-1.5 text-sm font-medium text-slate">
              <TrendIcon size={16} className={forecast.trend === "up" ? "text-primary" : forecast.trend === "down" ? "text-danger" : ""} />
              {forecast.trend === "up" ? "Trending up" : forecast.trend === "down" ? "Trending down" : "Flat"}
            </span>
          )}
        </div>
        {forecast && (
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={chartData}>
              <CartesianGrid stroke="#14261F" strokeOpacity={0.06} vertical={false} />
              <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fontSize: 11, fill: "#5B6B66" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#5B6B66" }} axisLine={false} tickLine={false} width={40} />
              <Tooltip formatter={(v: any) => (v == null ? "—" : formatPKR(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              <Line type="monotone" dataKey="total" stroke="#0F6B4C" strokeWidth={2.5} dot={false} name="Actual" />
              <Line type="monotone" dataKey="predicted" stroke="#D9A441" strokeWidth={2.5} strokeDasharray="5 4" dot={false} name="Forecast" />
            </LineChart>
          </ResponsiveContainer>
        )}
        {forecast && <p className="text-xs text-slate mt-2">{forecast.method}</p>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card p-6">
          <h2 className="font-display font-semibold mb-1 flex items-center gap-2">
            <ShoppingCart size={16} className="text-accent" /> Auto Purchase Suggestions
          </h2>
          <p className="text-xs text-slate mb-4">{suggestions?.method}</p>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {suggestions?.items.map((s: any) => (
              <div key={s.productId} className="flex items-center justify-between text-sm border-b border-black/5 pb-2">
                <div className="min-w-0">
                  <div className="font-medium truncate">{s.name}</div>
                  <div className="text-xs text-slate">
                    {s.daysLeft != null ? `${s.daysLeft} days of stock left` : "No recent sales data"}
                  </div>
                </div>
                <span className="text-accent font-semibold shrink-0 ml-2">+{s.suggestedQty}</span>
              </div>
            ))}
            {suggestions?.items.length === 0 && <p className="text-slate text-sm">Nothing urgent to reorder right now.</p>}
          </div>
        </div>

        <div className="card p-6">
          <h2 className="font-display font-semibold mb-1 flex items-center gap-2">
            <AlertTriangle size={16} className="text-danger" /> Demand Forecast
          </h2>
          <p className="text-xs text-slate mb-4">{demand?.method}</p>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {demand?.items.slice(0, 10).map((d: any) => (
              <div key={d.productId} className="flex items-center justify-between text-sm border-b border-black/5 pb-2">
                <div className="min-w-0">
                  <div className="font-medium truncate">{d.name}</div>
                  <div className="text-xs text-slate">{d.avgDailyDemand}/day avg · {d.currentStock} in stock</div>
                </div>
                <span className={`shrink-0 ml-2 font-semibold ${d.daysUntilStockout != null && d.daysUntilStockout <= 7 ? "text-danger" : "text-slate"}`}>
                  {d.daysUntilStockout != null ? `${d.daysUntilStockout}d left` : "—"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card p-6">
        <h2 className="font-display font-semibold mb-1 flex items-center gap-2">
          <Users size={16} className="text-primary" /> Customer Analytics
        </h2>
        <p className="text-xs text-slate mb-4">{customers?.method}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="text-xs font-semibold text-slate uppercase mb-2">Top Customers</div>
            <div className="space-y-1.5 text-sm">
              {customers?.topCustomers.map((c: any) => (
                <div key={c.id} className="flex justify-between">
                  <span>{c.name}</span>
                  <span className="font-medium">{formatPKR(c.totalSpent)}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-danger uppercase mb-2">At Risk (60+ days inactive)</div>
            <div className="space-y-1.5 text-sm">
              {customers?.atRiskCustomers.map((c: any) => (
                <div key={c.id} className="flex justify-between">
                  <span>{c.name}</span>
                  <span className="text-slate text-xs">{c.daysSinceLastOrder}d ago</span>
                </div>
              ))}
              {customers?.atRiskCustomers.length === 0 && <p className="text-slate text-sm">No at-risk customers.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
