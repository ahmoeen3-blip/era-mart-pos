import { useEffect, useState, useCallback } from "react";
import { Search, Plus, AlertTriangle, X } from "lucide-react";
import { api } from "@/api/client";
import { Product, Category, Branch } from "@/types";

function formatPKR(value: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(
    value
  );
}

function AddProductModal({
  branches,
  categories,
  onClose,
  onCreated,
}: {
  branches: Branch[];
  categories: Category[];
  onClose: () => void;
  onCreated: (p: Product) => void;
}) {
  const [form, setForm] = useState({
    name: "",
    sku: "",
    barcode: "",
    categoryId: "",
    purchasePrice: "",
    sellingPrice: "",
    taxPct: "0",
    lowStockThreshold: "5",
    initialQuantity: "0",
    branchId: branches[0]?.id || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post("/products", {
        name: form.name,
        sku: form.sku,
        barcode: form.barcode || null,
        categoryId: form.categoryId || null,
        unit: "pcs",
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
        taxPct: Number(form.taxPct),
        lowStockThreshold: Number(form.lowStockThreshold),
        initialQuantity: Number(form.initialQuantity),
        branchId: form.branchId,
      });
      onCreated(data);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not save this product.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-lg">Add Product</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>

        {error && <div className="text-sm bg-danger-light text-danger rounded-lg px-3 py-2 mb-4">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate mb-1">Product Name</label>
              <input className="input" required value={form.name} onChange={(e) => update("name", e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">SKU</label>
              <input className="input" required value={form.sku} onChange={(e) => update("sku", e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Barcode</label>
              <input className="input" value={form.barcode} onChange={(e) => update("barcode", e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Category</label>
              <select className="input" value={form.categoryId} onChange={(e) => update("categoryId", e.target.value)}>
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Branch</label>
              <select className="input" required value={form.branchId} onChange={(e) => update("branchId", e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Purchase Price (PKR)</label>
              <input
                className="input"
                type="number"
                step="0.01"
                required
                value={form.purchasePrice}
                onChange={(e) => update("purchasePrice", e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Selling Price (PKR)</label>
              <input
                className="input"
                type="number"
                step="0.01"
                required
                value={form.sellingPrice}
                onChange={(e) => update("sellingPrice", e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Tax %</label>
              <input className="input" type="number" step="0.01" value={form.taxPct} onChange={(e) => update("taxPct", e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Low Stock Alert At</label>
              <input
                className="input"
                type="number"
                value={form.lowStockThreshold}
                onChange={(e) => update("lowStockThreshold", e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Opening Quantity</label>
              <input
                className="input"
                type="number"
                value={form.initialQuantity}
                onChange={(e) => update("initialQuantity", e.target.value)}
              />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? "Saving..." : "Save Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Inventory() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/products", {
        params: { search: search || undefined, lowStockOnly: lowStockOnly || undefined, pageSize: 100 },
      });
      setProducts(data.items);
      setError(null);
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not reach the backend. Is the API server running?");
    } finally {
      setLoading(false);
    }
  }, [search, lowStockOnly]);

  useEffect(() => {
    const timeout = setTimeout(loadProducts, 250);
    return () => clearTimeout(timeout);
  }, [loadProducts]);

  useEffect(() => {
    api.get("/categories").then((r) => setCategories(r.data));
    api.get("/branches").then((r) => setBranches(r.data));
  }, []);

  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-semibold">Inventory</h1>
          <p className="text-slate text-sm mt-1">{products.length} products shown</p>
        </div>
        <button onClick={() => setShowAddModal(true)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> Add Product
        </button>
      </div>

      <div className="flex items-center gap-3 mb-5">
        <div className="relative flex-1 max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate" />
          <input
            className="input pl-9"
            placeholder="Search by name, SKU or barcode..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate cursor-pointer select-none">
          <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
          Low stock only
        </label>
      </div>

      {error && <div className="card p-5 bg-danger-light text-danger mb-4">{error}</div>}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate uppercase tracking-wide bg-black/[0.02]">
              <th className="px-5 py-3 font-medium">Product</th>
              <th className="px-5 py-3 font-medium">SKU</th>
              <th className="px-5 py-3 font-medium">Category</th>
              <th className="px-5 py-3 font-medium text-right">Selling Price</th>
              <th className="px-5 py-3 font-medium text-right">Stock</th>
            </tr>
          </thead>
          <tbody>
            {!loading &&
              products.map((p) => {
                const isLow = (p.totalStock ?? 0) <= p.lowStockThreshold && (p.totalStock ?? 0) > 0;
                const isOut = (p.totalStock ?? 0) <= 0;
                return (
                  <tr key={p.id} className="border-t border-black/5">
                    <td className="px-5 py-3">
                      <div className="font-medium">{p.name}</div>
                      {p.brand && <div className="text-xs text-slate">{p.brand}</div>}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate">{p.sku}</td>
                    <td className="px-5 py-3 text-slate">{p.category?.name || "—"}</td>
                    <td className="px-5 py-3 text-right font-medium">{formatPKR(p.sellingPrice)}</td>
                    <td className="px-5 py-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                          isOut
                            ? "bg-danger-light text-danger"
                            : isLow
                            ? "bg-accent-light text-accent"
                            : "bg-primary-light text-primary"
                        }`}
                      >
                        {(isLow || isOut) && <AlertTriangle size={11} />}
                        {p.totalStock ?? 0} {p.unit}
                      </span>
                    </td>
                  </tr>
                );
              })}
            {!loading && products.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate">
                  No products found. Try adjusting your search or add a new product.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate">
                  Loading products...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showAddModal && (
        <AddProductModal
          branches={branches}
          categories={categories}
          onClose={() => setShowAddModal(false)}
          onCreated={() => loadProducts()}
        />
      )}
    </div>
  );
}
