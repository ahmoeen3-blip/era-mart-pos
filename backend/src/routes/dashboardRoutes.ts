import { Router } from "express";
import { getSummary, getSalesTrend, getTopProducts } from "../controllers/dashboardController";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.get("/summary", requireAuth, getSummary);
router.get("/sales-trend", requireAuth, getSalesTrend);
router.get("/top-products", requireAuth, getTopProducts);

export default router;
