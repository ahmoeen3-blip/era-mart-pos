import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { ApiError } from "../middleware/errorHandler";
import { PaymentMethod, SaleStatus, StockMovementType, GiftCardTransactionType } from "@prisma/client";

const saleItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPrice: z.number().nonnegative(),
  discountPct: z.number().min(0).max(100).default(0),
});

const createSaleSchema = z.object({
  branchId: z.string().min(1),
  customerId: z.string().optional().nullable(),
  shiftId: z.string().optional().nullable(),
  items: z.array(saleItemSchema).min(1, "Sale must contain at least one item"),
  discountAmount: z.number().nonnegative().default(0),
  paidAmount: z.number().nonnegative(),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  giftCardCode: z.string().optional(),
  status: z.nativeEnum(SaleStatus).default(SaleStatus.COMPLETED),
  note: z.string().optional(),
});

function serializeSale(sale: any) {
  return {
    ...sale,
    subtotal: Number(sale.subtotal),
    discountAmount: Number(sale.discountAmount),
    taxAmount: Number(sale.taxAmount),
    totalAmount: Number(sale.totalAmount),
    paidAmount: Number(sale.paidAmount),
    changeAmount: Number(sale.changeAmount),
    items: sale.items?.map((i: any) => ({
      ...i,
      unitPrice: Number(i.unitPrice),
      discountPct: Number(i.discountPct),
      discountAmt: Number(i.discountAmt),
      taxAmount: Number(i.taxAmount),
      lineTotal: Number(i.lineTotal),
    })),
  };
}

async function generateInvoiceNumber(): Promise<string> {
  const today = new Date();
  const datePart = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}${String(
    today.getDate()
  ).padStart(2, "0")}`;
  const countToday = await prisma.sale.count({
    where: { createdAt: { gte: new Date(today.setHours(0, 0, 0, 0)) } },
  });
  return `INV-${datePart}-${String(countToday + 1).padStart(4, "0")}`;
}

export async function createSale(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new ApiError(401, "Not authenticated");
    const data = createSaleSchema.parse(req.body);

    const productIds = data.items.map((i) => i.productId);
    const products = await prisma.product.findMany({ where: { id: { in: productIds } } });
    const productMap = new Map(products.map((p) => [p.id, p]));

    let subtotal = 0;
    let taxTotal = 0;
    const lineItems = data.items.map((item) => {
      const product = productMap.get(item.productId);
      if (!product) throw new ApiError(400, `Product ${item.productId} not found`);

      const lineBase = item.unitPrice * item.quantity;
      const discountAmt = (lineBase * item.discountPct) / 100;
      const taxableAmount = lineBase - discountAmt;
      const taxAmount = (taxableAmount * Number(product.taxPct)) / 100;
      const lineTotal = taxableAmount + taxAmount;

      subtotal += lineBase;
      taxTotal += taxAmount;

      return {
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountPct: item.discountPct,
        discountAmt,
        taxAmount,
        lineTotal,
      };
    });

    const totalAmount = subtotal - data.discountAmount + taxTotal;
    const changeAmount = Math.max(0, data.paidAmount - totalAmount);

    const invoiceNo = await generateInvoiceNumber();

    const sale = await prisma.$transaction(async (tx) => {
      // Gift card payment: validate balance and redeem inside the same transaction as the
      // sale, so a card can never be charged without the sale existing (or vice versa).
      let giftCard = null;
      if (data.paymentMethod === PaymentMethod.GIFT_CARD) {
        if (!data.giftCardCode) throw new ApiError(400, "Gift card code is required for gift card payment");
        giftCard = await tx.giftCard.findUnique({ where: { code: data.giftCardCode.toUpperCase() } });
        if (!giftCard) throw new ApiError(404, "No gift card found with this code");
        if (!giftCard.isActive) throw new ApiError(400, "This gift card has been deactivated");
        if (giftCard.expiryDate && new Date(giftCard.expiryDate) < new Date()) throw new ApiError(400, "This gift card has expired");
        if (Number(giftCard.balance) < totalAmount) {
          throw new ApiError(400, `Gift card balance (Rs. ${Number(giftCard.balance).toFixed(2)}) is insufficient for this total`);
        }
      }

      const created = await tx.sale.create({
        data: {
          invoiceNo,
          branchId: data.branchId,
          cashierId: req.user!.userId,
          shiftId: data.shiftId ?? null,
          customerId: data.customerId ?? null,
          subtotal,
          discountAmount: data.discountAmount,
          taxAmount: taxTotal,
          totalAmount,
          paidAmount: data.paidAmount,
          changeAmount,
          paymentMethod: data.paymentMethod,
          status: data.status,
          note: data.note,
          items: { create: lineItems },
        },
        include: { items: { include: { product: true } }, customer: true, cashier: true },
      });

      if (giftCard) {
        await tx.giftCard.update({ where: { id: giftCard.id }, data: { balance: { decrement: totalAmount } } });
        await tx.giftCardTransaction.create({
          data: {
            giftCardId: giftCard.id,
            type: GiftCardTransactionType.REDEEM,
            amount: totalAmount,
            saleId: created.id,
            note: `Redeemed for invoice ${created.invoiceNo}`,
          },
        });
      }

      // Only deduct stock for sales that actually leave the shelf
      if (data.status === SaleStatus.COMPLETED) {
        for (const item of data.items) {
          const stock = await tx.productStock.findUnique({
            where: { productId_branchId: { productId: item.productId, branchId: data.branchId } },
          });
          const currentQty = stock?.quantity ?? 0;
          if (currentQty < item.quantity) {
            const product = productMap.get(item.productId)!;
            throw new ApiError(400, `Insufficient stock for "${product.name}" (available: ${currentQty})`);
          }

          await tx.productStock.update({
            where: { productId_branchId: { productId: item.productId, branchId: data.branchId } },
            data: { quantity: { decrement: item.quantity } },
          });

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              branchId: data.branchId,
              type: StockMovementType.SALE_OUT,
              quantity: item.quantity,
              reference: created.invoiceNo,
            },
          });
        }

        // Award loyalty points based on the configured earn rate (points per PKR spent)
        if (data.customerId) {
          const settings = await tx.loyaltySettings.findUnique({ where: { id: "singleton" } });
          const pointsPerAmount = settings ? Number(settings.pointsPerAmount) : 100;
          const pointsEarned = Math.floor(totalAmount / pointsPerAmount);
          if (pointsEarned > 0) {
            await tx.customer.update({ where: { id: data.customerId }, data: { loyaltyPoints: { increment: pointsEarned } } });
            await tx.loyaltyTransaction.create({
              data: {
                customerId: data.customerId,
                saleId: created.id,
                type: "EARNED",
                points: pointsEarned,
                note: `Earned from invoice ${created.invoiceNo}`,
              },
            });
          }
        }
      }

      return created;
    });

    res.status(201).json(serializeSale(sale));
  } catch (err) {
    next(err);
  }
}

export async function listSales(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId, status, from, to, page = "1", pageSize = "50" } = req.query as Record<string, string>;

    const where: any = {};
    if (branchId) where.branchId = branchId;
    if (status) where.status = status;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }

    const take = Math.min(Number(pageSize) || 50, 200);
    const skip = (Number(page) - 1) * take;

    const [items, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: { items: true, customer: true, cashier: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.sale.count({ where }),
    ]);

    res.json({ items: items.map(serializeSale), total, page: Number(page), pageSize: take });
  } catch (err) {
    next(err);
  }
}

export async function getSaleById(req: Request, res: Response, next: NextFunction) {
  try {
    const sale = await prisma.sale.findUnique({
      where: { id: req.params.id },
      include: { items: { include: { product: true } }, customer: true, cashier: true, branch: true },
    });
    if (!sale) throw new ApiError(404, "Sale not found");
    res.json(serializeSale(sale));
  } catch (err) {
    next(err);
  }
}

export async function voidSale(req: Request, res: Response, next: NextFunction) {
  try {
    const sale = await prisma.sale.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!sale) throw new ApiError(404, "Sale not found");
    if (sale.status === SaleStatus.VOID) throw new ApiError(400, "Sale is already voided");

    await prisma.$transaction(async (tx) => {
      if (sale.status === SaleStatus.COMPLETED) {
        for (const item of sale.items) {
          await tx.productStock.update({
            where: { productId_branchId: { productId: item.productId, branchId: sale.branchId } },
            data: { quantity: { increment: item.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              branchId: sale.branchId,
              type: StockMovementType.RETURN_IN,
              quantity: item.quantity,
              reference: sale.invoiceNo,
              note: "Sale voided",
            },
          });
        }
      }
      await tx.sale.update({ where: { id: sale.id }, data: { status: SaleStatus.VOID } });
    });

    res.json({ message: "Sale voided and stock restored" });
  } catch (err) {
    next(err);
  }
}
