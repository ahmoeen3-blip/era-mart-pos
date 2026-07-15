import { Router } from "express";
import {
  listReceiptTemplates,
  getDefaultReceiptTemplate,
  createReceiptTemplate,
  updateReceiptTemplate,
  deleteReceiptTemplate,
} from "../controllers/receiptTemplateController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.get("/", requireAuth, listReceiptTemplates);
router.get("/default", requireAuth, getDefaultReceiptTemplate);
router.post("/", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), createReceiptTemplate);
router.put("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), updateReceiptTemplate);
router.delete("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), deleteReceiptTemplate);

export default router;
