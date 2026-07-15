import { Router } from "express";
import { salesReport, stockReport, taxReport } from "../controllers/reportController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

const reportRoles = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.ACCOUNTANT];

router.get("/sales", requireAuth, requireRole(...reportRoles), salesReport);
router.get("/stock", requireAuth, requireRole(...reportRoles, Role.STORE_KEEPER), stockReport);
router.get("/tax", requireAuth, requireRole(...reportRoles), taxReport);

export default router;
