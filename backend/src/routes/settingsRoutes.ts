import { Router } from "express";
import { exportBackup, importBackup } from "../controllers/settingsController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.get("/backup/export", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), exportBackup);
router.post("/backup/import", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), importBackup);

export default router;
