import { Router } from "express";
import { listBranches, createBranch } from "../controllers/branchController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.get("/", requireAuth, listBranches);
router.post("/", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), createBranch);

export default router;
