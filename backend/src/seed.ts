import "dotenv/config";
import { PrismaClient, Role } from "@prisma/client";
import { hashPassword } from "./utils/password";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding ERA MART POS database...");

  const branch = await prisma.branch.upsert({
    where: { id: "main-branch" },
    update: {},
    create: { id: "main-branch", name: "Main Branch - Gulberg", address: "Gulberg III, Lahore", phone: "0300-1234567" },
  });

  await prisma.branch.upsert({
    where: { id: "branch-2" },
    update: {},
    create: { id: "branch-2", name: "DHA Branch", address: "DHA Phase 5, Lahore", phone: "0300-7654321" },
  });

  const adminPasswordHash = await hashPassword("admin123");
  const cashierPasswordHash = await hashPassword("cashier123");

  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      name: "Store Admin",
      username: "admin",
      email: "admin@eramart.pk",
      passwordHash: adminPasswordHash,
      role: Role.SUPER_ADMIN,
      branchId: branch.id,
    },
  });

  await prisma.user.upsert({
    where: { username: "cashier1" },
    update: {},
    create: {
      name: "Ali Raza",
      username: "cashier1",
      email: "ali@eramart.pk",
      passwordHash: cashierPasswordHash,
      role: Role.CASHIER,
      branchId: branch.id,
    },
  });

  const groceries = await prisma.category.upsert({
    where: { id: "cat-groceries" },
    update: {},
    create: { id: "cat-groceries", name: "Groceries" },
  });
  const beverages = await prisma.category.upsert({
    where: { id: "cat-beverages" },
    update: {},
    create: { id: "cat-beverages", name: "Beverages" },
  });
  const personalCare = await prisma.category.upsert({
    where: { id: "cat-personal-care" },
    update: {},
    create: { id: "cat-personal-care", name: "Personal Care" },
  });

  const products = [
    { name: "National Basmati Rice 5kg", sku: "SKU-1001", barcode: "8964000000011", categoryId: groceries.id, brand: "National", purchasePrice: 950, sellingPrice: 1150, taxPct: 0, qty: 40 },
    { name: "Dalda Cooking Oil 5L", sku: "SKU-1002", barcode: "8964000000028", categoryId: groceries.id, brand: "Dalda", purchasePrice: 2100, sellingPrice: 2450, taxPct: 0, qty: 25 },
    { name: "Nestle Milkpak 1L", sku: "SKU-1003", barcode: "8964000000035", categoryId: beverages.id, brand: "Nestle", purchasePrice: 180, sellingPrice: 220, taxPct: 0, qty: 60 },
    { name: "Coca-Cola 1.5L", sku: "SKU-1004", barcode: "8964000000042", categoryId: beverages.id, brand: "Coca-Cola", purchasePrice: 130, sellingPrice: 170, taxPct: 17, qty: 80 },
    { name: "Lifebuoy Soap 100g", sku: "SKU-1005", barcode: "8964000000059", categoryId: personalCare.id, brand: "Lifebuoy", purchasePrice: 55, sellingPrice: 75, taxPct: 17, qty: 100 },
    { name: "Head & Shoulders Shampoo 200ml", sku: "SKU-1006", barcode: "8964000000066", categoryId: personalCare.id, brand: "P&G", purchasePrice: 480, sellingPrice: 620, taxPct: 17, qty: 3 },
    { name: "Lays Chips 40g", sku: "SKU-1007", barcode: "8964000000073", categoryId: groceries.id, brand: "Lays", purchasePrice: 45, sellingPrice: 60, taxPct: 0, qty: 4 },
    { name: "Colgate Toothpaste 150g", sku: "SKU-1008", barcode: "8964000000080", categoryId: personalCare.id, brand: "Colgate", purchasePrice: 150, sellingPrice: 195, taxPct: 17, qty: 0 },
  ];

  for (const p of products) {
    const { qty, ...rest } = p;
    const product = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: { ...rest, unit: "pcs", lowStockThreshold: 5 },
    });

    await prisma.productStock.upsert({
      where: { productId_branchId: { productId: product.id, branchId: branch.id } },
      update: { quantity: qty },
      create: { productId: product.id, branchId: branch.id, quantity: qty },
    });
  }

  const vipGroup = await prisma.customerGroup.upsert({
    where: { id: "vip-group" },
    update: {},
    create: { id: "vip-group", name: "VIP", discountPct: 5 },
  });

  await prisma.customer.upsert({
    where: { id: "walk-in-customer" },
    update: {},
    create: { id: "walk-in-customer", name: "Walk-in Customer", creditLimit: 0 },
  });

  await prisma.customer.upsert({
    where: { id: "demo-vip-customer" },
    update: {},
    create: {
      id: "demo-vip-customer",
      name: "Ahmed Khan",
      phone: "0300-9998877",
      groupId: vipGroup.id,
      creditLimit: 5000,
    },
  });

  await prisma.supplier.upsert({
    where: { id: "demo-supplier" },
    update: {},
    create: {
      id: "demo-supplier",
      name: "Lahore Wholesale Traders",
      phone: "042-35123456",
      email: "sales@lahorewholesale.pk",
      address: "Shahalam Market, Lahore",
      ntn: "1234567-8",
      openingBalance: 0,
    },
  });

  await prisma.labelTemplate.upsert({
    where: { id: "default-label-template" },
    update: {},
    create: {
      id: "default-label-template",
      name: "Standard 40x25mm Thermal Label",
      paperType: "THERMAL_ROLL",
      widthMm: 40,
      heightMm: 25,
      isDefault: true,
      fields: [
        { key: "productName", enabled: true, x: 2, y: 2, fontSize: 8, bold: true, align: "left", rotation: 0 },
        { key: "sellingPrice", enabled: true, x: 2, y: 11, fontSize: 10, bold: true, align: "left", rotation: 0 },
        { key: "barcode", enabled: true, x: 2, y: 16, fontSize: 8, bold: false, align: "left", rotation: 0 },
      ],
    },
  });

  await prisma.receiptTemplate.upsert({
    where: { id: "default-receipt-template" },
    update: {},
    create: {
      id: "default-receipt-template",
      name: "Standard 80mm Receipt",
      paperSize: "MM_80",
      headerText: "ERA MART\nGulberg III, Lahore\nPh: 0300-1234567",
      footerText: "Thank you for shopping with us!\nGoods once sold cannot be returned without receipt.",
      showTaxSummary: true,
      showDiscountSummary: true,
      showCustomerInfo: true,
      showCashierInfo: true,
      showBarcode: true,
      isDefault: true,
    },
  });

  console.log("Seed complete.");
  console.log("Login with: admin / admin123  or  cashier1 / cashier123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
