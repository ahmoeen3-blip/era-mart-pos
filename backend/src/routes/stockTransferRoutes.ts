import { Router } from "express";
import {
  createStockTransfer,
  listStockTransfers,
  dispatchStockTransfer,
  receiveStockTransfer,
  cancelStockTransfer,
} from "../controllers/stockTransferController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

const transferRoles = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STORE_KEEPER];

router.get("/", requireAuth, listStockTransfers);
router.post("/", requireAuth, requireRole(...transferRoles), createStockTransfer);
router.post("/:id/dispatch", requireAuth, requireRole(...transferRoles), dispatchStockTransfer);
router.post("/:id/receive", requireAuth, requireRole(...transferRoles), receiveStockTransfer);
router.post("/:id/cancel", requireAuth, requireRole(...transferRoles), cancelStockTransfer);

export default router;
