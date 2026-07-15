import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { hashPassword } from "../utils/password";
import { ApiError } from "../middleware/errorHandler";
import { Role } from "@prisma/client";

function serialize(u: any) {
  const { passwordHash, ...rest } = u;
  return rest;
}

export async function listUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchId } = req.query as Record<string, string>;
    const where: any = {};
    if (branchId) where.branchId = branchId;

    const users = await prisma.user.findMany({ where, include: { branch: true }, orderBy: { name: "asc" } });
    res.json(users.map(serialize));
  } catch (err) {
    next(err);
  }
}

const createUserSchema = z.object({
  name: z.string().min(1),
  username: z.string().min(3),
  email: z.string().email().optional().nullable(),
  password: z.string().min(6),
  role: z.nativeEnum(Role),
  branchId: z.string().optional().nullable(),
});

export async function createUser(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createUserSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { username: data.username } });
    if (existing) throw new ApiError(409, `Username "${data.username}" is already taken`);

    const passwordHash = await hashPassword(data.password);
    const user = await prisma.user.create({
      data: {
        name: data.name,
        username: data.username,
        email: data.email,
        role: data.role,
        branchId: data.branchId,
        passwordHash,
      },
      include: { branch: true },
    });
    res.status(201).json(serialize(user));
  } catch (err) {
    next(err);
  }
}

const updateUserSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional().nullable(),
  role: z.nativeEnum(Role).optional(),
  branchId: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

export async function updateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const data = updateUserSchema.parse(req.body);
    const { password, ...rest } = data;

    const updateData: any = { ...rest };
    if (password) updateData.passwordHash = await hashPassword(password);

    const user = await prisma.user.update({ where: { id: req.params.id }, data: updateData, include: { branch: true } });
    res.json(serialize(user));
  } catch (err) {
    next(err);
  }
}

export async function deactivateUser(req: Request, res: Response, next: NextFunction) {
  try {
    if (req.user?.userId === req.params.id) {
      throw new ApiError(400, "You cannot deactivate your own account");
    }
    await prisma.user.update({ where: { id: req.params.id }, data: { isActive: false } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

// Login history / audit trail — reuses the AuditLog table so every meaningful action
// (login, sale void, product deletion, etc.) shares one queryable trail.
export async function getAuditLog(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, action, page = "1", pageSize = "50" } = req.query as Record<string, string>;
    const where: any = {};
    if (userId) where.userId = userId;
    if (action) where.action = action;

    const take = Math.min(Number(pageSize) || 50, 200);
    const skip = (Number(page) - 1) * take;

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { name: true, username: true } } },
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({ items, total, page: Number(page), pageSize: take });
  } catch (err) {
    next(err);
  }
}
