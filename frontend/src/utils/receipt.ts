import { ReceiptTemplate } from "@/types";
import { barcodeDataUrl } from "./print";

export interface ReceiptSaleData {
  invoiceNo: string;
  createdAt: string;
  cashier: string;
  customer: string;
  items: { name: string; qty: number; lineTotal: string }[];
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
  paid: string;
  change: string;
  paymentMethod: string;
}

export const SAMPLE_SALE: ReceiptSaleData = {
  invoiceNo: "INV-20260714-0001",
  createdAt: new Date().toISOString(),
  cashier: "Ali Raza",
  customer: "Walk-in Customer",
  items: [
    { name: "National Basmati Rice 5kg", qty: 1, lineTotal: "Rs. 1,150" },
    { name: "Coca-Cola 1.5L", qty: 2, lineTotal: "Rs. 340" },
    { name: "Lifebuoy Soap 100g", qty: 3, lineTotal: "Rs. 225" },
  ],
  subtotal: "Rs. 1,715",
  discount: "Rs. 50",
  tax: "Rs. 62",
  total: "Rs. 1,727",
  paid: "Rs. 2,000",
  change: "Rs. 273",
  paymentMethod: "Cash",
};

/** Builds the printable HTML for a receipt — used for both the designer's test print and real checkout printing. */
export async function renderReceiptHtml(template: Omit<ReceiptTemplate, "id"> | ReceiptTemplate, sale: ReceiptSaleData): Promise<string> {
  const parts: string[] = [];
  const rule = `<div style="border-top:1px dashed #14261F; opacity:0.4; margin:4px 0;"></div>`;

  if (template.logoUrl) {
    parts.push(`<div style="text-align:center; margin-bottom:4px;"><img src="${template.logoUrl}" style="max-width:60%; max-height:60px;" /></div>`);
  }
  if (template.headerText) {
    parts.push(
      `<div style="text-align:center; font-weight:700; white-space:pre-line; margin-bottom:4px;">${escapeHtml(template.headerText)}</div>`
    );
  }
  parts.push(rule);
  parts.push(`<div>Invoice: ${escapeHtml(sale.invoiceNo)}</div>`);
  parts.push(`<div>Date: ${new Date(sale.createdAt).toLocaleString("en-PK")}</div>`);
  if (template.showCashierInfo) parts.push(`<div>Cashier: ${escapeHtml(sale.cashier)}</div>`);
  if (template.showCustomerInfo) parts.push(`<div>Customer: ${escapeHtml(sale.customer)}</div>`);
  parts.push(rule);

  for (const item of sale.items) {
    parts.push(
      `<div style="display:flex; justify-content:space-between;"><span>${item.qty} × ${escapeHtml(item.name)}</span><span>${item.lineTotal}</span></div>`
    );
  }
  parts.push(rule);
  parts.push(`<div style="display:flex; justify-content:space-between;"><span>Subtotal</span><span>${sale.subtotal}</span></div>`);
  if (template.showDiscountSummary) {
    parts.push(`<div style="display:flex; justify-content:space-between;"><span>Discount</span><span>-${sale.discount}</span></div>`);
  }
  if (template.showTaxSummary) {
    parts.push(`<div style="display:flex; justify-content:space-between;"><span>Tax</span><span>${sale.tax}</span></div>`);
  }
  parts.push(
    `<div style="display:flex; justify-content:space-between; font-weight:700; font-size:13px; padding-top:2px;"><span>TOTAL</span><span>${sale.total}</span></div>`
  );
  parts.push(`<div style="display:flex; justify-content:space-between;"><span>Paid (${escapeHtml(sale.paymentMethod)})</span><span>${sale.paid}</span></div>`);
  parts.push(`<div style="display:flex; justify-content:space-between;"><span>Change</span><span>${sale.change}</span></div>`);
  parts.push(rule);

  if (template.showBarcode) {
    const src = barcodeDataUrl(sale.invoiceNo, { height: 32, fontSize: 9 });
    parts.push(`<div style="text-align:center; padding:4px 0;"><img src="${src}" /></div>`);
  }
  if (template.footerText) {
    parts.push(`<div style="text-align:center; white-space:pre-line; margin-top:6px;">${escapeHtml(template.footerText)}</div>`);
  }

  return `<div style="font-family:'Courier New',monospace; font-size:11px; line-height:1.5;">${parts.join("")}</div>`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
