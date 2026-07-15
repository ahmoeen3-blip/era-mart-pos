import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/db";
import { SaleStatus, StockMovementType } from "@prisma/client";

// Everything here is transparent statistics (linear regression / moving averages on your
// own historical data) — not a trained ML model. With a fresh install there's little
// history to learn from, so treat early results as rough until a few weeks of real sales
// have accumulated.

function linearRegression(points: number[]): { slope: number; intercept: number } {
  const n = points.length;
  if (n < 2) return { slope: 0, intercept: points[0] || 0 };
  const xs = points.map((_, i) => i);
  const xMean = xs.reduce((a, b) => a + b, 0) / n;
  const yMean = points.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - xMean) * (points[i] - yMean);
    den += (xs[i] - xMean) ** 2;
  }
  const slope = den === 0 ? 0 : num / den;
  const intercept = yMean - slope * xMean;
  return { slope, intercept };
}

export async function getSalesForecast(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId, historyDays = "30", forecastDays = "7" } = req.query as Record<string, string>;
    const days = Number(historyDays);
    const since = new Date();
    since.setDate(since.getDate() - days);
    since.setHours(0, 0, 0, 0);

    const where: any = { status: SaleStatus.COMPLETED, createdAt: { gte: since } };
    if (branchId) where.branchId = branchId;

    const sales = await prisma.sale.findMany({ where, select: { totalAmount: true, createdAt: true } });

    const dailyTotals: number[] = [];
    for (let i = 0; i < days; i++) {
      const day = new Date(since); day.setDate(day.getDate() + i);
      const next = new Date(day); next.setDate(next.getDate() + 1);
      const total = sales.filter((s) => s.createdAt >= day && s.createdAt < next).reduce((sum, s) => sum + Number(s.totalAmount), 0);
      dailyTotals.push(total);
    }

    const { slope, intercept } = linearRegression(dailyTotals);
    const forecast = [];
    const fDays = Number(forecastDays);
    for (let i = 0; i < fDays; i++) {
      const x = days + i;
      const day = new Date();
      day.setDate(day.getDate() + i + 1);
      forecast.push({
        date: day.toISOString().slice(0, 10),
        predictedTotal: Math.max(0, Math.round(slope * x + intercept)),
      });
    }

    const trend = slope > 1 ? "up" : slope < -1 ? "down" : "flat";

    res.json({
      historical: dailyTotals.map((total, i) => {
        const d = new Date(since); d.setDate(d.getDate() + i);
        return { date: d.toISOString().slice(0, 10), total };
      }),
      forecast,
      trend,
      dailyGrowth: Math.round(slope),
      method: "Linear regression over trailing daily sales totals — a transparent statistical projection, not a trained ML model.",
    });
  } catch (err) {
    next(err);
  }
}

export async function getDemandForecast(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId, days = "30" } = req.query as Record<string, string>;
    const lookbackDays = Number(days);
    const since = new Date();
    since.setDate(since.getDate() - lookbackDays);

    const where: any = { type: StockMovementType.SALE_OUT, createdAt: { gte: since } };
    if (branchId) where.branchId = branchId;

    const movements = await prisma.stockMovement.findMany({ where, include: { product: { include: { stocks: true } } } });

    const byProduct = new Map<string, { name: string; totalSold: number; currentStock: number; lowStockThreshold: number }>();
    for (const m of movements) {
      const key = m.productId;
      const existing = byProduct.get(key);
      const currentStock = m.product.stocks.reduce((s, st) => s + (branchId ? (st.branchId === branchId ? st.quantity : 0) : st.quantity), 0);
      if (existing) {
        existing.totalSold += m.quantity;
      } else {
        byProduct.set(key, {
          name: m.product.name,
          totalSold: m.quantity,
          currentStock,
          lowStockThreshold: m.product.lowStockThreshold,
        });
      }
    }

    const results = Array.from(byProduct.entries()).map(([productId, v]) => {
      const avgDailyDemand = v.totalSold / lookbackDays;
      const daysUntilStockout = avgDailyDemand > 0 ? Math.floor(v.currentStock / avgDailyDemand) : null;
      const suggestedReorderQty = Math.max(0, Math.ceil(avgDailyDemand * 14 - v.currentStock));
      return {
        productId,
        name: v.name,
        avgDailyDemand: Math.round(avgDailyDemand * 100) / 100,
        currentStock: v.currentStock,
        daysUntilStockout,
        suggestedReorderQty,
      };
    });

    results.sort((a, b) => (a.daysUntilStockout ?? 9999) - (b.daysUntilStockout ?? 9999));

    res.json({
      items: results,
      method: `Average daily units sold over the trailing ${lookbackDays} days, projected forward against current stock.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function getPurchaseSuggestions(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId } = req.query as Record<string, string>;
    const since = new Date();
    since.setDate(since.getDate() - 30);

    const where: any = { type: StockMovementType.SALE_OUT, createdAt: { gte: since } };
    if (branchId) where.branchId = branchId;

    const movements = await prisma.stockMovement.findMany({ where, include: { product: { include: { stocks: true } } } });
    const byProduct = new Map<string, { name: string; sku: string; totalSold: number; currentStock: number; threshold: number }>();

    for (const m of movements) {
      const currentStock = m.product.stocks.reduce((s, st) => s + (branchId ? (st.branchId === branchId ? st.quantity : 0) : st.quantity), 0);
      const existing = byProduct.get(m.productId);
      if (existing) existing.totalSold += m.quantity;
      else byProduct.set(m.productId, { name: m.product.name, sku: m.product.sku, totalSold: m.quantity, currentStock, threshold: m.product.lowStockThreshold });
    }

    const suggestions = Array.from(byProduct.entries())
      .map(([productId, v]) => {
        const avgDaily = v.totalSold / 30;
        const daysLeft = avgDaily > 0 ? v.currentStock / avgDaily : Infinity;
        const suggestedQty = Math.max(0, Math.ceil(avgDaily * 21 - v.currentStock));
        return { productId, name: v.name, sku: v.sku, currentStock: v.currentStock, avgDailySales: Math.round(avgDaily * 100) / 100, daysLeft: Number.isFinite(daysLeft) ? Math.floor(daysLeft) : null, suggestedQty };
      })
      .filter((s) => s.suggestedQty > 0 && (s.daysLeft === null || s.daysLeft <= 14))
      .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));

    res.json({ items: suggestions, method: "Products projected to run out within 14 days at current sales pace; suggested quantity covers 3 weeks of average demand." });
  } catch (err) {
    next(err);
  }
}

export async function getCustomerAnalytics(_req: Request, res: Response, next: NextFunction) {
  try {
    const customers = await prisma.customer.findMany({
      include: { sales: { where: { status: SaleStatus.COMPLETED } } },
    });

    const analytics = customers
      .filter((c) => c.sales.length > 0)
      .map((c) => {
        const totalSpent = c.sales.reduce((s, sale) => s + Number(sale.totalAmount), 0);
        const orderCount = c.sales.length;
        const avgOrderValue = totalSpent / orderCount;
        const lastOrder = c.sales.reduce((latest, s) => (s.createdAt > latest ? s.createdAt : latest), c.sales[0].createdAt);
        const daysSinceLastOrder = Math.floor((Date.now() - lastOrder.getTime()) / (1000 * 60 * 60 * 24));
        return {
          id: c.id,
          name: c.name,
          totalSpent,
          orderCount,
          avgOrderValue: Math.round(avgOrderValue),
          daysSinceLastOrder,
          atRisk: daysSinceLastOrder > 60,
        };
      })
      .sort((a, b) => b.totalSpent - a.totalSpent);

    res.json({
      topCustomers: analytics.slice(0, 10),
      atRiskCustomers: analytics.filter((a) => a.atRisk).sort((a, b) => b.totalSpent - a.totalSpent),
      method: "Ranked by total historical spend; 'at risk' means no completed purchase in the last 60 days.",
    });
  } catch (err) {
    next(err);
  }
}
