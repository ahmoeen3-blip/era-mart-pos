import { Product } from "@/types";
import { PackageX } from "lucide-react";

function formatPKR(value: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(
    value
  );
}

export default function ProductGrid({
  products,
  onSelect,
}: {
  products: Product[];
  onSelect: (p: Product) => void;
}) {
  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-slate">
        <PackageX size={28} className="mb-2 opacity-50" />
        <p className="text-sm">No products match your search</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {products.map((p) => {
        const stock = p.totalStock ?? 0;
        const disabled = stock <= 0;
        return (
          <button
            key={p.id}
            disabled={disabled}
            onClick={() => onSelect(p)}
            className="card p-3 text-left hover:border-primary/40 hover:shadow-md transition-all disabled:opacity-40 disabled:pointer-events-none"
          >
            <div className="aspect-square rounded-lg bg-primary-light mb-2.5 flex items-center justify-center text-primary/40 font-display font-semibold text-lg overflow-hidden">
              {p.imageUrl ? (
                <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
              ) : (
                p.name.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="text-sm font-medium leading-snug line-clamp-2 min-h-[2.5em]">{p.name}</div>
            <div className="flex items-center justify-between mt-1.5">
              <span className="text-sm font-semibold text-primary">{formatPKR(p.sellingPrice)}</span>
              <span className="text-[11px] text-slate">{stock} left</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
