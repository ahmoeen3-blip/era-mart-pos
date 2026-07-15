import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { ApiError } from "../middleware/errorHandler";
import { TransferStatus, StockMovementType } from "@prisma/client";

const createTransferSchema = z.object({
  fromBranchId: z.string().min(1),
  toBranchId: z.string().min(1),
  notes: z.string().optional(),
  items: z
    .array(z.object({ productId: z.string().min(1), quantity: z.number().int().positive() }))
    .min(1, "Transfer must contain at least one item"),
});

async function generateTransferNumber(): Promise<string> {
  const count = await prisma.stockTransfer.count();
  return `TRF-${String(count + 1).padStart(5, "0")}`;
}

export async function createStockTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createTransferSchema.parse(req.body);
    if (data.fromBranchId === data.toBranchId) {
      throw new ApiError(400, "Source and destination branch must be different");
    }

    const transferNo = await generateTransferNumber();
    const transfer = await prisma.stockTransfer.create({
      data: {
        transferNo,
        fromBranchId: data.fromBranchId,
        toBranchId: data.toBranchId,
        notes: data.notes,
        items: { create: data.items },
      },
      include: { items: { include: { product: true } } },
    });

    res.status(201).json(transfer);
  } catch (err) {
    next(err);
  }
}

export async function listStockTransfers(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId, status } = req.query as Record<string, string>;
    const where: any = {};
    if (branchId) where.OR = [{ fromBranchId: branchId }, { toBranchId: branchId }];
    if (status) where.status = status;

    const transfers = await prisma.stockTransfer.findMany({
      where,
      include: { items: { include: { product: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json(transfers);
  } catch (err) {
    next(err);
  }
}

// Dispatch: stock leaves the source branch and is "in transit" — deducted immediately so it
// can't be double-sold at the source while physically on its way to the other branch.
export async function dispatchStockTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const transfer = await prisma.stockTransfer.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!transfer) throw new ApiError(404, "Stock transfer not found");
    if (transfer.status !== TransferStatus.PENDING) throw new ApiError(400, "Only pending transfers can be dispatched");

    await prisma.$transaction(async (tx) => {
      for (const item of transfer.items) {
        const stock = await tx.productStock.findUnique({
          where: { productId_branchId: { productId: item.productId, branchId: transfer.fromBranchId } },
        });
        const available = stock?.quantity ?? 0;
        if (available < item.quantity) {
          throw new ApiError(400, `Insufficient stock at source branch for product ${item.productId} (available: ${available})`);
        }

        await tx.productStock.update({
          where: { productId_branchId: { productId: item.productId, branchId: transfer.fromBranchId } },
          data: { quantity: { decrement: item.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            branchId: transfer.fromBranchId,
            type: StockMovementType.TRANSFER_OUT,
            quantity: item.quantity,
            reference: transfer.transferNo,
          },
        });
      }
      await tx.stockTransfer.update({ where: { id: transfer.id }, data: { status: TransferStatus.IN_TRANSIT } });
    });

    res.json({ message: "Transfer dispatched" });
  } catch (err) {
    next(err);
  }
}

export async function receiveStockTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const transfer = await prisma.stockTransfer.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!transfer) throw new ApiError(404, "Stock transfer not found");
    if (transfer.status !== TransferStatus.IN_TRANSIT) throw new ApiError(400, "Only in-transit transfers can be received");

    await prisma.$transaction(async (tx) => {
      for (const item of transfer.items) {
        await tx.productStock.upsert({
          where: { productId_branchId: { productId: item.productId, branchId: transfer.toBranchId } },
          update: { quantity: { increment: item.quantity } },
          create: { productId: item.productId, branchId: transfer.toBranchId, quantity: item.quantity },
        });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            branchId: transfer.toBranchId,
            type: StockMovementType.TRANSFER_IN,
            quantity: item.quantity,
            reference: transfer.transferNo,
          },
        });
      }
      await tx.stockTransfer.update({
        where: { id: transfer.id },
        data: { status: TransferStatus.RECEIVED, receivedAt: new Date() },
      });
    });

    res.json({ message: "Transfer received and stock updated" });
  } catch (err) {
    next(err);
  }
}

export async function cancelStockTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const transfer = await prisma.stockTransfer.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!transfer) throw new ApiError(404, "Stock transfer not found");
    if (transfer.status === TransferStatus.RECEIVED) throw new ApiError(400, "Cannot cancel a received transfer");

    await prisma.$transaction(async (tx) => {
      // If stock already left the source branch, restore it
      if (transfer.status === TransferStatus.IN_TRANSIT) {
        for (const item of transfer.items) {
          await tx.productStock.update({
            where: { productId_branchId: { productId: item.productId, branchId: transfer.fromBranchId } },
            data: { quantity: { increment: item.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              branchId: transfer.fromBranchId,
              type: StockMovementType.ADJUSTMENT_IN,
              quantity: item.quantity,
              reference: transfer.transferNo,
              note: "Transfer cancelled — stock restored to source branch",
            },
          });
        }
      }
      await tx.stockTransfer.update({ where: { id: transfer.id }, data: { status: TransferStatus.CANCELLED } });
    });

    res.json({ message: "Transfer cancelled" });
  } catch (err) {
    next(err);
  }
}
