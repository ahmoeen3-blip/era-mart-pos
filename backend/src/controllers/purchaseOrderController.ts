import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { ApiError } from "../middleware/errorHandler";
import { PurchaseOrderStatus, StockMovementType } from "@prisma/client";

const poItemSchema = z.object({
  productId: z.string().min(1),
  quantityOrdered: z.number().int().positive(),
  unitCost: z.number().nonnegative(),
  taxPct: z.number().min(0).max(100).default(0),
});

const createPoSchema = z.object({
  supplierId: z.string().min(1),
  branchId: z.string().min(1),
  expectedDate: z.string().datetime().optional().nullable(),
  freightCost: z.number().nonnegative().default(0),
  notes: z.string().optional(),
  items: z.array(poItemSchema).min(1, "Purchase order must contain at least one item"),
  status: z.enum(["DRAFT", "ORDERED"]).default("DRAFT"),
});

function serialize(po: any) {
  return {
    ...po,
    subtotal: Number(po.subtotal),
    taxAmount: Number(po.taxAmount),
    freightCost: Number(po.freightCost),
    totalAmount: Number(po.totalAmount),
    items: po.items?.map((i: any) => ({
      ...i,
      unitCost: Number(i.unitCost),
      taxPct: Number(i.taxPct),
      lineTotal: Number(i.lineTotal),
    })),
  };
}

async function generatePoNumber(): Promise<string> {
  const count = await prisma.purchaseOrder.count();
  return `PO-${String(count + 1).padStart(5, "0")}`;
}

export async function createPurchaseOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createPoSchema.parse(req.body);

    let subtotal = 0;
    let taxAmount = 0;
    const lineItems = data.items.map((item) => {
      const lineBase = item.unitCost * item.quantityOrdered;
      const tax = (lineBase * item.taxPct) / 100;
      subtotal += lineBase;
      taxAmount += tax;
      return {
        productId: item.productId,
        quantityOrdered: item.quantityOrdered,
        unitCost: item.unitCost,
        taxPct: item.taxPct,
        lineTotal: lineBase + tax,
      };
    });

    const totalAmount = subtotal + taxAmount + data.freightCost;
    const poNumber = await generatePoNumber();

    const po = await prisma.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: data.supplierId,
        branchId: data.branchId,
        status: data.status as PurchaseOrderStatus,
        expectedDate: data.expectedDate ? new Date(data.expectedDate) : null,
        freightCost: data.freightCost,
        notes: data.notes,
        subtotal,
        taxAmount,
        totalAmount,
        items: { create: lineItems },
      },
      include: { items: { include: { product: true } }, supplier: true, branch: true },
    });

    res.status(201).json(serialize(po));
  } catch (err) {
    next(err);
  }
}

export async function listPurchaseOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const { supplierId, branchId, status } = req.query as Record<string, string>;
    const where: any = {};
    if (supplierId) where.supplierId = supplierId;
    if (branchId) where.branchId = branchId;
    if (status) where.status = status;

    const orders = await prisma.purchaseOrder.findMany({
      where,
      include: { supplier: true, items: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(orders.map(serialize));
  } catch (err) {
    next(err);
  }
}

export async function getPurchaseOrderById(req: Request, res: Response, next: NextFunction) {
  try {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: req.params.id },
      include: { items: { include: { product: true } }, supplier: true, branch: true },
    });
    if (!po) throw new ApiError(404, "Purchase order not found");
    res.json(serialize(po));
  } catch (err) {
    next(err);
  }
}

const receiveSchema = z.object({
  items: z
    .array(
      z.object({
        purchaseOrderItemId: z.string().min(1),
        quantityReceived: z.number().int().positive(),
      })
    )
    .min(1),
  updateCostPrice: z.boolean().default(false),
});

export async function receivePurchaseOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const data = receiveSchema.parse(req.body);
    const po = await prisma.purchaseOrder.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!po) throw new ApiError(404, "Purchase order not found");
    if (po.status === "RECEIVED" || po.status === "CANCELLED") {
      throw new ApiError(400, `Purchase order is already ${po.status.toLowerCase()}`);
    }

    await prisma.$transaction(async (tx) => {
      for (const receipt of data.items) {
        const poItem = po.items.find((i) => i.id === receipt.purchaseOrderItemId);
        if (!poItem) throw new ApiError(400, `Purchase order item ${receipt.purchaseOrderItemId} not found`);

        const remaining = poItem.quantityOrdered - poItem.quantityReceived;
        if (receipt.quantityReceived > remaining) {
          throw new ApiError(400, `Cannot receive more than the ${remaining} units still outstanding`);
        }

        await tx.purchaseOrderItem.update({
          where: { id: poItem.id },
          data: { quantityReceived: { increment: receipt.quantityReceived } },
        });

        await tx.productStock.upsert({
          where: { productId_branchId: { productId: poItem.productId, branchId: po.branchId } },
          update: { quantity: { increment: receipt.quantityReceived } },
          create: { productId: poItem.productId, branchId: po.branchId, quantity: receipt.quantityReceived },
        });

        await tx.stockMovement.create({
          data: {
            productId: poItem.productId,
            branchId: po.branchId,
            type: StockMovementType.PURCHASE_IN,
            quantity: receipt.quantityReceived,
            reference: po.poNumber,
          },
        });

        if (data.updateCostPrice) {
          await tx.product.update({ where: { id: poItem.productId }, data: { purchasePrice: poItem.unitCost } });
        }
      }

      const updatedItems = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: po.id } });
      const fullyReceived = updatedItems.every((i) => i.quantityReceived >= i.quantityOrdered);
      const partiallyReceived = updatedItems.some((i) => i.quantityReceived > 0);

      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: fullyReceived
            ? PurchaseOrderStatus.RECEIVED
            : partiallyReceived
            ? PurchaseOrderStatus.PARTIALLY_RECEIVED
            : po.status,
        },
      });
    });

    const updated = await prisma.purchaseOrder.findUnique({
      where: { id: po.id },
      include: { items: { include: { product: true } }, supplier: true },
    });
    res.json(serialize(updated));
  } catch (err) {
    next(err);
  }
}

export async function cancelPurchaseOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const po = await prisma.purchaseOrder.findUnique({ where: { id: req.params.id } });
    if (!po) throw new ApiError(404, "Purchase order not found");
    if (po.status === "RECEIVED") throw new ApiError(400, "Cannot cancel a fully received purchase order");

    await prisma.purchaseOrder.update({ where: { id: po.id }, data: { status: PurchaseOrderStatus.CANCELLED } });
    res.json({ message: "Purchase order cancelled" });
  } catch (err) {
    next(err);
  }
}
