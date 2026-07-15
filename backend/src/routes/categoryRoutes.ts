import { Router } from "express";
import { listCategories, createCategory, updateCategory, deleteCategory } from "../controllers/categoryController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.get("/", requireAuth, listCategories);
router.post("/", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), createCategory);
router.put("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), updateCategory);
router.delete("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), deleteCategory);

export default router;
