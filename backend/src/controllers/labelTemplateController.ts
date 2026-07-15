import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { LabelPaperType } from "@prisma/client";

const labelFieldSchema = z.object({
  key: z.enum([
    "productName",
    "sku",
    "barcode",
    "qr",
    "sellingPrice",
    "wholesalePrice",
    "companyLogo",
    "batchNumber",
    "expiryDate",
    "manufacturingDate",
    "customText",
  ]),
  enabled: z.boolean(),
  x: z.number(),
  y: z.number(),
  fontSize: z.number().min(4).max(72).default(10),
  bold: z.boolean().default(false),
  align: z.enum(["left", "center", "right"]).default("left"),
  rotation: z.number().default(0),
  customValue: z.string().optional(), // used only when key === "customText"
});

const labelTemplateSchema = z.object({
  name: z.string().min(1),
  paperType: z.nativeEnum(LabelPaperType).default(LabelPaperType.THERMAL_ROLL),
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  fields: z.array(labelFieldSchema),
  isDefault: z.boolean().default(false),
});

function serialize(t: any) {
  return { ...t, widthMm: Number(t.widthMm), heightMm: Number(t.heightMm) };
}

export async function listLabelTemplates(_req: Request, res: Response, next: NextFunction) {
  try {
    const templates = await prisma.labelTemplate.findMany({ orderBy: { updatedAt: "desc" } });
    res.json(templates.map(serialize));
  } catch (err) {
    next(err);
  }
}

export async function createLabelTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = labelTemplateSchema.parse(req.body);

    if (data.isDefault) {
      await prisma.labelTemplate.updateMany({ data: { isDefault: false }, where: { isDefault: true } });
    }

    const template = await prisma.labelTemplate.create({
      data: { ...data, fields: data.fields as any },
    });
    res.status(201).json(serialize(template));
  } catch (err) {
    next(err);
  }
}

export async function updateLabelTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = labelTemplateSchema.partial().parse(req.body);

    if (data.isDefault) {
      await prisma.labelTemplate.updateMany({ data: { isDefault: false }, where: { isDefault: true } });
    }

    const template = await prisma.labelTemplate.update({
      where: { id: req.params.id },
      data: { ...data, fields: data.fields ? (data.fields as any) : undefined },
    });
    res.json(serialize(template));
  } catch (err) {
    next(err);
  }
}

export async function deleteLabelTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    await prisma.labelTemplate.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
