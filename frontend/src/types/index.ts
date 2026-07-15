export type Role =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "MANAGER"
  | "CASHIER"
  | "STORE_KEEPER"
  | "ACCOUNTANT"
  | "SALESMAN";

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  role: Role;
  branchId: string | null;
}

export interface Branch {
  id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
}

export interface Category {
  id: string;
  name: string;
  parentId?: string | null;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode?: string | null;
  categoryId?: string | null;
  category?: Category | null;
  brand?: string | null;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  wholesalePrice?: number | null;
  taxPct: number;
  maxDiscountPct?: number | null;
  lowStockThreshold: number;
  totalStock?: number;
  stocks?: { branchId: string; quantity: number }[];
  imageUrl?: string | null;
}

export interface CustomerGroup {
  id: string;
  name: string;
  discountPct: number;
}

export interface LoyaltySettings {
  pointsPerAmount: number;
  redemptionRate: number;
}

export interface LoyaltyTransaction {
  id: string;
  type: "EARNED" | "REDEEMED" | "ADJUSTED";
  points: number;
  note?: string | null;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  cnic?: string | null;
  birthday?: string | null;
  groupId?: string | null;
  group?: CustomerGroup | null;
  creditLimit: number;
  loyaltyPoints: number;
}

export interface CustomerLedger {
  customer: Customer;
  totalSpent: number;
  totalOrders: number;
  sales: { id: string; invoiceNo: string; totalAmount: number; itemCount: number; createdAt: string }[];
  loyaltyTransactions: LoyaltyTransaction[];
}

export interface CartLine {
  product: Product;
  quantity: number;
  unitPrice: number;
  discountPct: number;
}

export interface SaleItem {
  id: string;
  productId: string;
  product?: Product;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  discountAmt: number;
  taxAmount: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  invoiceNo: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: string;
  status: string;
  createdAt: string;
  items: SaleItem[];
}

export type LabelFieldKey =
  | "productName"
  | "sku"
  | "barcode"
  | "qr"
  | "sellingPrice"
  | "wholesalePrice"
  | "companyLogo"
  | "batchNumber"
  | "expiryDate"
  | "manufacturingDate"
  | "customText";

export interface LabelField {
  key: LabelFieldKey;
  enabled: boolean;
  x: number;
  y: number;
  fontSize: number;
  bold: boolean;
  align: "left" | "center" | "right";
  rotation: number;
  customValue?: string;
}

export type LabelPaperType = "THERMAL_ROLL" | "STICKER_SHEET" | "A4_SHEET" | "CONTINUOUS";

export interface LabelTemplate {
  id: string;
  name: string;
  paperType: LabelPaperType;
  widthMm: number;
  heightMm: number;
  fields: LabelField[];
  isDefault: boolean;
}

export type ReceiptPaperSize = "MM_58" | "MM_80" | "A4" | "CUSTOM";

export interface ReceiptTemplate {
  id: string;
  name: string;
  paperSize: ReceiptPaperSize;
  customWidthMm?: number | null;
  logoUrl?: string | null;
  headerText?: string | null;
  footerText?: string | null;
  showTaxSummary: boolean;
  showDiscountSummary: boolean;
  showCustomerInfo: boolean;
  showCashierInfo: boolean;
  showBarcode: boolean;
  isDefault: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  ntn?: string | null;
  openingBalance: number;
}

export interface SupplierLedger {
  supplier: Supplier;
  totalPurchases: number;
  totalPaid: number;
  outstandingBalance: number;
  orders: { id: string; poNumber: string; totalAmount: number; status: string; orderDate: string }[];
  payments: { id: string; amount: number; method: string; note?: string; createdAt: string }[];
}

export type PurchaseOrderStatus = "DRAFT" | "ORDERED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED";

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  product?: Product;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
  taxPct: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplier?: Supplier;
  branchId: string;
  status: PurchaseOrderStatus;
  orderDate: string;
  expectedDate?: string | null;
  subtotal: number;
  taxAmount: number;
  freightCost: number;
  totalAmount: number;
  notes?: string | null;
  items: PurchaseOrderItem[];
}

export type TransferStatus = "PENDING" | "IN_TRANSIT" | "RECEIVED" | "CANCELLED";

export interface StockTransferItem {
  id: string;
  productId: string;
  product?: Product;
  quantity: number;
}

export interface StockTransfer {
  id: string;
  transferNo: string;
  fromBranchId: string;
  toBranchId: string;
  status: TransferStatus;
  notes?: string | null;
  createdAt: string;
  receivedAt?: string | null;
  items: StockTransferItem[];
}

export interface AppUser {
  id: string;
  name: string;
  username: string;
  email?: string | null;
  role: Role;
  branchId?: string | null;
  branch?: Branch | null;
  isActive: boolean;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  createdAt: string;
  user: { name: string; username: string };
}

export interface GiftCard {
  id: string;
  code: string;
  balance: number;
  initialValue: number;
  customerId?: string | null;
  isActive: boolean;
  expiryDate?: string | null;
  createdAt: string;
}

export interface GiftCardTransaction {
  id: string;
  type: "ISSUE" | "RELOAD" | "REDEEM";
  amount: number;
  saleId?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface DashboardSummary {
  todaySales: { total: number; count: number; profit: number };
  monthSales: { total: number; count: number };
  lowStockCount: number;
  outOfStockCount: number;
  pendingCredit: number;
  recentSales: {
    id: string;
    invoiceNo: string;
    totalAmount: number;
    cashier: string;
    customer: string;
    createdAt: string;
  }[];
}
