import { useEffect, useState } from "react";
import { Plus, X, Truck, PackageCheck, Ban } from "lucide-react";
import { api } from "@/api/client";
import { Branch, Product, StockTransfer } from "@/types";

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-black/5 text-slate",
  IN_TRANSIT: "bg-accent-light text-accent",
  RECEIVED: "bg-primary-light text-primary",
  CANCELLED: "bg-danger-light text-danger",
};

interface DraftLine {
  productId: string;
  quantity: string;
}

function CreateTransferModal({
  branches,
  products,
  onClose,
  onCreated,
}: {
  branches: Branch[];
  products: Product[];
  onClose: () => void;
  onCreated: (t: StockTransfer) => void;
}) {
  const [fromBranchId, setFromBranchId] = useState(branches[0]?.id || "");
  const [toBranchId, setToBranchId] = useState(branches[1]?.id || branches[0]?.id || "");
  const [lines, setLines] = useState<DraftLine[]>([{ productId: products[0]?.id || "", quantity: "1" }]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateLine(i: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function addLine() {
    setLines((prev) => [...prev, { productId: products[0]?.id || "", quantity: "1" }]);
  }
  function removeLine(i: number) {
    setLines((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (fromBranchId === toBranchId) {
      setError("Source and destination branch must be different.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post("/stock-transfers", {
        fromBranchId,
        toBranchId,
        notes: notes || undefined,
        items: lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity) })),
      });
      onCreated(data);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not create this transfer.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-lg">New Stock Transfer</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>
        {error && <div className="text-sm bg-danger-light text-danger rounded-lg px-3 py-2 mb-4">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate mb-1">From Branch</label>
              <select className="input" value={fromBranchId} onChange={(e) => setFromBranchId(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">To Branch</label>
              <select className="input" value={toBranchId} onChange={(e) => setToBranchId(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate mb-2">Items</label>
            <div className="space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
                  <select
                    className="input col-span-8 py-1.5 text-sm"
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
                    className="input col-span-3 py-1.5 text-sm"
                    type="number"
                    placeholder="Qty"
                    value={l.quantity}
                    onChange={(e) => updateLine(i, { quantity: e.target.value })}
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

          <div>
            <label className="block text-xs font-medium text-slate mb-1">Notes (optional)</label>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? "Creating..." : "Create Transfer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function StockTransfers() {
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  async function loadTransfers() {
    const { data } = await api.get("/stock-transfers");
    setTransfers(data);
  }

  useEffect(() => {
    loadTransfers();
    api.get("/branches").then((r) => setBranches(r.data));
    api.get("/products", { params: { pageSize: 100 } }).then((r) => setProducts(r.data.items));
  }, []);

  function branchName(id: string) {
    return branches.find((b) => b.id === id)?.name || id;
  }

  async function handleAction(id: string, action: "dispatch" | "receive" | "cancel") {
    await api.post(`/stock-transfers/${id}/${action}`);
    loadTransfers();
  }

  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-semibold">Stock Transfers</h1>
          <p className="text-slate text-sm mt-1">Move inventory between branches</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="btn-primary flex items-center gap-2"
          disabled={branches.length < 2 || products.length === 0}
        >
          <Plus size={18} /> New Transfer
        </button>
      </div>

      {branches.length < 2 && (
        <div className="card p-4 bg-accent-light text-accent mb-4 text-sm">
          You need at least two branches to transfer stock between them. Add another branch first.
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate uppercase tracking-wide bg-black/[0.02]">
              <th className="px-5 py-3 font-medium">Transfer #</th>
              <th className="px-5 py-3 font-medium">From</th>
              <th className="px-5 py-3 font-medium">To</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium text-right">Items</th>
              <th className="px-5 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {transfers.map((t) => (
              <tr key={t.id} className="border-t border-black/5">
                <td className="px-5 py-3 font-mono text-xs">{t.transferNo}</td>
                <td className="px-5 py-3">{branchName(t.fromBranchId)}</td>
                <td className="px-5 py-3">{branchName(t.toBranchId)}</td>
                <td className="px-5 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[t.status]}`}>
                    {t.status.replace("_", " ")}
                  </span>
                </td>
                <td className="px-5 py-3 text-right">{t.items.reduce((s, i) => s + i.quantity, 0)} units</td>
                <td className="px-5 py-3 text-right space-x-3">
                  {t.status === "PENDING" && (
                    <button onClick={() => handleAction(t.id, "dispatch")} className="text-primary text-xs font-medium inline-flex items-center gap-1">
                      <Truck size={12} /> Dispatch
                    </button>
                  )}
                  {t.status === "IN_TRANSIT" && (
                    <button onClick={() => handleAction(t.id, "receive")} className="text-primary text-xs font-medium inline-flex items-center gap-1">
                      <PackageCheck size={12} /> Receive
                    </button>
                  )}
                  {(t.status === "PENDING" || t.status === "IN_TRANSIT") && (
                    <button onClick={() => handleAction(t.id, "cancel")} className="text-danger text-xs font-medium inline-flex items-center gap-1">
                      <Ban size={12} /> Cancel
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {transfers.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-slate">
                  No stock transfers yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <CreateTransferModal
          branches={branches}
          products={products}
          onClose={() => setShowCreate(false)}
          onCreated={(t) => setTransfers((prev) => [t, ...prev])}
        />
      )}
    </div>
  );
}
