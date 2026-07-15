import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { PaymentMethod } from "@prisma/client";
import { ApiError } from "../middleware/errorHandler";

function serialize(s: any) {
  return { ...s, openingBalance: Number(s.openingBalance) };
}

export async function listSuppliers(req: Request, res: Response, next: NextFunction) {
  try {
    const { search } = req.query as Record<string, string>;
    const where: any = { isActive: true };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { phone: { contains: search } },
      ];
    }
    const suppliers = await prisma.supplier.findMany({ where, orderBy: { name: "asc" } });
    res.json(suppliers.map(serialize));
  } catch (err) {
    next(err);
  }
}

const supplierSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  address: z.string().optional().nullable(),
  ntn: z.string().optional().nullable(),
  openingBalance: z.number().default(0),
});

export async function createSupplier(req: Request, res: Response, next: NextFunction) {
  try {
    const data = supplierSchema.parse(req.body);
    const supplier = await prisma.supplier.create({ data });
    res.status(201).json(serialize(supplier));
  } catch (err) {
    next(err);
  }
}

export async function updateSupplier(req: Request, res: Response, next: NextFunction) {
  try {
    const data = supplierSchema.partial().parse(req.body);
    const supplier = await prisma.supplier.update({ where: { id: req.params.id }, data });
    res.json(serialize(supplier));
  } catch (err) {
    next(err);
  }
}

export async function deleteSupplier(req: Request, res: Response, next: NextFunction) {
  try {
    await prisma.supplier.update({ where: { id: req.params.id }, data: { isActive: false } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

// Ledger: opening balance + all purchase order totals (what we owe) minus all payments made.
export async function getSupplierLedger(req: Request, res: Response, next: NextFunction) {
  try {
    const supplier = await prisma.supplier.findUnique({ where: { id: req.params.id } });
    if (!supplier) throw new ApiError(404, "Supplier not found");

    const [orders, payments] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where: { supplierId: supplier.id, status: { in: ["ORDERED", "PARTIALLY_RECEIVED", "RECEIVED"] } },
        orderBy: { orderDate: "desc" },
      }),
      prisma.supplierPayment.findMany({ where: { supplierId: supplier.id }, orderBy: { createdAt: "desc" } }),
    ]);

    const totalPurchases = orders.reduce((sum, o) => sum + Number(o.totalAmount), 0);
    const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const outstandingBalance = Number(supplier.openingBalance) + totalPurchases - totalPaid;

    res.json({
      supplier: serialize(supplier),
      totalPurchases,
      totalPaid,
      outstandingBalance,
      orders: orders.map((o) => ({ ...o, totalAmount: Number(o.totalAmount) })),
      payments: payments.map((p) => ({ ...p, amount: Number(p.amount) })),
    });
  } catch (err) {
    next(err);
  }
}

const paymentSchema = z.object({
  amount: z.number().positive(),
  method: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  note: z.string().optional(),
});

export async function recordSupplierPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const data = paymentSchema.parse(req.body);
    const payment = await prisma.supplierPayment.create({
      data: { ...data, supplierId: req.params.id },
    });
    res.status(201).json({ ...payment, amount: Number(payment.amount) });
  } catch (err) {
    next(err);
  }
}
