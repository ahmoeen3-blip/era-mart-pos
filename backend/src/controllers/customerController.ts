import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/db";
import { ApiError } from "../middleware/errorHandler";
import { LoyaltyTransactionType } from "@prisma/client";

function serialize(c: any) {
  return { ...c, creditLimit: Number(c.creditLimit) };
}

export async function listCustomers(req: Request, res: Response, next: NextFunction) {
  try {
    const { search, groupId } = req.query as Record<string, string>;
    const where: any = {};
    if (search) {
      where.OR = [{ name: { contains: search, mode: "insensitive" as const } }, { phone: { contains: search } }];
    }
    if (groupId) where.groupId = groupId;

    const customers = await prisma.customer.findMany({
      where,
      include: { group: true },
      orderBy: { name: "asc" },
      take: 100,
    });
    res.json(customers.map(serialize));
  } catch (err) {
    next(err);
  }
}

// Customers with a birthday in the current month — for the "birthday reminder" feature.
// Actually sending SMS/WhatsApp/email needs a paid provider (Twilio, WhatsApp Business API,
// an SMTP account) — wiring that up is a config/credentials task, not a code one, so this
// endpoint gives you the list to message manually or plug into a provider later.
export async function upcomingBirthdays(_req: Request, res: Response, next: NextFunction) {
  try {
    const customers = await prisma.customer.findMany({ where: { birthday: { not: null } } });
    const thisMonth = new Date().getMonth();
    const matches = customers.filter((c) => c.birthday && new Date(c.birthday).getMonth() === thisMonth);
    res.json(matches.map(serialize));
  } catch (err) {
    next(err);
  }
}

const customerSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  cnic: z.string().optional().nullable(),
  birthday: z.string().datetime().optional().nullable(),
  groupId: z.string().optional().nullable(),
  creditLimit: z.number().nonnegative().default(0),
});

export async function createCustomer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = customerSchema.parse(req.body);
    const customer = await prisma.customer.create({
      data: { ...data, birthday: data.birthday ? new Date(data.birthday) : null },
      include: { group: true },
    });
    res.status(201).json(serialize(customer));
  } catch (err) {
    next(err);
  }
}

export async function updateCustomer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = customerSchema.partial().parse(req.body);
    const customer = await prisma.customer.update({
      where: { id: req.params.id },
      data: { ...data, birthday: data.birthday ? new Date(data.birthday) : undefined },
      include: { group: true },
    });
    res.json(serialize(customer));
  } catch (err) {
    next(err);
  }
}

// Purchase history + loyalty point ledger for one customer's profile view.
export async function getCustomerLedger(req: Request, res: Response, next: NextFunction) {
  try {
    const customer = await prisma.customer.findUnique({ where: { id: req.params.id }, include: { group: true } });
    if (!customer) throw new ApiError(404, "Customer not found");

    const [sales, loyaltyTransactions] = await Promise.all([
      prisma.sale.findMany({
        where: { customerId: customer.id },
        orderBy: { createdAt: "desc" },
        include: { items: true },
        take: 50,
      }),
      prisma.loyaltyTransaction.findMany({
        where: { customerId: customer.id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    const totalSpent = sales.reduce((sum, s) => sum + Number(s.totalAmount), 0);

    res.json({
      customer: serialize(customer),
      totalSpent,
      totalOrders: sales.length,
      sales: sales.map((s) => ({
        id: s.id,
        invoiceNo: s.invoiceNo,
        totalAmount: Number(s.totalAmount),
        itemCount: s.items.length,
        createdAt: s.createdAt,
      })),
      loyaltyTransactions,
    });
  } catch (err) {
    next(err);
  }
}

const redeemSchema = z.object({
  points: z.number().int().positive(),
  note: z.string().optional(),
});

export async function redeemPoints(req: Request, res: Response, next: NextFunction) {
  try {
    const { points, note } = redeemSchema.parse(req.body);
    const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!customer) throw new ApiError(404, "Customer not found");
    if (customer.loyaltyPoints < points) {
      throw new ApiError(400, `Customer only has ${customer.loyaltyPoints} points available`);
    }

    const settings = await prisma.loyaltySettings.findUnique({ where: { id: "singleton" } });
    const redemptionRate = settings ? Number(settings.redemptionRate) : 1;
    const cashValue = points * redemptionRate;

    await prisma.$transaction([
      prisma.customer.update({ where: { id: customer.id }, data: { loyaltyPoints: { decrement: points } } }),
      prisma.loyaltyTransaction.create({
        data: {
          customerId: customer.id,
          type: LoyaltyTransactionType.REDEEMED,
          points: -points,
          note: note || `Redeemed for Rs. ${cashValue.toFixed(2)} discount value`,
        },
      }),
    ]);

    res.json({ message: "Points redeemed", cashValue });
  } catch (err) {
    next(err);
  }
}

// --- Customer groups ---

export async function listCustomerGroups(_req: Request, res: Response, next: NextFunction) {
  try {
    const groups = await prisma.customerGroup.findMany({ orderBy: { name: "asc" } });
    res.json(groups.map((g) => ({ ...g, discountPct: Number(g.discountPct) })));
  } catch (err) {
    next(err);
  }
}

const groupSchema = z.object({ name: z.string().min(1), discountPct: z.number().min(0).max(100).default(0) });

export async function createCustomerGroup(req: Request, res: Response, next: NextFunction) {
  try {
    const data = groupSchema.parse(req.body);
    const group = await prisma.customerGroup.create({ data });
    res.status(201).json({ ...group, discountPct: Number(group.discountPct) });
  } catch (err) {
    next(err);
  }
}

// --- Loyalty program settings (singleton) ---

export async function getLoyaltySettings(_req: Request, res: Response, next: NextFunction) {
  try {
    let settings = await prisma.loyaltySettings.findUnique({ where: { id: "singleton" } });
    if (!settings) {
      settings = await prisma.loyaltySettings.create({ data: { id: "singleton" } });
    }
    res.json({
      ...settings,
      pointsPerAmount: Number(settings.pointsPerAmount),
      redemptionRate: Number(settings.redemptionRate),
    });
  } catch (err) {
    next(err);
  }
}

const loyaltySettingsSchema = z.object({
  pointsPerAmount: z.number().positive(),
  redemptionRate: z.number().positive(),
});

export async function updateLoyaltySettings(req: Request, res: Response, next: NextFunction) {
  try {
    const data = loyaltySettingsSchema.parse(req.body);
    const settings = await prisma.loyaltySettings.upsert({
      where: { id: "singleton" },
      update: data,
      create: { id: "singleton", ...data },
    });
    res.json({
      ...settings,
      pointsPerAmount: Number(settings.pointsPerAmount),
      redemptionRate: Number(settings.redemptionRate),
    });
  } catch (err) {
    next(err);
  }
}
