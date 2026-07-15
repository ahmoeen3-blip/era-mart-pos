import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { ApiError } from "../middleware/errorHandler";

// A genuine local backup: dumps every core table to one JSON file the owner can store
// wherever they like (USB drive, Google Drive folder, etc.) and re-import later. This is
// the same idea as the spec's "Local Backup" / "Google Drive Backup" — the JSON file is
// the backup artifact; where you park the file (local disk vs. a synced Drive folder) is
// up to you, since actual Google Drive API upload needs its own OAuth credentials to wire in.
export async function exportBackup(_req: Request, res: Response, next: NextFunction) {
  try {
    const [
      branches, users, categories, products, productStocks, customers, customerGroups,
      suppliers, sales, saleItems, purchaseOrders, purchaseOrderItems, stockTransfers,
      stockTransferItems, labelTemplates, receiptTemplates, loyaltySettings,
    ] = await Promise.all([
      prisma.branch.findMany(),
      prisma.user.findMany(),
      prisma.category.findMany(),
      prisma.product.findMany(),
      prisma.productStock.findMany(),
      prisma.customer.findMany(),
      prisma.customerGroup.findMany(),
      prisma.supplier.findMany(),
      prisma.sale.findMany(),
      prisma.saleItem.findMany(),
      prisma.purchaseOrder.findMany(),
      prisma.purchaseOrderItem.findMany(),
      prisma.stockTransfer.findMany(),
      prisma.stockTransferItem.findMany(),
      prisma.labelTemplate.findMany(),
      prisma.receiptTemplate.findMany(),
      prisma.loyaltySettings.findMany(),
    ]);

    const backup = {
      meta: { generatedAt: new Date().toISOString(), version: 1, app: "ERA MART POS" },
      branches, users, categories, products, productStocks, customers, customerGroups,
      suppliers, sales, saleItems, purchaseOrders, purchaseOrderItems, stockTransfers,
      stockTransferItems, labelTemplates, receiptTemplates, loyaltySettings,
    };

    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="era-mart-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify(backup, null, 2));
  } catch (err) {
    next(err);
  }
}

const backupSchema = z.object({
  meta: z.object({ app: z.string() }),
  branches: z.array(z.any()),
  categories: z.array(z.any()),
  products: z.array(z.any()),
  productStocks: z.array(z.any()),
});

// Restores products/categories/branches/stock from a previously exported JSON file.
// Users, sales, and financial history are intentionally NOT overwritten by import to avoid
// silently destroying transactions recorded after the backup was taken — this restores
// the catalog/stock side, which is the common "I need my product list back" scenario.
export async function importBackup(req: Request, res: Response, next: NextFunction) {
  try {
    const data = backupSchema.parse(req.body);
    if (data.meta.app !== "ERA MART POS") {
      throw new ApiError(400, "This file doesn't look like an ERA MART POS backup");
    }

    const restored = { branches: 0, categories: 0, products: 0, productStocks: 0 };

    await prisma.$transaction(async (tx) => {
      for (const b of data.branches) {
        await tx.branch.upsert({ where: { id: b.id }, update: b, create: b });
        restored.branches++;
      }
      for (const c of data.categories) {
        await tx.category.upsert({ where: { id: c.id }, update: c, create: c });
        restored.categories++;
      }
      for (const p of data.products) {
        await tx.product.upsert({ where: { id: p.id }, update: p, create: p });
        restored.products++;
      }
      for (const ps of data.productStocks) {
        await tx.productStock.upsert({
          where: { productId_branchId: { productId: ps.productId, branchId: ps.branchId } },
          update: { quantity: ps.quantity },
          create: ps,
        });
        restored.productStocks++;
      }
    });

    res.json({ message: "Backup restored successfully", restored });
  } catch (err) {
    next(err);
  }
}
