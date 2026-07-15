import { useEffect, useState } from "react";
import { Plus, X, PackageCheck, Ban } from "lucide-react";
import { api } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { PurchaseOrder, Supplier, Product } from "@/types";

function formatPKR(value: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(
    value
  );
}

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-black/5 text-slate",
  ORDERED: "bg-accent-light text-accent",
  PARTIALLY_RECEIVED: "bg-accent-light text-accent",
  RECEIVED: "bg-primary-light text-primary",
  CANCELLED: "bg-danger-light text-danger",
};

interface DraftLine {
  productId: string;
  quantityOrdered: string;
  unitCost: string;
  taxPct: string;
}

function CreatePoModal({
  suppliers,
  products,
  branchId,
  onClose,
  onCreated,
}: {
  suppliers: Supplier[];
  products: Product[];
  branchId: string;
  onClose: () => void;
  onCreated: (po: PurchaseOrder) => void;
}) {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || "");
  const [lines, setLines] = useState<DraftLine[]>([{ productId: products[0]?.id || "", quantityOrdered: "1", unitCost: "0", taxPct: "0" }]);
  const [status, setStatus] = useState<"DRAFT" | "ORDERED">("ORDERED");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateLine(i: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  function addLine() {
    setLines((prev) => [...prev, { productId: products[0]?.id || "", quantityOrdered: "1", unitCost: "0", taxPct: "0" }]);
  }

  function removeLine(i: number) {
    setLines((prev) => prev.filter((_, idx) => idx !== i));
  }

  const total = lines.reduce((sum, l) => {
    const base = Number(l.quantityOrdered) * Number(l.unitCost);
    return sum + base + (base * Number(l.taxPct)) / 100;
  }, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post("/purchase-orders", {
        supplierId,
        branchId,
        status,
        items: lines.map((l) => ({
          productId: l.productId,
          quantityOrdered: Number(l.quantityOrdered),
          unitCost: Number(l.unitCost),
          taxPct: Number(l.taxPct),
        })),
      });
      onCreated(data);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not create this purchase order.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-lg">New Purchase Order</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>
        {error && <div className="text-sm bg-danger-light text-danger rounded-lg px-3 py-2 mb-4">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Supplier</label>
              <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Status</label>
              <select className="input" value={status} onChange={(e) => setStatus(e.target.value as "DRAFT" | "ORDERED")}>
                <option value="DRAFT">Draft (not sent yet)</option>
                <option value="ORDERED">Ordered (sent to supplier)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate mb-2">Items</label>
            <div className="space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
                  <select
                    className="input col-span-5 py-1.5 text-sm"
                    value={l.productId}
                    onChange={(e) => updateLine(i, { productId: e.target.value })}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input col-span-2 py-1.5 text-sm"
                    type="number"
                    placeholder="Qty"
                    value={l.quantityOrdered}
                    onChange={(e) => updateLine(i, { quantityOrdered: e.target.value })}
                  />
                  <input
                    className="input col-span-2 py-1.5 text-sm"
                    type="number"
                    placeholder="Unit cost"
                    value={l.unitCost}
                    onChange={(e) => updateLine(i, { unitCost: e.target.value })}
                  />
                  <input
                    className="input col-span-2 py-1.5 text-sm"
                    type="number"
                    placeholder="Tax %"
                    value={l.taxPct}
                    onChange={(e) => updateLine(i, { taxPct: e.target.value })}
                  />
                  <button type="button" onClick={() => removeLine(i)} className="col-span-1 text-danger">
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={addLine} className="text-xs text-primary font-medium mt-2 flex items-center gap-1">
              <Plus size={13} /> Add line
            </button>
          </div>

          <div className="flex justify-between items-center pt-2 border-t border-black/5">
            <span className="text-sm text-slate">Estimated Total</span>
            <span className="font-display font-semibold text-lg">{formatPKR(total)}</span>
          </div>

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? "Saving..." : "Create Purchase Order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ReceivePoModal({ po, onClose, onReceived }: { po: PurchaseOrder; onClose: () => void; onReceived: () => void }) {
  const [quantities, setQuantities] = useState<Record<string, string>>(
    Object.fromEntries(po.items.map((i) => [i.id, String(i.quantityOrdered - i.quantityReceived)]))
  );
  const [updateCostPrice, setUpdateCostPrice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post(`/purchase-orders/${po.id}/receive`, {
        items: po.items
          .filter((i) => Number(quantities[i.id]) > 0)
          .map((i) => ({ purchaseOrderItemId: i.id, quantityReceived: Number(quantities[i.id]) })),
        updateCostPrice,
      });
      onReceived();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not receive this stock.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-lg p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-lg">Receive Stock — {po.poNumber}</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>
        {error && <div className="text-sm bg-danger-light text-danger rounded-lg px-3 py-2 mb-4">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-3">
          {po.items.map((i) => {
            const remaining = i.quantityOrdered - i.quantityReceived;
            return (
              <div key={i.id} className="flex items-center justify-between gap-3">
                <div className="text-sm">
                  <div className="font-medium">{i.product?.name}</div>
                  <div className="text-xs text-slate">
                    {i.quantityReceived}/{i.quantityOrdered} received
                  </div>
                </div>
                <input
                  className="input w-24 py-1.5"
                  type="number"
                  max={remaining}
                  min={0}
                  value={quantities[i.id]}
                  onChange={(e) => setQuantities((prev) => ({ ...prev, [i.id]: e.target.value }))}
                />
              </div>
            );
          })}

          <label className="flex items-center gap-2 text-sm pt-2 border-t border-black/5">
            <input type="checkbox" checked={updateCostPrice} onChange={(e) => setUpdateCostPrice(e.target.checked)} />
            Update product cost price to match this receipt
          </label>

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1 flex items-center justify-center gap-2">
              <PackageCheck size={16} /> {saving ? "Receiving..." : "Confirm Receipt"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function PurchaseOrders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null);

  async function loadOrders() {
    const { data } = await api.get("/purchase-orders");
    setOrders(data);
  }

  useEffect(() => {
    loadOrders();
    api.get("/suppliers").then((r) => setSuppliers(r.data));
    api.get("/products", { params: { pageSize: 100 } }).then((r) => setProducts(r.data.items));
  }, []);

  async function handleCancel(id: string) {
    await api.post(`/purchase-orders/${id}/cancel`);
    loadOrders();
  }

  async function openReceive(id: string) {
    const { data } = await api.get(`/purchase-orders/${id}`);
    setReceivingPo(data);
  }

  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-semibold">Purchase Orders</h1>
          <p className="text-slate text-sm mt-1">{orders.length} orders</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2" disabled={!suppliers.length || !products.length}>
          <Plus size={18} /> New Purchase Order
        </button>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate uppercase tracking-wide bg-black/[0.02]">
              <th className="px-5 py-3 font-medium">PO Number</th>
              <th className="px-5 py-3 font-medium">Supplier</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium text-right">Total</th>
              <th className="px-5 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((po) => (
              <tr key={po.id} className="border-t border-black/5">
                <td className="px-5 py-3 font-mono text-xs">{po.poNumber}</td>
                <td className="px-5 py-3">{po.supplier?.name}</td>
                <td className="px-5 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[po.status]}`}>
                    {po.status.replace("_", " ")}
                  </span>
                </td>
                <td className="px-5 py-3 text-right font-medium">{formatPKR(po.totalAmount)}</td>
                <td className="px-5 py-3 text-right">
                  {["ORDERED", "PARTIALLY_RECEIVED"].includes(po.status) && (
                    <button onClick={() => openReceive(po.id)} className="text-primary text-xs font-medium mr-3">
                      Receive
                    </button>
                  )}
                  {["DRAFT", "ORDERED"].includes(po.status) && (
                    <button onClick={() => handleCancel(po.id)} className="text-danger text-xs font-medium inline-flex items-center gap-1">
                      <Ban size={12} /> Cancel
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate">
                  No purchase orders yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showCreate && user?.branchId && (
        <CreatePoModal
          suppliers={suppliers}
          products={products}
          branchId={user.branchId}
          onClose={() => setShowCreate(false)}
          onCreated={(po) => setOrders((prev) => [po, ...prev])}
        />
      )}
      {receivingPo && <ReceivePoModal po={receivingPo} onClose={() => setReceivingPo(null)} onReceived={loadOrders} />}
    </div>
  );
}
