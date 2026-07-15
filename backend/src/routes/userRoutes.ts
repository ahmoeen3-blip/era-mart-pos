import { Router } from "express";
import { listUsers, createUser, updateUser, deactivateUser, getAuditLog } from "../controllers/userController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

const adminRoles = [Role.SUPER_ADMIN, Role.ADMIN];

router.get("/", requireAuth, requireRole(...adminRoles, Role.MANAGER), listUsers);
router.post("/", requireAuth, requireRole(...adminRoles), createUser);
router.put("/:id", requireAuth, requireRole(...adminRoles), updateUser);
router.delete("/:id", requireAuth, requireRole(...adminRoles), deactivateUser);
router.get("/audit-log", requireAuth, requireRole(...adminRoles), getAuditLog);

export default router;
