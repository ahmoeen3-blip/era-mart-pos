import { useEffect, useState } from "react";
import { Plus, Building2, X, Wallet } from "lucide-react";
import { api } from "@/api/client";
import { Supplier, SupplierLedger } from "@/types";

function formatPKR(value: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(
    value
  );
}

function AddSupplierModal({ onClose, onCreated }: { onClose: () => void; onCreated: (s: Supplier) => void }) {
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "", ntn: "", openingBalance: "0" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post("/suppliers", { ...form, openingBalance: Number(form.openingBalance) });
      onCreated(data);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not save this supplier.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-lg">Add Supplier</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>
        {error && <div className="text-sm bg-danger-light text-danger rounded-lg px-3 py-2 mb-4">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Supplier Name</label>
            <input className="input" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Phone</label>
              <input className="input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">NTN</label>
              <input className="input" value={form.ntn} onChange={(e) => setForm((f) => ({ ...f, ntn: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Address</label>
            <input className="input" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Opening Balance (PKR owed to them)</label>
            <input
              className="input"
              type="number"
              value={form.openingBalance}
              onChange={(e) => setForm((f) => ({ ...f, openingBalance: e.target.value }))}
            />
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? "Saving..." : "Save Supplier"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function LedgerPanel({ supplierId, onClose }: { supplierId: string; onClose: () => void }) {
  const [ledger, setLedger] = useState<SupplierLedger | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [saving, setSaving] = useState(false);

  async function load() {
    const { data } = await api.get(`/suppliers/${supplierId}/ledger`);
    setLedger(data);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplierId]);

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!amount) return;
    setSaving(true);
    try {
      await api.post(`/suppliers/${supplierId}/payments`, { amount: Number(amount), method });
      setAmount("");
      load();
    } finally {
      setSaving(false);
    }
  }

  if (!ledger) return null;

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold text-lg">{ledger.supplier.name}</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="card p-3 text-center">
            <div className="text-xs text-slate">Total Purchases</div>
            <div className="font-semibold mt-1">{formatPKR(ledger.totalPurchases)}</div>
          </div>
          <div className="card p-3 text-center">
            <div className="text-xs text-slate">Total Paid</div>
            <div className="font-semibold mt-1">{formatPKR(ledger.totalPaid)}</div>
          </div>
          <div className="card p-3 text-center bg-danger-light">
            <div className="text-xs text-danger">Outstanding</div>
            <div className="font-semibold mt-1 text-danger">{formatPKR(ledger.outstandingBalance)}</div>
          </div>
        </div>

        <form onSubmit={recordPayment} className="flex gap-2 mb-5">
          <input
            className="input"
            type="number"
            placeholder="Amount to pay"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <select className="input w-32" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="CASH">Cash</option>
            <option value="BANK_TRANSFER">Bank</option>
            <option value="CARD">Card</option>
          </select>
          <button disabled={saving} className="btn-primary shrink-0 flex items-center gap-1">
            <Wallet size={15} /> Pay
          </button>
        </form>

        <h3 className="text-sm font-semibold mb-2">Purchase Orders</h3>
        <div className="space-y-1.5 mb-5 text-sm">
          {ledger.orders.map((o) => (
            <div key={o.id} className="flex justify-between border-b border-black/5 pb-1.5">
              <span className="font-mono text-xs">{o.poNumber}</span>
              <span className="text-xs text-slate">{o.status.replace("_", " ")}</span>
              <span className="font-medium">{formatPKR(o.totalAmount)}</span>
            </div>
          ))}
          {ledger.orders.length === 0 && <p className="text-slate text-sm">No purchase orders yet.</p>}
        </div>

        <h3 className="text-sm font-semibold mb-2">Payments</h3>
        <div className="space-y-1.5 text-sm">
          {ledger.payments.map((p) => (
            <div key={p.id} className="flex justify-between border-b border-black/5 pb-1.5">
              <span className="text-xs text-slate">{new Date(p.createdAt).toLocaleDateString("en-PK")}</span>
              <span className="text-xs text-slate">{p.method}</span>
              <span className="font-medium">{formatPKR(p.amount)}</span>
            </div>
          ))}
          {ledger.payments.length === 0 && <p className="text-slate text-sm">No payments recorded yet.</p>}
        </div>
      </div>
    </div>
  );
}

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [ledgerId, setLedgerId] = useState<string | null>(null);

  useEffect(() => {
    api.get("/suppliers").then((r) => setSuppliers(r.data));
  }, []);

  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-semibold">Suppliers</h1>
          <p className="text-slate text-sm mt-1">{suppliers.length} suppliers</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> Add Supplier
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {suppliers.map((s) => (
          <button key={s.id} onClick={() => setLedgerId(s.id)} className="card p-4 text-left hover:border-primary/40">
            <div className="flex items-center gap-2 font-medium mb-1">
              <Building2 size={16} className="text-primary" />
              {s.name}
            </div>
            <div className="text-xs text-slate">{s.phone || "No phone on file"}</div>
            <div className="text-xs text-slate">{s.ntn ? `NTN: ${s.ntn}` : ""}</div>
          </button>
        ))}
        {suppliers.length === 0 && <p className="text-slate col-span-full text-center py-8">No suppliers yet.</p>}
      </div>

      {showAdd && (
        <AddSupplierModal onClose={() => setShowAdd(false)} onCreated={(s) => setSuppliers((prev) => [...prev, s])} />
      )}
      {ledgerId && <LedgerPanel supplierId={ledgerId} onClose={() => setLedgerId(null)} />}
    </div>
  );
}
