import { useEffect, useState, useCallback, useRef } from "react";
import { Search, ScanBarcode, CheckCircle2, Printer, WifiOff, RefreshCw } from "lucide-react";
import { api } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { Product, CartLine, Customer, ReceiptTemplate } from "@/types";
import ProductGrid from "@/components/ProductGrid";
import Cart from "@/components/Cart";
import { renderReceiptHtml, ReceiptSaleData } from "@/utils/receipt";
import { printHtml } from "@/utils/print";
import { isDesktopApp, queueSaleOffline, getPendingSalesCount, syncPendingSales } from "@/utils/offlineQueue";
import { cacheProducts, getCachedProducts } from "@/utils/productCache";

function formatPKR(value: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(
    value
  );
}

const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "CARD", label: "Card" },
  { value: "EASYPAISA", label: "EasyPaisa" },
  { value: "JAZZCASH", label: "JazzCash" },
  { value: "GIFT_CARD", label: "Gift Card" },
  { value: "CREDIT", label: "Credit" },
];

export default function Billing() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [barcodeBuffer, setBarcodeBuffer] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paidAmount, setPaidAmount] = useState<string>("");
  const [giftCardCode, setGiftCardCode] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedSale, setCompletedSale] = useState<any | null>(null);
  const [printing, setPrinting] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [usingCache, setUsingCache] = useState<string | null>(null); // cachedAt timestamp when showing stale data
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [wasQueuedOffline, setWasQueuedOffline] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadProducts = useCallback(async (q: string) => {
    try {
      const { data } = await api.get("/products", { params: { search: q || undefined, pageSize: 60 } });
      setProducts(data.items);
      setIsOffline(false);
      setUsingCache(null);
      if (!q) cacheProducts(data.items); // cache the full unfiltered catalog for offline fallback
    } catch (err: any) {
      if (err.response) throw err; // a real server error (4xx/5xx) — not a connectivity issue
      // No response at all means the API is unreachable — fall back to the last-known catalog
      const cached = getCachedProducts();
      if (cached) {
        const ql = q.toLowerCase();
        const filtered = ql
          ? cached.products.filter((p) => p.name.toLowerCase().includes(ql) || p.sku.toLowerCase().includes(ql))
          : cached.products;
        setProducts(filtered);
        setIsOffline(true);
        setUsingCache(cached.cachedAt);
      } else {
        setIsOffline(true);
      }
    }
  }, []);

  useEffect(() => {
    getPendingSalesCount().then(setPendingSyncCount);
    const syncIfPossible = async () => {
      const result = await syncPendingSales();
      if (result.synced > 0) {
        setPendingSyncCount(await getPendingSalesCount());
      }
    };
    syncIfPossible();
    window.addEventListener("online", syncIfPossible);
    return () => window.removeEventListener("online", syncIfPossible);
  }, []);

  async function handleManualSync() {
    await syncPendingSales();
    setPendingSyncCount(await getPendingSalesCount());
  }

  useEffect(() => {
    const t = setTimeout(() => loadProducts(search), 200);
    return () => clearTimeout(t);
  }, [search, loadProducts]);

  useEffect(() => {
    api.get("/customers").then((r) => setCustomers(r.data));
    searchInputRef.current?.focus();
  }, []);

  function addToCart(product: Product) {
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [...prev, { product, quantity: 1, unitPrice: product.sellingPrice, discountPct: 0 }];
    });
  }

  function increment(productId: string) {
    setCart((prev) => prev.map((l) => (l.product.id === productId ? { ...l, quantity: l.quantity + 1 } : l)));
  }

  function decrement(productId: string) {
    setCart((prev) =>
      prev
        .map((l) => (l.product.id === productId ? { ...l, quantity: l.quantity - 1 } : l))
        .filter((l) => l.quantity > 0)
    );
  }

  function remove(productId: string) {
    setCart((prev) => prev.filter((l) => l.product.id !== productId));
  }

  async function handleBarcodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!barcodeBuffer.trim()) return;
    try {
      const { data } = await api.get(`/products/barcode/${encodeURIComponent(barcodeBuffer.trim())}`);
      addToCart(data);
      setError(null);
    } catch {
      setError(`No product found for barcode "${barcodeBuffer}"`);
    } finally {
      setBarcodeBuffer("");
    }
  }

  const subtotal = cart.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const taxTotal = cart.reduce((sum, l) => {
    const lineBase = l.unitPrice * l.quantity;
    const afterDiscount = lineBase - (lineBase * l.discountPct) / 100;
    return sum + (afterDiscount * l.product.taxPct) / 100;
  }, 0);
  const total = subtotal - discountAmount + taxTotal;
  const paid = Number(paidAmount) || 0;
  const change = Math.max(0, paid - total);

  async function handleCheckout() {
    if (!user?.branchId || cart.length === 0) return;
    setSubmitting(true);
    setError(null);
    setWasQueuedOffline(false);

    const payload = {
      branchId: user.branchId,
      customerId: customerId || null,
      items: cart.map((l) => ({
        productId: l.product.id,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountPct: l.discountPct,
      })),
      discountAmount,
      paidAmount: paymentMethod === "CREDIT" ? 0 : paid || total,
      paymentMethod,
      giftCardCode: paymentMethod === "GIFT_CARD" ? giftCardCode.trim() : undefined,
      status: "COMPLETED",
    };

    try {
      const { data } = await api.post("/sales", payload);
      setCompletedSale(data);
      setCart([]);
      setDiscountAmount(0);
      setPaidAmount("");
      setCustomerId("");
      setGiftCardCode("");
      loadProducts(search);
    } catch (err: any) {
      if (!err.response && isDesktopApp() && paymentMethod !== "GIFT_CARD" && paymentMethod !== "CREDIT") {
        // No response = can't reach the server. Queue the sale locally rather than losing
        // it — gift card and credit sales are excluded because they need the server to
        // validate a balance/limit that isn't available offline.
        try {
          await queueSaleOffline(payload);
          setPendingSyncCount(await getPendingSalesCount());
          setWasQueuedOffline(true);
          setCompletedSale({
            invoiceNo: "Pending sync",
            createdAt: new Date().toISOString(),
            items: cart.map((l) => ({ quantity: l.quantity, lineTotal: l.unitPrice * l.quantity, product: { name: l.product.name } })),
            subtotal, discountAmount, taxAmount: taxTotal, totalAmount: total, paidAmount: paid, changeAmount: change, paymentMethod,
          });
          setCart([]);
          setDiscountAmount(0);
          setPaidAmount("");
          setCustomerId("");
        } catch (queueErr: any) {
          setError(queueErr.message || "Could not save this sale, even offline.");
        }
      } else {
        setError(err.response?.data?.message || "Checkout failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePrintReceipt() {
    if (!completedSale) return;
    setPrinting(true);
    try {
      let template: ReceiptTemplate;
      try {
        const { data } = await api.get("/receipt-templates/default");
        template = data;
      } catch {
        // No template configured yet — fall back to sensible built-in defaults
        template = {
          id: "fallback",
          name: "Default",
          paperSize: "MM_80",
          headerText: "ERA MART POS",
          footerText: "Thank you for shopping with us!",
          showTaxSummary: true,
          showDiscountSummary: true,
          showCustomerInfo: true,
          showCashierInfo: true,
          showBarcode: true,
          isDefault: true,
        };
      }

      const saleData: ReceiptSaleData = {
        invoiceNo: completedSale.invoiceNo,
        createdAt: completedSale.createdAt,
        cashier: completedSale.cashier?.name || user?.name || "—",
        customer: completedSale.customer?.name || "Walk-in Customer",
        items: completedSale.items.map((i: any) => ({
          name: i.product?.name || "Item",
          qty: i.quantity,
          lineTotal: formatPKR(i.lineTotal),
        })),
        subtotal: formatPKR(completedSale.subtotal),
        discount: formatPKR(completedSale.discountAmount),
        tax: formatPKR(completedSale.taxAmount),
        total: formatPKR(completedSale.totalAmount),
        paid: formatPKR(completedSale.paidAmount),
        change: formatPKR(completedSale.changeAmount),
        paymentMethod: completedSale.paymentMethod,
      };

      const widthMm = template.paperSize === "CUSTOM" ? template.customWidthMm || 80 : { MM_58: 58, MM_80: 80, A4: 210 }[template.paperSize as "MM_58" | "MM_80" | "A4"] || 80;
      const html = await renderReceiptHtml(template, saleData);
      printHtml({ title: `Receipt ${saleData.invoiceNo}`, bodyHtml: html, pageWidthMm: widthMm });
    } finally {
      setPrinting(false);
    }
  }

  return (
    <div className="h-full flex">
      {/* Product browsing column */}
      <div className="flex-1 p-6 overflow-y-auto border-r border-black/5">
        {isOffline && (
          <div className="mb-4 flex items-center justify-between gap-3 text-xs bg-accent-light text-accent rounded-lg px-3 py-2">
            <span className="flex items-center gap-1.5">
              <WifiOff size={13} />
              {usingCache
                ? `Can't reach the server — showing catalog as of ${new Date(usingCache).toLocaleString("en-PK")}. Stock counts may be stale.`
                : "Can't reach the server, and no cached catalog is available yet."}
            </span>
            {pendingSyncCount > 0 && (
              <button onClick={handleManualSync} className="flex items-center gap-1 font-medium underline shrink-0">
                <RefreshCw size={12} /> {pendingSyncCount} sale{pendingSyncCount > 1 ? "s" : ""} waiting to sync
              </button>
            )}
          </div>
        )}
        {!isOffline && pendingSyncCount > 0 && (
          <div className="mb-4 flex items-center justify-between gap-3 text-xs bg-primary-light text-primary rounded-lg px-3 py-2">
            <span>{pendingSyncCount} offline sale{pendingSyncCount > 1 ? "s" : ""} recorded while disconnected.</span>
            <button onClick={handleManualSync} className="flex items-center gap-1 font-medium underline shrink-0">
              <RefreshCw size={12} /> Sync now
            </button>
          </div>
        )}
        <div className="flex items-center gap-3 mb-5">
          <div className="relative flex-1 max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate" />
            <input
              ref={searchInputRef}
              className="input pl-9"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <form onSubmit={handleBarcodeSubmit} className="relative flex-1 max-w-xs">
            <ScanBarcode size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate" />
            <input
              className="input pl-9"
              placeholder="Scan barcode + Enter"
              value={barcodeBuffer}
              onChange={(e) => setBarcodeBuffer(e.target.value)}
            />
          </form>
        </div>
        <ProductGrid products={products} onSelect={addToCart} />
      </div>

      {/* Cart / checkout column */}
      <div className="w-[380px] shrink-0 flex flex-col h-full bg-white">
        <div className="px-5 pt-5 pb-3 border-b border-black/5">
          <h2 className="font-display font-semibold">Current Bill</h2>
          <select
            className="input mt-2 text-sm"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          >
            <option value="">Walk-in Customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `(${c.phone})` : ""}
              </option>
            ))}
          </select>
        </div>

        <Cart lines={cart} onIncrement={increment} onDecrement={decrement} onRemove={remove} />

        {error && <div className="mx-5 mb-2 text-xs bg-danger-light text-danger rounded-lg px-3 py-2">{error}</div>}

        <div className="border-t border-black/5 px-5 py-4 space-y-2 text-sm">
          <div className="flex justify-between text-slate">
            <span>Subtotal</span>
            <span>{formatPKR(subtotal)}</span>
          </div>
          <div className="flex justify-between items-center text-slate">
            <span>Discount</span>
            <input
              type="number"
              className="input w-24 text-right py-1"
              value={discountAmount || ""}
              onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
              placeholder="0"
            />
          </div>
          <div className="flex justify-between text-slate">
            <span>Tax</span>
            <span>{formatPKR(taxTotal)}</span>
          </div>
          <div className="flex justify-between font-display font-semibold text-lg pt-1 border-t border-black/5">
            <span>Total</span>
            <span>{formatPKR(Math.max(0, total))}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m.value}
                onClick={() => setPaymentMethod(m.value)}
                className={`text-xs font-medium rounded-lg px-2 py-2 border transition-colors ${
                  paymentMethod === m.value
                    ? "bg-primary text-white border-primary"
                    : "border-black/10 text-slate hover:bg-black/5"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {paymentMethod !== "CREDIT" && (
            <div className="flex justify-between items-center pt-1">
              <span className="text-slate">Amount Paid</span>
              <input
                type="number"
                className="input w-28 text-right py-1"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder={String(Math.max(0, Math.round(total)))}
              />
            </div>
          )}
          {paymentMethod === "GIFT_CARD" && (
            <div className="pt-1">
              <input
                className="input text-sm"
                placeholder="Gift card code (e.g. GC-XXXX-XXXX)"
                value={giftCardCode}
                onChange={(e) => setGiftCardCode(e.target.value.toUpperCase())}
              />
            </div>
          )}
          {paymentMethod !== "CREDIT" && paid > 0 && (
            <div className="flex justify-between text-xs text-slate">
              <span>Change</span>
              <span>{formatPKR(change)}</span>
            </div>
          )}

          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || submitting || (paymentMethod === "GIFT_CARD" && !giftCardCode.trim())}
            className="btn-primary w-full mt-2"
          >
            {submitting ? "Processing..." : `Charge ${formatPKR(Math.max(0, total))}`}
          </button>
        </div>
      </div>

      {completedSale && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
          <div className="card p-8 max-w-sm w-full text-center">
            <CheckCircle2 size={40} className={wasQueuedOffline ? "text-accent mx-auto mb-3" : "text-primary mx-auto mb-3"} />
            <h3 className="font-display font-semibold text-lg mb-1">
              {wasQueuedOffline ? "Sale saved — will sync automatically" : "Sale completed"}
            </h3>
            <p className="text-slate text-sm mb-5">
              {wasQueuedOffline ? (
                <>Couldn't reach the server, so this sale is queued on this device and will upload as soon as the connection's back. Stock won't update until it syncs.</>
              ) : (
                <>Invoice <span className="font-mono">{completedSale.invoiceNo}</span> was recorded successfully.</>
              )}
            </p>
            <div className="flex gap-2">
              {!wasQueuedOffline && (
                <button onClick={handlePrintReceipt} disabled={printing} className="btn-ghost flex-1 flex items-center justify-center gap-2 border border-black/10">
                  <Printer size={16} /> {printing ? "Preparing..." : "Print Receipt"}
                </button>
              )}
              <button onClick={() => setCompletedSale(null)} className="btn-primary flex-1">
                New Bill
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
