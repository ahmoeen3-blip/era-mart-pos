 import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { ApiError } from "../middleware/errorHandler";
import { StockMovementType } from "@prisma/client";

const productSchema = z.object({
  name: z.string().min(1),
  sku: z.string().min(1),
  barcode: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  brand: z.string().optional().nullable(),
  unit: z.string().default("pcs"),
  purchasePrice: z.number().nonnegative(),
  sellingPrice: z.number().nonnegative(),
  wholesalePrice: z.number().nonnegative().optional().nullable(),
  minPrice: z.number().nonnegative().optional().nullable(),
  maxDiscountPct: z.number().min(0).max(100).optional().nullable(),
  taxPct: z.number().min(0).max(100).default(0),
  imageUrl: z.string().optional().nullable(),
  expiryDate: z.string().datetime().optional().nullable(),
  batchNumber: z.string().optional().nullable(),
  lowStockThreshold: z.number().int().nonnegative().default(5),
  initialQuantity: z.number().int().nonnegative().optional(),
  branchId: z.string().min(1, "branchId is required to seed initial stock"),
});

function serializeProduct(p: any) {
  return {
    ...p,
    purchasePrice: Number(p.purchasePrice),
    sellingPrice: Number(p.sellingPrice),
    wholesalePrice: p.wholesalePrice != null ? Number(p.wholesalePrice) : null,
    minPrice: p.minPrice != null ? Number(p.minPrice) : null,
    maxDiscountPct: p.maxDiscountPct != null ? Number(p.maxDiscountPct) : null,
    taxPct: Number(p.taxPct),
    totalStock: p.stocks ? p.stocks.reduce((sum: number, s: any) => sum + s.quantity, 0) : undefined,
  };
}

export async function listProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const { search, categoryId, lowStockOnly, branchId, page = "1", pageSize = "50" } = req.query as Record<string, string>;

    const where: any = { isActive: true };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } },
        { barcode: { contains: search, mode: "insensitive" } },
      ];
    }
    if (categoryId) where.categoryId = categoryId;

    const take = Math.min(Number(pageSize) || 50, 200);
    const skip = (Number(page) - 1) * take;

    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { category: true, stocks: branchId ? { where: { branchId } } : true },
        orderBy: { name: "asc" },
        take,
        skip,
      }),
      prisma.product.count({ where }),
    ]);

    let serialized = items.map(serializeProduct);
    if (lowStockOnly === "true") {
      serialized = serialized.filter((p: any) => p.totalStock <= p.lowStockThreshold);
    }

    res.json({ items: serialized, total, page: Number(page), pageSize: take });
  } catch (err) {
    next(err);
  }
}

export async function getProductByBarcode(req: Request, res: Response, next: NextFunction) {
  try {
    const { barcode } = req.params;
    const product = await prisma.product.findUnique({
      where: { barcode },
      include: { category: true, stocks: true },
    });
    if (!product) throw new ApiError(404, "No product found for this barcode");
    res.json(serializeProduct(product));
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const data = productSchema.parse(req.body);

    const existingSku = await prisma.product.findUnique({ where: { sku: data.sku } });
    if (existingSku) throw new ApiError(409, `SKU "${data.sku}" already exists`);

    if (data.barcode) {
      const existingBarcode = await prisma.product.findUnique({ where: { barcode: data.barcode } });
      if (existingBarcode) throw new ApiError(409, `Barcode "${data.barcode}" already exists`);
    }

    const product = await prisma.product.create({
      data: {
        name: data.name,
        sku: data.sku,
        barcode: data.barcode ?? null,
        categoryId: data.categoryId ?? null,
        brand: data.brand ?? null,
        unit: data.unit,
        purchasePrice: data.purchasePrice,
        sellingPrice: data.sellingPrice,
        wholesalePrice: data.wholesalePrice ?? null,
        minPrice: data.minPrice ?? null,
        maxDiscountPct: data.maxDiscountPct ?? null,
        taxPct: data.taxPct,
        imageUrl: data.imageUrl ?? null,
        expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
        batchNumber: data.batchNumber ?? null,
        lowStockThreshold: data.lowStockThreshold,
        stocks: {
          create: { branchId: data.branchId, quantity: data.initialQuantity ?? 0 },
        },
      },
      include: { stocks: true, category: true },
    });

    if (data.initialQuantity && data.initialQuantity > 0) {
      await prisma.stockMovement.create({
        data: {
          productId: product.id,
          branchId: data.branchId,
          type: StockMovementType.ADJUSTMENT_IN,
          quantity: data.initialQuantity,
          note: "Initial stock on product creation",
        },
      });
    }

    res.status(201).json(serializeProduct(product));
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const data = productSchema.partial().parse(req.body);
    const { initialQuantity, branchId, ...rest } = data;

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: {
        ...rest,
        expiryDate: rest.expiryDate ? new Date(rest.expiryDate) : undefined,
      },
      include: { stocks: true, category: true },
    });

    res.json(serializeProduct(product));
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(req: Request, res: Response, next: NextFunction) {
  try {
    // Soft delete to preserve historical sales integrity
    await prisma.product.update({ where: { id: req.params.id }, data: { isActive: false } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

const stockAdjustSchema = z.object({
  branchId: z.string().min(1),
  quantity: z.number().int(),
  type: z.nativeEnum(StockMovementType),
  note: z.string().optional(),
});

export async function adjustStock(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId, quantity, type, note } = stockAdjustSchema.parse(req.body);
    const productId = req.params.id;

    const inboundTypes: StockMovementType[] = [
      StockMovementType.PURCHASE_IN,
      StockMovementType.ADJUSTMENT_IN,
      StockMovementType.TRANSFER_IN,
      StockMovementType.RETURN_IN,
    ];
    const isInbound = inboundTypes.includes(type);

    const delta = isInbound ? Math.abs(quantity) : -Math.abs(quantity);

    const result = await prisma.$transaction(async (tx) => {
      const stock = await tx.productStock.upsert({
        where: { productId_branchId: { productId, branchId } },
        update: { quantity: { increment: delta } },
        create: { productId, branchId, quantity: Math.max(delta, 0) },
      });

      if (stock.quantity < 0) {
        throw new ApiError(400, "Adjustment would result in negative stock");
      }

      const movement = await tx.stockMovement.create({
        data: { productId, branchId, type, quantity: Math.abs(quantity), note },
      });

      return { stock, movement };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}