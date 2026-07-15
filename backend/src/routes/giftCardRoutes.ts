import { Router } from "express";
import { listGiftCards, lookupGiftCard, issueGiftCard, reloadGiftCard, getGiftCardHistory } from "../controllers/giftCardController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.get("/", requireAuth, listGiftCards);
router.get("/code/:code", requireAuth, lookupGiftCard);
router.post("/", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.CASHIER), issueGiftCard);
router.post("/:id/reload", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.CASHIER), reloadGiftCard);
router.get("/:id/history", requireAuth, getGiftCardHistory);

export default router;
