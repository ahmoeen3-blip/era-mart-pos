import { Minus, Plus, Trash2, Receipt } from "lucide-react";
import { CartLine } from "@/types";

function formatPKR(value: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(
    value
  );
}

interface CartProps {
  lines: CartLine[];
  onIncrement: (productId: string) => void;
  onDecrement: (productId: string) => void;
  onRemove: (productId: string) => void;
}

export default function Cart({ lines, onIncrement, onDecrement, onRemove }: CartProps) {
  if (lines.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-slate/60 py-12">
        <Receipt size={32} className="mb-3 opacity-50" />
        <p className="text-sm">Scan a barcode or tap a product to start the bill</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto receipt-tape px-1">
      {lines.map((line) => {
        const lineBase = line.unitPrice * line.quantity;
        const discountAmt = (lineBase * line.discountPct) / 100;
        const lineTotal = lineBase - discountAmt;
        return (
          <div key={line.product.id} className="py-[13px] leading-[27px] flex items-start justify-between gap-2 font-mono text-[13px]">
            <div className="min-w-0 flex-1">
              <div className="truncate text-ink">{line.product.name}</div>
              <div className="text-slate text-xs flex items-center gap-1.5">
                <button
                  onClick={() => onDecrement(line.product.id)}
                  className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/5"
                >
                  <Minus size={11} />
                </button>
                <span className="w-5 text-center">{line.quantity}</span>
                <button
                  onClick={() => onIncrement(line.product.id)}
                  className="w-5 h-5 rounded flex items-center justify-center hover:bg-black/5"
                >
                  <Plus size={11} />
                </button>
                <span>× {formatPKR(line.unitPrice)}</span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-medium">{formatPKR(lineTotal)}</div>
              <button onClick={() => onRemove(line.product.id)} className="text-danger/70 hover:text-danger">
                <Trash2 size={12} className="inline" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
