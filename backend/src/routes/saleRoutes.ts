import { Router } from "express";
import { createSale, listSales, getSaleById, voidSale } from "../controllers/saleController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.post("/", requireAuth, createSale);
router.get("/", requireAuth, listSales);
router.get("/:id", requireAuth, getSaleById);
router.post("/:id/void", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), voidSale);

export default router;
