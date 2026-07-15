import { Router } from "express";
import {
  listCustomers,
  createCustomer,
  updateCustomer,
  getCustomerLedger,
  redeemPoints,
  upcomingBirthdays,
  listCustomerGroups,
  createCustomerGroup,
  getLoyaltySettings,
  updateLoyaltySettings,
} from "../controllers/customerController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

// Static paths must be registered before "/:id" so they aren't swallowed by the param route.
router.get("/birthdays", requireAuth, upcomingBirthdays);
router.get("/groups", requireAuth, listCustomerGroups);
router.post("/groups", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), createCustomerGroup);
router.get("/loyalty-settings", requireAuth, getLoyaltySettings);
router.put("/loyalty-settings", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN), updateLoyaltySettings);

router.get("/", requireAuth, listCustomers);
router.post("/", requireAuth, createCustomer);
router.put("/:id", requireAuth, updateCustomer);
router.get("/:id/ledger", requireAuth, getCustomerLedger);
router.post("/:id/redeem", requireAuth, redeemPoints);

export default router;
