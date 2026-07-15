import { useEffect, useState } from "react";
import { Plus, X, UserCog, History } from "lucide-react";
import { api } from "@/api/client";
import { AppUser, Branch, Role, AuditLogEntry } from "@/types";

const ROLES: Role[] = ["SUPER_ADMIN", "ADMIN", "MANAGER", "CASHIER", "STORE_KEEPER", "ACCOUNTANT", "SALESMAN"];

function AddUserModal({
  branches,
  onClose,
  onCreated,
}: {
  branches: Branch[];
  onClose: () => void;
  onCreated: (u: AppUser) => void;
}) {
  const [form, setForm] = useState({ name: "", username: "", email: "", password: "", role: "CASHIER" as Role, branchId: branches[0]?.id || "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post("/users", { ...form, email: form.email || null, branchId: form.branchId || null });
      onCreated(data);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not create this user.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-lg">Add Employee</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>
        {error && <div className="text-sm bg-danger-light text-danger rounded-lg px-3 py-2 mb-4">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Full Name</label>
            <input className="input" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Username</label>
              <input className="input" required value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Password</label>
              <input className="input" type="password" required value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Role</label>
              <select className="input" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as Role }))}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r.replace("_", " ")}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Branch</label>
              <select className="input" value={form.branchId} onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? "Saving..." : "Create Employee"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AuditLogPanel({ onClose }: { onClose: () => void }) {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    api.get("/users/audit-log").then((r) => setEntries(r.data.items));
  }, []);

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-lg p-6 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold text-lg">Login &amp; Activity History</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>
        <div className="space-y-1.5 text-sm">
          {entries.map((e) => (
            <div key={e.id} className="flex justify-between border-b border-black/5 pb-1.5">
              <span>{e.user.name}</span>
              <span className="text-slate text-xs">{e.action}</span>
              <span className="text-xs text-slate">{new Date(e.createdAt).toLocaleString("en-PK")}</span>
            </div>
          ))}
          {entries.length === 0 && <p className="text-slate text-sm">No activity recorded yet.</p>}
        </div>
      </div>
    </div>
  );
}

export default function Employees() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showAudit, setShowAudit] = useState(false);

  async function loadUsers() {
    const { data } = await api.get("/users");
    setUsers(data);
  }

  useEffect(() => {
    loadUsers();
    api.get("/branches").then((r) => setBranches(r.data));
  }, []);

  async function handleDeactivate(id: string) {
    if (!confirm("Deactivate this employee? They will no longer be able to log in.")) return;
    await api.delete(`/users/${id}`);
    loadUsers();
  }

  return (
    <div className="p-8 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-semibold">Employees</h1>
          <p className="text-slate text-sm mt-1">{users.length} accounts</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowAudit(true)} className="btn-ghost border border-black/10 flex items-center gap-2">
            <History size={16} /> Activity Log
          </button>
          <button onClick={() => setShowAdd(true)} className="btn-primary flex items-center gap-2">
            <Plus size={18} /> Add Employee
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate uppercase tracking-wide bg-black/[0.02]">
              <th className="px-5 py-3 font-medium">Name</th>
              <th className="px-5 py-3 font-medium">Role</th>
              <th className="px-5 py-3 font-medium">Branch</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-black/5">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2 font-medium">
                    <UserCog size={14} className="text-primary" />
                    {u.name}
                  </div>
                  <div className="text-xs text-slate">@{u.username}</div>
                </td>
                <td className="px-5 py-3 text-slate">{u.role.replace("_", " ")}</td>
                <td className="px-5 py-3 text-slate">{u.branch?.name || "—"}</td>
                <td className="px-5 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.isActive ? "bg-primary-light text-primary" : "bg-danger-light text-danger"}`}>
                    {u.isActive ? "Active" : "Deactivated"}
                  </span>
                </td>
                <td className="px-5 py-3 text-right">
                  {u.isActive && (
                    <button onClick={() => handleDeactivate(u.id)} className="text-danger text-xs font-medium">
                      Deactivate
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && <AddUserModal branches={branches} onClose={() => setShowAdd(false)} onCreated={(u) => setUsers((prev) => [...prev, u])} />}
      {showAudit && <AuditLogPanel onClose={() => setShowAudit(false)} />}
    </div>
  );
}
