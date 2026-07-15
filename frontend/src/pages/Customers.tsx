import { useEffect, useState } from "react";
import { Plus, User, X, Star, Settings2 } from "lucide-react";
import { api } from "@/api/client";
import { Customer, CustomerGroup, CustomerLedger, LoyaltySettings } from "@/types";

function formatPKR(value: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(
    value
  );
}

function AddCustomerModal({
  groups,
  onClose,
  onCreated,
}: {
  groups: CustomerGroup[];
  onClose: () => void;
  onCreated: (c: Customer) => void;
}) {
  const [form, setForm] = useState({ name: "", phone: "", email: "", birthday: "", groupId: "", creditLimit: "0" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post("/customers", {
        name: form.name,
        phone: form.phone || null,
        email: form.email || null,
        birthday: form.birthday ? new Date(form.birthday).toISOString() : null,
        groupId: form.groupId || null,
        creditLimit: Number(form.creditLimit) || 0,
      });
      onCreated(data);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not save this customer.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-lg">Add Customer</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>
        {error && <div className="text-sm bg-danger-light text-danger rounded-lg px-3 py-2 mb-4">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Name</label>
            <input className="input" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Phone</label>
              <input className="input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Birthday</label>
              <input className="input" type="date" value={form.birthday} onChange={(e) => setForm((f) => ({ ...f, birthday: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Group</label>
              <select className="input" value={form.groupId} onChange={(e) => setForm((f) => ({ ...f, groupId: e.target.value }))}>
                <option value="">None</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.discountPct}% off)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Credit Limit</label>
              <input className="input" type="number" value={form.creditLimit} onChange={(e) => setForm((f) => ({ ...f, creditLimit: e.target.value }))} />
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? "Saving..." : "Save Customer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CustomerProfileModal({ customerId, onClose }: { customerId: string; onClose: () => void }) {
  const [ledger, setLedger] = useState<CustomerLedger | null>(null);
  const [redeemAmount, setRedeemAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data } = await api.get(`/customers/${customerId}/ledger`);
    setLedger(data);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (!redeemAmount) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/customers/${customerId}/redeem`, { points: Number(redeemAmount) });
      setRedeemAmount("");
      load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not redeem points.");
    } finally {
      setSaving(false);
    }
  }

  if (!ledger) return null;

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold text-lg">{ledger.customer.name}</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="card p-3 text-center">
            <div className="text-xs text-slate">Total Spent</div>
            <div className="font-semibold mt-1">{formatPKR(ledger.totalSpent)}</div>
          </div>
          <div className="card p-3 text-center">
            <div className="text-xs text-slate">Orders</div>
            <div className="font-semibold mt-1">{ledger.totalOrders}</div>
          </div>
          <div className="card p-3 text-center bg-accent-light">
            <div className="text-xs text-accent flex items-center justify-center gap-1">
              <Star size={11} className="fill-accent" /> Points
            </div>
            <div className="font-semibold mt-1 text-accent">{ledger.customer.loyaltyPoints}</div>
          </div>
        </div>

        {error && <div className="text-sm bg-danger-light text-danger rounded-lg px-3 py-2 mb-3">{error}</div>}

        <form onSubmit={handleRedeem} className="flex gap-2 mb-5">
          <input
            className="input"
            type="number"
            placeholder="Points to redeem"
            max={ledger.customer.loyaltyPoints}
            value={redeemAmount}
            onChange={(e) => setRedeemAmount(e.target.value)}
          />
          <button disabled={saving} className="btn-primary shrink-0">
            {saving ? "..." : "Redeem"}
          </button>
        </form>

        <h3 className="text-sm font-semibold mb-2">Purchase History</h3>
        <div className="space-y-1.5 mb-5 text-sm">
          {ledger.sales.map((s) => (
            <div key={s.id} className="flex justify-between border-b border-black/5 pb-1.5">
              <span className="font-mono text-xs">{s.invoiceNo}</span>
              <span className="text-xs text-slate">{s.itemCount} items</span>
              <span className="font-medium">{formatPKR(s.totalAmount)}</span>
            </div>
          ))}
          {ledger.sales.length === 0 && <p className="text-slate text-sm">No purchases yet.</p>}
        </div>

        <h3 className="text-sm font-semibold mb-2">Loyalty Activity</h3>
        <div className="space-y-1.5 text-sm">
          {ledger.loyaltyTransactions.map((t) => (
            <div key={t.id} className="flex justify-between border-b border-black/5 pb-1.5">
              <span className="text-xs text-slate">{new Date(t.createdAt).toLocaleDateString("en-PK")}</span>
              <span className="text-xs text-slate">{t.type}</span>
              <span className={`font-medium ${t.points < 0 ? "text-danger" : "text-primary"}`}>
                {t.points > 0 ? "+" : ""}
                {t.points}
              </span>
            </div>
          ))}
          {ledger.loyaltyTransactions.length === 0 && <p className="text-slate text-sm">No loyalty activity yet.</p>}
        </div>
      </div>
    </div>
  );
}

function LoyaltySettingsPanel({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useState<LoyaltySettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/customers/loyalty-settings").then((r) => setSettings(r.data));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      await api.put("/customers/loyalty-settings", settings);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  if (!settings) return null;

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-lg">Loyalty Program Settings</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Earn 1 point per (PKR spent)</label>
            <input
              className="input"
              type="number"
              value={settings.pointsPerAmount}
              onChange={(e) => setSettings({ ...settings, pointsPerAmount: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate mb-1">1 point is worth (PKR when redeemed)</label>
            <input
              className="input"
              type="number"
              value={settings.redemptionRate}
              onChange={(e) => setSettings({ ...settings, redemptionRate: Number(e.target.value) })}
            />
          </div>
          <button disabled={saving} className="btn-primary w-full mt-2">
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);

  async function loadCustomers() {
    const { data } = await api.get("/customers", { params: { search: search || undefined } });
    setCustomers(data);
  }

  useEffect(() => {
    const t = setTimeout(loadCustomers, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    api.get("/customers/groups").then((r) => setGroups(r.data));
  }, []);

  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-semibold">Customers</h1>
          <p className="text-slate text-sm mt-1">{customers.length} customers</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowSettings(true)} className="btn-ghost border border-black/10 flex items-center gap-2">
            <Settings2 size={16} /> Loyalty Settings
          </button>
          <button onClick={() => setShowAdd(true)} className="btn-primary flex items-center gap-2">
            <Plus size={18} /> Add Customer
          </button>
        </div>
      </div>

      <input
        className="input max-w-sm mb-5"
        placeholder="Search by name or phone..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate uppercase tracking-wide bg-black/[0.02]">
              <th className="px-5 py-3 font-medium">Customer</th>
              <th className="px-5 py-3 font-medium">Group</th>
              <th className="px-5 py-3 font-medium text-right">Credit Limit</th>
              <th className="px-5 py-3 font-medium text-right">Points</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-t border-black/5 cursor-pointer hover:bg-black/[0.01]" onClick={() => setProfileId(c.id)}>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2 font-medium">
                    <User size={14} className="text-primary" />
                    {c.name}
                  </div>
                  <div className="text-xs text-slate">{c.phone || "No phone on file"}</div>
                </td>
                <td className="px-5 py-3 text-slate">{c.group?.name || "—"}</td>
                <td className="px-5 py-3 text-right">{formatPKR(c.creditLimit)}</td>
                <td className="px-5 py-3 text-right">
                  <span className="inline-flex items-center gap-1 text-accent font-medium">
                    <Star size={11} className="fill-accent" /> {c.loyaltyPoints}
                  </span>
                </td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-slate">
                  No customers yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <AddCustomerModal groups={groups} onClose={() => setShowAdd(false)} onCreated={(c) => setCustomers((prev) => [...prev, c])} />
      )}
      {showSettings && <LoyaltySettingsPanel onClose={() => setShowSettings(false)} />}
      {profileId && <CustomerProfileModal customerId={profileId} onClose={() => setProfileId(null)} />}
    </div>
  );
}
