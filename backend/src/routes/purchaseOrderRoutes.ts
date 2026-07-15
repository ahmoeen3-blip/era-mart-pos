import { Router } from "express";
import {
  createPurchaseOrder,
  listPurchaseOrders,
  getPurchaseOrderById,
  receivePurchaseOrder,
  cancelPurchaseOrder,
} from "../controllers/purchaseOrderController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.get("/", requireAuth, listPurchaseOrders);
router.get("/:id", requireAuth, getPurchaseOrderById);
router.post("/", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STORE_KEEPER), createPurchaseOrder);
router.post(
  "/:id/receive",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STORE_KEEPER),
  receivePurchaseOrder
);
router.post("/:id/cancel", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), cancelPurchaseOrder);

export default router;
