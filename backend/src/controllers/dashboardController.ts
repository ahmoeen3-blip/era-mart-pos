import { Request, Response, NextFunction } from "express";
import { Prisma, SaleStatus, PaymentMethod } from "@prisma/client";
import { prisma } from "../config/db";

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function startOfMonth() {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function getSummary(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId } = req.query as Record<string, string>;
    const branchFilter = branchId ? { branchId } : {};
    const completedFilter = { status: SaleStatus.COMPLETED };

    const branchClause = branchId ? Prisma.sql`AND ps."branchId" = ${branchId}` : Prisma.sql``;

    const [todaySales, monthSales, lowStockCount, outOfStockCount, pendingCreditSales, recentSales] =
      await Promise.all([
        prisma.sale.aggregate({
          where: { ...branchFilter, ...completedFilter, createdAt: { gte: startOfToday() } },
          _sum: { totalAmount: true },
          _count: true,
        }),
        prisma.sale.aggregate({
          where: { ...branchFilter, ...completedFilter, createdAt: { gte: startOfMonth() } },
          _sum: { totalAmount: true },
          _count: true,
        }),
        prisma.$queryRaw<{ count: bigint }[]>(
          Prisma.sql`SELECT COUNT(*)::bigint as count FROM (
             SELECT p.id, SUM(ps.quantity) as qty, p."lowStockThreshold" as threshold
             FROM products p
             JOIN product_stocks ps ON ps."productId" = p.id
             WHERE p."isActive" = true ${branchClause}
             GROUP BY p.id, p."lowStockThreshold"
             HAVING SUM(ps.quantity) <= p."lowStockThreshold" AND SUM(ps.quantity) > 0
           ) sub`
        ),
        prisma.$queryRaw<{ count: bigint }[]>(
          Prisma.sql`SELECT COUNT(*)::bigint as count FROM (
             SELECT p.id, SUM(ps.quantity) as qty
             FROM products p
             JOIN product_stocks ps ON ps."productId" = p.id
             WHERE p."isActive" = true ${branchClause}
             GROUP BY p.id
             HAVING SUM(ps.quantity) <= 0
           ) sub`
        ),
        prisma.sale.aggregate({
          where: { ...branchFilter, paymentMethod: PaymentMethod.CREDIT, status: SaleStatus.COMPLETED },
          _sum: { totalAmount: true, paidAmount: true },
        }),
        prisma.sale.findMany({
          where: { ...branchFilter, status: SaleStatus.COMPLETED },
          orderBy: { createdAt: "desc" },
          take: 10,
          include: { cashier: { select: { name: true } }, customer: { select: { name: true } } },
        }),
      ]);

    // Rough profit estimate: sum(sellingPrice - purchasePrice) * qty for today's completed sales
    const todayItems = await prisma.saleItem.findMany({
      where: { sale: { ...branchFilter, status: SaleStatus.COMPLETED, createdAt: { gte: startOfToday() } } },
      include: { product: true },
    });
    const todayProfit = todayItems.reduce((sum, item) => {
      const cost = Number(item.product.purchasePrice) * item.quantity;
      const revenue = Number(item.lineTotal);
      return sum + (revenue - cost);
    }, 0);

    res.json({
      todaySales: {
        total: Number(todaySales._sum.totalAmount ?? 0),
        count: todaySales._count,
        profit: Math.round(todayProfit * 100) / 100,
      },
      monthSales: {
        total: Number(monthSales._sum.totalAmount ?? 0),
        count: monthSales._count,
      },
      lowStockCount: Number(lowStockCount[0]?.count ?? 0),
      outOfStockCount: Number(outOfStockCount[0]?.count ?? 0),
      pendingCredit: Number(pendingCreditSales._sum.totalAmount ?? 0) - Number(pendingCreditSales._sum.paidAmount ?? 0),
      recentSales: recentSales.map((s) => ({
        id: s.id,
        invoiceNo: s.invoiceNo,
        totalAmount: Number(s.totalAmount),
        cashier: s.cashier?.name,
        customer: s.customer?.name ?? "Walk-in",
        createdAt: s.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function getSalesTrend(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId, days = "14" } = req.query as Record<string, string>;
    const since = new Date();
    since.setDate(since.getDate() - Number(days));
    since.setHours(0, 0, 0, 0);

    const branchClause = branchId ? Prisma.sql`AND "branchId" = ${branchId}` : Prisma.sql``;

    const rows = await prisma.$queryRaw<{ day: string; total: string }[]>(
      Prisma.sql`SELECT to_char("createdAt", 'YYYY-MM-DD') as day, SUM("totalAmount")::text as total
       FROM sales
       WHERE status = 'COMPLETED' AND "createdAt" >= ${since}
       ${branchClause}
       GROUP BY day ORDER BY day ASC`
    );

    res.json(rows.map((r) => ({ day: r.day, total: Number(r.total) })));
  } catch (err) {
    next(err);
  }
}

export async function getTopProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId, limit = "10" } = req.query as Record<string, string>;
    const branchClause = branchId ? Prisma.sql`AND s."branchId" = ${branchId}` : Prisma.sql``;
    const limitNum = Math.min(Number(limit) || 10, 100);

    const rows = await prisma.$queryRaw<{ id: string; name: string; qty: string; revenue: string }[]>(
      Prisma.sql`SELECT p.id, p.name, SUM(si.quantity)::text as qty, SUM(si."lineTotal")::text as revenue
       FROM sale_items si
       JOIN products p ON p.id = si."productId"
       JOIN sales s ON s.id = si."saleId"
       WHERE s.status = 'COMPLETED' ${branchClause}
       GROUP BY p.id, p.name
       ORDER BY SUM(si.quantity) DESC
       LIMIT ${limitNum}`
    );

    res.json(rows.map((r) => ({ id: r.id, name: r.name, quantitySold: Number(r.qty), revenue: Number(r.revenue) })));
  } catch (err) {
    next(err);
  }
}