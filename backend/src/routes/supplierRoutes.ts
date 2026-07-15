import { Router } from "express";
import {
  listSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getSupplierLedger,
  recordSupplierPayment,
} from "../controllers/supplierController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.get("/", requireAuth, listSuppliers);
router.post("/", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), createSupplier);
router.put("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), updateSupplier);
router.delete("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), deleteSupplier);
router.get("/:id/ledger", requireAuth, getSupplierLedger);
router.post(
  "/:id/payments",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.ACCOUNTANT),
  recordSupplierPayment
);

export default router;
