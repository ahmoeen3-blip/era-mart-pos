import { useEffect, useState } from "react";
import { Plus, Printer, Save, Trash2, Receipt as ReceiptIcon, Star } from "lucide-react";
import { api } from "@/api/client";
import { ReceiptPaperSize, ReceiptTemplate } from "@/types";
import { renderReceiptHtml, SAMPLE_SALE } from "@/utils/receipt";
import { printHtml } from "@/utils/print";

const PAPER_WIDTHS: Record<ReceiptPaperSize, number> = { MM_58: 58, MM_80: 80, A4: 210, CUSTOM: 80 };

function emptyTemplate(): Omit<ReceiptTemplate, "id"> {
  return {
    name: "New Receipt Template",
    paperSize: "MM_80",
    customWidthMm: null,
    logoUrl: null,
    headerText: "ERA MART\nYour Address Here\nPh: 03XX-XXXXXXX",
    footerText: "Thank you for shopping with us!",
    showTaxSummary: true,
    showDiscountSummary: true,
    showCustomerInfo: true,
    showCashierInfo: true,
    showBarcode: true,
    isDefault: false,
  };
}

export default function ReceiptDesigner() {
  const [templates, setTemplates] = useState<ReceiptTemplate[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<ReceiptTemplate, "id">>(emptyTemplate());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get("/receipt-templates").then((r) => setTemplates(r.data));
  }, []);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function loadTemplate(t: ReceiptTemplate) {
    setSelectedId(t.id);
    const { id, ...rest } = t;
    setForm(rest);
  }

  function newTemplate() {
    setSelectedId(null);
    setForm(emptyTemplate());
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      if (selectedId) {
        const { data } = await api.put(`/receipt-templates/${selectedId}`, form);
        setTemplates((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      } else {
        const { data } = await api.post("/receipt-templates", form);
        setTemplates((prev) => [data, ...prev]);
        setSelectedId(data.id);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not save this template.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    await api.delete(`/receipt-templates/${id}`);
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    if (selectedId === id) newTemplate();
  }

  async function handleTestPrint() {
    const widthMm = form.paperSize === "CUSTOM" ? form.customWidthMm || 80 : PAPER_WIDTHS[form.paperSize];
    const html = await renderReceiptHtml(form, SAMPLE_SALE);
    printHtml({ title: "Test Receipt", bodyHtml: html, pageWidthMm: widthMm });
  }

  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-semibold">Receipt Designer</h1>
          <p className="text-slate text-sm mt-1">Customize what prints on the customer receipt</p>
        </div>
        <button onClick={newTemplate} className="btn-ghost flex items-center gap-2">
          <Plus size={16} /> New Template
        </button>
      </div>

      {error && <div className="card p-4 bg-danger-light text-danger mb-4">{error}</div>}

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-2 space-y-2">
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => loadTemplate(t)}
              className={`w-full text-left card p-3 text-xs ${selectedId === t.id ? "border-primary" : ""}`}
            >
              <div className="font-medium flex items-center gap-1.5">
                <ReceiptIcon size={12} /> {t.name}
              </div>
              <div className="text-slate mt-0.5 flex items-center gap-1">
                {t.paperSize.replace("MM_", "")}mm
                {t.isDefault && <Star size={10} className="text-accent fill-accent" />}
              </div>
            </button>
          ))}
        </div>

        <div className="col-span-5 card p-5 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Template Name</label>
            <input className="input" value={form.name} onChange={(e) => update("name", e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Paper Size</label>
              <select className="input" value={form.paperSize} onChange={(e) => update("paperSize", e.target.value as ReceiptPaperSize)}>
                <option value="MM_58">58mm Thermal</option>
                <option value="MM_80">80mm Thermal</option>
                <option value="A4">A4</option>
                <option value="CUSTOM">Custom Width</option>
              </select>
            </div>
            {form.paperSize === "CUSTOM" && (
              <div>
                <label className="block text-xs font-medium text-slate mb-1">Custom Width (mm)</label>
                <input
                  className="input"
                  type="number"
                  value={form.customWidthMm ?? ""}
                  onChange={(e) => update("customWidthMm", Number(e.target.value))}
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate mb-1">Header Text</label>
            <textarea
              className="input"
              rows={3}
              value={form.headerText ?? ""}
              onChange={(e) => update("headerText", e.target.value)}
              placeholder="Store name, address, phone..."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Footer Text</label>
            <textarea
              className="input"
              rows={2}
              value={form.footerText ?? ""}
              onChange={(e) => update("footerText", e.target.value)}
              placeholder="Thank you message, return policy..."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Logo URL (optional)</label>
            <input className="input" value={form.logoUrl ?? ""} onChange={(e) => update("logoUrl", e.target.value)} placeholder="https://..." />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            {(
              [
                ["showTaxSummary", "Tax Summary"],
                ["showDiscountSummary", "Discount Summary"],
                ["showCustomerInfo", "Customer Info"],
                ["showCashierInfo", "Cashier Info"],
                ["showBarcode", "Invoice Barcode"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form[key] as boolean} onChange={(e) => update(key, e.target.checked as any)} />
                {label}
              </label>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm pt-1 border-t border-black/5 mt-1">
            <input type="checkbox" checked={form.isDefault} onChange={(e) => update("isDefault", e.target.checked)} />
            Use as default receipt for Billing checkout
          </label>

          <div className="flex gap-2 pt-2">
            <button onClick={handleSave} disabled={saving} className="btn-primary flex-1 flex items-center justify-center gap-2">
              <Save size={16} /> {saving ? "Saving..." : "Save Template"}
            </button>
            {selectedId && (
              <button onClick={() => handleDelete(selectedId)} className="btn-ghost text-danger">
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="col-span-5 card p-6 flex flex-col items-center">
          <h2 className="font-display font-semibold self-start mb-4">Live Preview</h2>
          <div className="bg-black/[0.03] rounded-lg p-6 flex justify-center w-full">
            <ReceiptPreview form={form} />
          </div>
          <button onClick={handleTestPrint} className="btn-primary flex items-center gap-2 mt-5">
            <Printer size={16} /> Print Test Receipt
          </button>
        </div>
      </div>
    </div>
  );
}

function ReceiptPreview({ form }: { form: Omit<ReceiptTemplate, "id"> }) {
  const sale = SAMPLE_SALE;
  const widthPx = (form.paperSize === "CUSTOM" ? form.customWidthMm || 80 : PAPER_WIDTHS[form.paperSize]) * 3.2;

  return (
    <div className="bg-white shadow-card p-4 font-mono text-[11px] leading-[1.5]" style={{ width: Math.min(widthPx, 400) }}>
      {form.headerText && <div className="text-center whitespace-pre-line font-semibold mb-2">{form.headerText}</div>}
      <div className="border-t border-dashed border-ink/30 my-1" />
      <div>Invoice: {sale.invoiceNo}</div>
      <div>Date: {new Date(sale.createdAt).toLocaleString("en-PK")}</div>
      {form.showCashierInfo && <div>Cashier: {sale.cashier}</div>}
      {form.showCustomerInfo && <div>Customer: {sale.customer}</div>}
      <div className="border-t border-dashed border-ink/30 my-1" />
      {sale.items.map((item) => (
        <div key={item.name} className="flex justify-between">
          <span className="truncate pr-2">
            {item.qty} × {item.name}
          </span>
          <span>{item.lineTotal}</span>
        </div>
      ))}
      <div className="border-t border-dashed border-ink/30 my-1" />
      <div className="flex justify-between">
        <span>Subtotal</span>
        <span>{sale.subtotal}</span>
      </div>
      {form.showDiscountSummary && (
        <div className="flex justify-between">
          <span>Discount</span>
          <span>-{sale.discount}</span>
        </div>
      )}
      {form.showTaxSummary && (
        <div className="flex justify-between">
          <span>Tax</span>
          <span>{sale.tax}</span>
        </div>
      )}
      <div className="flex justify-between font-bold text-sm pt-1">
        <span>TOTAL</span>
        <span>{sale.total}</span>
      </div>
      <div className="border-t border-dashed border-ink/30 my-1" />
      {form.showBarcode && <div className="flex justify-center py-1">▐│█║▌│▌║▌│█║▌ {sale.invoiceNo}</div>}
      {form.footerText && <div className="text-center whitespace-pre-line mt-2">{form.footerText}</div>}
    </div>
  );
}
