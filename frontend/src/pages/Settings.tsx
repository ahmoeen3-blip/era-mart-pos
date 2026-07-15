import { useEffect, useRef, useState } from "react";
import { Sun, Moon, Download, Upload, Plus, Building } from "lucide-react";
import { api } from "@/api/client";
import { Branch } from "@/types";
import { getTheme, setTheme } from "@/utils/theme";

function AddBranchModal({ onClose, onCreated }: { onClose: () => void; onCreated: (b: Branch) => void }) {
  const [form, setForm] = useState({ name: "", address: "", phone: "" });
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post("/branches", form);
      onCreated(data);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-sm p-6">
        <h2 className="font-display font-semibold text-lg mb-4">Add Branch</h2>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Branch Name</label>
            <input className="input" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Address</label>
            <input className="input" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Phone</label>
            <input className="input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? "Saving..." : "Save Branch"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Settings() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [showAddBranch, setShowAddBranch] = useState(false);
  const [theme, setThemeState] = useState<"light" | "dark">("light");
  const [exporting, setExporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.get("/branches").then((r) => setBranches(r.data));
    setThemeState(getTheme());
  }, []);

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    setThemeState(next);
  }

  async function handleExportBackup() {
    setExporting(true);
    try {
      const response = await api.get("/settings/backup/export", { responseType: "blob" });
      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `era-mart-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMessage(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const { data } = await api.post("/settings/backup/import", json);
      setImportMessage(
        `Restored: ${data.restored.branches} branches, ${data.restored.categories} categories, ${data.restored.products} products, ${data.restored.productStocks} stock records.`
      );
    } catch (err: any) {
      setImportMessage(err.response?.data?.message || "Could not import this file — is it a valid ERA MART POS backup?");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-display font-semibold mb-1">Settings</h1>
      <p className="text-slate text-sm mb-6">Branches, backups, and appearance</p>

      <div className="card p-5 mb-5">
        <div className="flex items-center justify-between mb-1">
          <div>
            <div className="font-semibold">Appearance</div>
            <div className="text-xs text-slate">Switch between light and dark mode</div>
          </div>
          <button onClick={toggleTheme} className="btn-ghost border border-black/10 flex items-center gap-2">
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            {theme === "light" ? "Switch to Dark" : "Switch to Light"}
          </button>
        </div>
      </div>

      <div className="card p-5 mb-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="font-semibold">Branches</div>
            <div className="text-xs text-slate">{branches.length} branches configured</div>
          </div>
          <button onClick={() => setShowAddBranch(true)} className="btn-ghost border border-black/10 flex items-center gap-2">
            <Plus size={15} /> Add Branch
          </button>
        </div>
        <div className="space-y-2">
          {branches.map((b) => (
            <div key={b.id} className="flex items-center gap-2 text-sm border-b border-black/5 pb-2">
              <Building size={14} className="text-primary" />
              <span className="font-medium">{b.name}</span>
              <span className="text-slate text-xs">{b.address}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <div className="font-semibold mb-1">Backup &amp; Restore</div>
        <p className="text-xs text-slate mb-4">
          Download a full JSON backup of your branches, products, stock, customers, suppliers, and sales history.
          Store the file wherever you like — a USB drive, a synced Google Drive folder, etc.
        </p>
        <div className="flex gap-2 mb-3">
          <button onClick={handleExportBackup} disabled={exporting} className="btn-primary flex items-center gap-2">
            <Download size={16} /> {exporting ? "Preparing..." : "Export Backup"}
          </button>
          <button onClick={() => fileInputRef.current?.click()} className="btn-ghost border border-black/10 flex items-center gap-2">
            <Upload size={16} /> Import Backup
          </button>
          <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
        </div>
        {importMessage && <div className="text-sm bg-primary-light text-primary rounded-lg px-3 py-2">{importMessage}</div>}
        <p className="text-xs text-slate mt-3">
          Import restores branches, categories, products, and stock quantities. Sales history and user accounts are
          never overwritten by an import, so restoring a backup can't accidentally erase transactions recorded since
          that backup was made.
        </p>
      </div>

      {showAddBranch && (
        <AddBranchModal onClose={() => setShowAddBranch(false)} onCreated={(b) => setBranches((prev) => [...prev, b])} />
      )}
    </div>
  );
}
