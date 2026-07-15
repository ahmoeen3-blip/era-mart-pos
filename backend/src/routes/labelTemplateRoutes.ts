import { Router } from "express";
import {
  listLabelTemplates,
  createLabelTemplate,
  updateLabelTemplate,
  deleteLabelTemplate,
} from "../controllers/labelTemplateController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.get("/", requireAuth, listLabelTemplates);
router.post("/", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), createLabelTemplate);
router.put("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), updateLabelTemplate);
router.delete("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), deleteLabelTemplate);

export default router;
