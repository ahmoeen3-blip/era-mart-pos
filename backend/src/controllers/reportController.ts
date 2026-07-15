import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/db";
import { SaleStatus } from "@prisma/client";
import { sendCsv, sendXlsx, sendPdf, ReportColumn } from "../utils/reportExport";

type Format = "json" | "csv" | "xlsx" | "pdf";

function parseDateRange(query: Record<string, string>) {
  const from = query.from ? new Date(query.from) : new Date(new Date().setDate(new Date().getDate() - 30));
  const to = query.to ? new Date(query.to) : new Date();
  to.setHours(23, 59, 59, 999);
  return { from, to };
}

async function respond(
  req: Request,
  res: Response,
  opts: { filename: string; title: string; subtitle: string; columns: ReportColumn[]; rows: Record<string, unknown>[] }
) {
  const format = (req.query.format as Format) || "json";
  if (format === "csv") return sendCsv(res, opts.filename, opts.columns, opts.rows);
  if (format === "xlsx") return sendXlsx(res, opts.filename, opts.title, opts.columns, opts.rows);
  if (format === "pdf") return sendPdf(res, opts.filename, opts.title, opts.subtitle, opts.columns, opts.rows);
  return res.json({ title: opts.title, subtitle: opts.subtitle, columns: opts.columns, rows: opts.rows });
}

export async function salesReport(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId } = req.query as Record<string, string>;
    const { from, to } = parseDateRange(req.query as Record<string, string>);

    const sales = await prisma.sale.findMany({
      where: {
        createdAt: { gte: from, lte: to },
        status: SaleStatus.COMPLETED,
        ...(branchId ? { branchId } : {}),
      },
      include: { cashier: { select: { name: true } }, customer: { select: { name: true } }, branch: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });

    const rows = sales.map((s) => ({
      invoiceNo: s.invoiceNo,
      date: s.createdAt.toLocaleString("en-PK"),
      branch: s.branch.name,
      customer: s.customer?.name || "Walk-in",
      cashier: s.cashier.name,
      paymentMethod: s.paymentMethod,
      subtotal: Number(s.subtotal).toFixed(2),
      discount: Number(s.discountAmount).toFixed(2),
      tax: Number(s.taxAmount).toFixed(2),
      total: Number(s.totalAmount).toFixed(2),
    }));

    const columns: ReportColumn[] = [
      { key: "invoiceNo", header: "Invoice #" },
      { key: "date", header: "Date" },
      { key: "branch", header: "Branch" },
      { key: "customer", header: "Customer" },
      { key: "cashier", header: "Cashier" },
      { key: "paymentMethod", header: "Payment" },
      { key: "subtotal", header: "Subtotal", align: "right" },
      { key: "discount", header: "Discount", align: "right" },
      { key: "tax", header: "Tax", align: "right" },
      { key: "total", header: "Total", align: "right" },
    ];

    const grandTotal = sales.reduce((sum, s) => sum + Number(s.totalAmount), 0);

    await respond(req, res, {
      filename: `sales-report-${from.toISOString().slice(0, 10)}_${to.toISOString().slice(0, 10)}`,
      title: "Sales Report",
      subtitle: `${from.toLocaleDateString("en-PK")} to ${to.toLocaleDateString("en-PK")} — ${sales.length} invoices — Grand Total Rs. ${grandTotal.toFixed(2)}`,
      columns,
      rows,
    });
  } catch (err) {
    next(err);
  }
}

export async function stockReport(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId, lowStockOnly } = req.query as Record<string, string>;

    const products = await prisma.product.findMany({
      where: { isActive: true },
      include: { category: true, stocks: branchId ? { where: { branchId } } : true },
      orderBy: { name: "asc" },
    });

    let rows = products.map((p) => {
      const totalStock = p.stocks.reduce((sum, s) => sum + s.quantity, 0);
      return {
        name: p.name,
        sku: p.sku,
        category: p.category?.name || "—",
        unit: p.unit,
        stock: totalStock,
        purchasePrice: Number(p.purchasePrice).toFixed(2),
        sellingPrice: Number(p.sellingPrice).toFixed(2),
        stockValue: (totalStock * Number(p.purchasePrice)).toFixed(2),
        status: totalStock <= 0 ? "OUT OF STOCK" : totalStock <= p.lowStockThreshold ? "LOW STOCK" : "OK",
      };
    });

    if (lowStockOnly === "true") {
      rows = rows.filter((r) => r.status !== "OK");
    }

    const columns: ReportColumn[] = [
      { key: "name", header: "Product" },
      { key: "sku", header: "SKU" },
      { key: "category", header: "Category" },
      { key: "unit", header: "Unit" },
      { key: "stock", header: "Stock", align: "right" },
      { key: "purchasePrice", header: "Cost Price", align: "right" },
      { key: "sellingPrice", header: "Selling Price", align: "right" },
      { key: "stockValue", header: "Stock Value", align: "right" },
      { key: "status", header: "Status" },
    ];

    const totalStockValue = rows.reduce((sum, r) => sum + Number(r.stockValue), 0);

    await respond(req, res, {
      filename: `stock-report-${new Date().toISOString().slice(0, 10)}`,
      title: "Stock / Inventory Report",
      subtitle: `${rows.length} products — Total Stock Value Rs. ${totalStockValue.toFixed(2)}`,
      columns,
      rows,
    });
  } catch (err) {
    next(err);
  }
}

export async function taxReport(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId } = req.query as Record<string, string>;
    const { from, to } = parseDateRange(req.query as Record<string, string>);

    const sales = await prisma.sale.findMany({
      where: {
        createdAt: { gte: from, lte: to },
        status: SaleStatus.COMPLETED,
        ...(branchId ? { branchId } : {}),
      },
      orderBy: { createdAt: "asc" },
    });

    // Group by calendar day
    const byDay = new Map<string, { sales: number; taxable: number; tax: number }>();
    for (const s of sales) {
      const day = s.createdAt.toISOString().slice(0, 10);
      const entry = byDay.get(day) || { sales: 0, taxable: 0, tax: 0 };
      entry.sales += 1;
      entry.taxable += Number(s.subtotal) - Number(s.discountAmount);
      entry.tax += Number(s.taxAmount);
      byDay.set(day, entry);
    }

    const rows = Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, v]) => ({
        date: day,
        invoiceCount: v.sales,
        taxableAmount: v.taxable.toFixed(2),
        taxCollected: v.tax.toFixed(2),
      }));

    const columns: ReportColumn[] = [
      { key: "date", header: "Date" },
      { key: "invoiceCount", header: "Invoices", align: "right" },
      { key: "taxableAmount", header: "Taxable Amount", align: "right" },
      { key: "taxCollected", header: "Tax Collected (GST)", align: "right" },
    ];

    const totalTax = rows.reduce((sum, r) => sum + Number(r.taxCollected), 0);

    await respond(req, res, {
      filename: `tax-report-${from.toISOString().slice(0, 10)}_${to.toISOString().slice(0, 10)}`,
      title: "Tax (GST) Report",
      subtitle: `${from.toLocaleDateString("en-PK")} to ${to.toLocaleDateString("en-PK")} — Total Tax Collected Rs. ${totalTax.toFixed(2)}`,
      columns,
      rows,
    });
  } catch (err) {
    next(err);
  }
}
