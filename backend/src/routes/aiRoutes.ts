import { Router } from "express";
import { getSalesForecast, getDemandForecast, getPurchaseSuggestions, getCustomerAnalytics } from "../controllers/aiController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();
const roles = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER];

router.get("/sales-forecast", requireAuth, requireRole(...roles), getSalesForecast);
router.get("/demand-forecast", requireAuth, requireRole(...roles), getDemandForecast);
router.get("/purchase-suggestions", requireAuth, requireRole(...roles), getPurchaseSuggestions);
router.get("/customer-analytics", requireAuth, requireRole(...roles), getCustomerAnalytics);

export default router;
