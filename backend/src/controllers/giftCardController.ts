import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import crypto from "crypto";
import { prisma } from "../config/db";
import { ApiError } from "../middleware/errorHandler";
import { GiftCardTransactionType } from "@prisma/client";

function serialize(g: any) {
  return { ...g, balance: Number(g.balance), initialValue: Number(g.initialValue) };
}

function generateCode(): string {
  // e.g. GC-7F3K-9QXZ — short, easy to read off a printed card, hard to guess
  const part = () => crypto.randomBytes(2).toString("hex").toUpperCase();
  return `GC-${part()}-${part()}`;
}

export async function listGiftCards(req: Request, res: Response, next: NextFunction) {
  try {
    const { search } = req.query as Record<string, string>;
    const where = search ? { code: { contains: search.toUpperCase() } } : {};
    const cards = await prisma.giftCard.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 });
    res.json(cards.map(serialize));
  } catch (err) {
    next(err);
  }
}

export async function lookupGiftCard(req: Request, res: Response, next: NextFunction) {
  try {
    const card = await prisma.giftCard.findUnique({ where: { code: req.params.code.toUpperCase() } });
    if (!card) throw new ApiError(404, "No gift card found with this code");
    if (!card.isActive) throw new ApiError(400, "This gift card has been deactivated");
    if (card.expiryDate && new Date(card.expiryDate) < new Date()) throw new ApiError(400, "This gift card has expired");
    res.json(serialize(card));
  } catch (err) {
    next(err);
  }
}

const issueSchema = z.object({
  initialValue: z.number().positive(),
  customerId: z.string().optional().nullable(),
  expiryDate: z.string().datetime().optional().nullable(),
});

export async function issueGiftCard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = issueSchema.parse(req.body);
    let code = generateCode();
    // Extremely unlikely to collide, but guard anyway since code is unique in the DB
    while (await prisma.giftCard.findUnique({ where: { code } })) code = generateCode();

    const card = await prisma.giftCard.create({
      data: {
        code,
        balance: data.initialValue,
        initialValue: data.initialValue,
        customerId: data.customerId ?? null,
        expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
      },
    });

    await prisma.giftCardTransaction.create({
      data: { giftCardId: card.id, type: GiftCardTransactionType.ISSUE, amount: data.initialValue },
    });

    res.status(201).json(serialize(card));
  } catch (err) {
    next(err);
  }
}

const reloadSchema = z.object({ amount: z.number().positive() });

export async function reloadGiftCard(req: Request, res: Response, next: NextFunction) {
  try {
    const { amount } = reloadSchema.parse(req.body);
    const card = await prisma.giftCard.findUnique({ where: { id: req.params.id } });
    if (!card) throw new ApiError(404, "Gift card not found");

    const updated = await prisma.$transaction(async (tx) => {
      const card2 = await tx.giftCard.update({ where: { id: req.params.id }, data: { balance: { increment: amount } } });
      await tx.giftCardTransaction.create({
        data: { giftCardId: card2.id, type: GiftCardTransactionType.RELOAD, amount },
      });
      return card2;
    });

    res.json(serialize(updated));
  } catch (err) {
    next(err);
  }
}

export async function getGiftCardHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const card = await prisma.giftCard.findUnique({ where: { id: req.params.id } });
    if (!card) throw new ApiError(404, "Gift card not found");
    const transactions = await prisma.giftCardTransaction.findMany({
      where: { giftCardId: card.id },
      orderBy: { createdAt: "desc" },
    });
    res.json({ card: serialize(card), transactions: transactions.map((t) => ({ ...t, amount: Number(t.amount) })) });
  } catch (err) {
    next(err);
  }
}
