import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";

export async function listBranches(_req: Request, res: Response, next: NextFunction) {
  try {
    const branches = await prisma.branch.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
    res.json(branches);
  } catch (err) {
    next(err);
  }
}

const branchSchema = z.object({
  name: z.string().min(1),
  address: z.string().optional(),
  phone: z.string().optional(),
});

export async function createBranch(req: Request, res: Response, next: NextFunction) {
  try {
    const data = branchSchema.parse(req.body);
    const branch = await prisma.branch.create({ data });
    res.status(201).json(branch);
  } catch (err) {
    next(err);
  }
}
