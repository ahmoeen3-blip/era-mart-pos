import { Router } from "express";
import {
  listProducts,
  getProductByBarcode,
  createProduct,
  updateProduct,
  deleteProduct,
  adjustStock,
} from "../controllers/productController";
import { requireAuth, requireRole } from "../middleware/auth";
import { Role } from "@prisma/client";

const router = Router();

router.get("/", requireAuth, listProducts);
router.get("/barcode/:barcode", requireAuth, getProductByBarcode);
router.post("/", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STORE_KEEPER), createProduct);
router.put("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STORE_KEEPER), updateProduct);
router.delete("/:id", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER), deleteProduct);
router.post("/:id/stock-adjust", requireAuth, requireRole(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STORE_KEEPER), adjustStock);

export default router;
