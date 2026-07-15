import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { ReceiptPaperSize } from "@prisma/client";

const receiptTemplateSchema = z.object({
  name: z.string().min(1),
  paperSize: z.nativeEnum(ReceiptPaperSize).default(ReceiptPaperSize.MM_80),
  customWidthMm: z.number().positive().optional().nullable(),
  logoUrl: z.string().optional().nullable(),
  headerText: z.string().optional().nullable(),
  footerText: z.string().optional().nullable(),
  showTaxSummary: z.boolean().default(true),
  showDiscountSummary: z.boolean().default(true),
  showCustomerInfo: z.boolean().default(true),
  showCashierInfo: z.boolean().default(true),
  showBarcode: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

function serialize(t: any) {
  return { ...t, customWidthMm: t.customWidthMm != null ? Number(t.customWidthMm) : null };
}

export async function listReceiptTemplates(_req: Request, res: Response, next: NextFunction) {
  try {
    const templates = await prisma.receiptTemplate.findMany({ orderBy: { updatedAt: "desc" } });
    res.json(templates.map(serialize));
  } catch (err) {
    next(err);
  }
}

export async function getDefaultReceiptTemplate(_req: Request, res: Response, next: NextFunction) {
  try {
    let template = await prisma.receiptTemplate.findFirst({ where: { isDefault: true } });
    if (!template) {
      template = await prisma.receiptTemplate.findFirst({ orderBy: { createdAt: "asc" } });
    }
    if (!template) return res.status(404).json({ message: "No receipt template configured yet" });
    res.json(serialize(template));
  } catch (err) {
    next(err);
  }
}

export async function createReceiptTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = receiptTemplateSchema.parse(req.body);
    if (data.isDefault) {
      await prisma.receiptTemplate.updateMany({ data: { isDefault: false }, where: { isDefault: true } });
    }
    const template = await prisma.receiptTemplate.create({ data });
    res.status(201).json(serialize(template));
  } catch (err) {
    next(err);
  }
}

export async function updateReceiptTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = receiptTemplateSchema.partial().parse(req.body);
    if (data.isDefault) {
      await prisma.receiptTemplate.updateMany({ data: { isDefault: false }, where: { isDefault: true } });
    }
    const template = await prisma.receiptTemplate.update({ where: { id: req.params.id }, data });
    res.json(serialize(template));
  } catch (err) {
    next(err);
  }
}

export async function deleteReceiptTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    await prisma.receiptTemplate.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
