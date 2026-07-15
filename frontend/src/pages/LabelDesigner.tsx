import { useEffect, useState } from "react";
import { Plus, Printer, Save, Trash2, Tag } from "lucide-react";
import { api } from "@/api/client";
import { LabelField, LabelFieldKey, LabelPaperType, LabelTemplate, Product } from "@/types";
import Barcode from "@/components/Barcode";
import QrCode from "@/components/QrCode";
import { barcodeDataUrl, qrDataUrl, printHtml } from "@/utils/print";

const FIELD_LABELS: Record<LabelFieldKey, string> = {
  productName: "Product Name",
  sku: "SKU",
  barcode: "Barcode",
  qr: "QR Code",
  sellingPrice: "Selling Price",
  wholesalePrice: "Wholesale Price",
  companyLogo: "Company Logo",
  batchNumber: "Batch Number",
  expiryDate: "Expiry Date",
  manufacturingDate: "Manufacturing Date",
  customText: "Custom Text",
};

const ALL_KEYS: LabelFieldKey[] = [
  "productName",
  "sellingPrice",
  "wholesalePrice",
  "sku",
  "barcode",
  "qr",
  "batchNumber",
  "expiryDate",
  "manufacturingDate",
  "customText",
];

function defaultFields(): LabelField[] {
  return ALL_KEYS.map((key, i) => ({
    key,
    enabled: key === "productName" || key === "sellingPrice" || key === "barcode",
    x: 2,
    y: 2 + i * 5,
    fontSize: key === "sellingPrice" ? 10 : 8,
    bold: key === "productName" || key === "sellingPrice",
    align: "left" as const,
    rotation: 0,
    customValue: key === "customText" ? "Made in Pakistan" : undefined,
  }));
}

const PX_PER_MM = 4; // on-screen preview scale factor; print output uses true mm

function fieldValue(key: LabelFieldKey, product: Product | null, field: LabelField): string {
  if (!product) return `[${FIELD_LABELS[key]}]`;
  switch (key) {
    case "productName":
      return product.name;
    case "sku":
      return product.sku;
    case "sellingPrice":
      return `Rs. ${product.sellingPrice.toFixed(0)}`;
    case "wholesalePrice":
      return product.wholesalePrice ? `Rs. ${product.wholesalePrice.toFixed(0)}` : "—";
    case "batchNumber":
      return "BATCH-0001";
    case "expiryDate":
      return "—";
    case "manufacturingDate":
      return "—";
    case "customText":
      return field.customValue || "";
    default:
      return "";
  }
}

export default function LabelDesigner() {
  const [templates, setTemplates] = useState<LabelTemplate[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [previewProductId, setPreviewProductId] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("New Label Template");
  const [paperType, setPaperType] = useState<LabelPaperType>("THERMAL_ROLL");
  const [widthMm, setWidthMm] = useState(40);
  const [heightMm, setHeightMm] = useState(25);
  const [fields, setFields] = useState<LabelField[]>(defaultFields());
  const [copies, setCopies] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get("/label-templates").then((r) => setTemplates(r.data));
    api.get("/products", { params: { pageSize: 50 } }).then((r) => {
      setProducts(r.data.items);
      if (r.data.items[0]) setPreviewProductId(r.data.items[0].id);
    });
  }, []);

  const previewProduct = products.find((p) => p.id === previewProductId) || null;

  function loadTemplate(t: LabelTemplate) {
    setSelectedId(t.id);
    setName(t.name);
    setPaperType(t.paperType);
    setWidthMm(t.widthMm);
    setHeightMm(t.heightMm);
    setFields(t.fields);
  }

  function newTemplate() {
    setSelectedId(null);
    setName("New Label Template");
    setPaperType("THERMAL_ROLL");
    setWidthMm(40);
    setHeightMm(25);
    setFields(defaultFields());
  }

  function updateField(key: LabelFieldKey, patch: Partial<LabelField>) {
    setFields((prev) => prev.map((f) => (f.key === key ? { ...f, ...patch } : f)));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const payload = { name, paperType, widthMm, heightMm, fields };
      if (selectedId) {
        const { data } = await api.put(`/label-templates/${selectedId}`, payload);
        setTemplates((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      } else {
        const { data } = await api.post("/label-templates", payload);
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
    await api.delete(`/label-templates/${id}`);
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    if (selectedId === id) newTemplate();
  }

  async function handlePrint() {
    const enabledFields = fields.filter((f) => f.enabled);
    const labelsHtml: string[] = [];

    for (let i = 0; i < copies; i++) {
      const fieldHtml = await Promise.all(
        enabledFields.map(async (f) => {
          const value = fieldValue(f.key, previewProduct, f);
          const base = `position:absolute; left:${f.x}mm; top:${f.y}mm; font-size:${f.fontSize}px; font-weight:${
            f.bold ? 700 : 400
          }; text-align:${f.align}; transform: rotate(${f.rotation}deg); white-space:nowrap;`;

          if (f.key === "barcode") {
            const src = barcodeDataUrl(previewProduct?.barcode || previewProduct?.sku || "0000000000000", {
              height: f.fontSize * 3,
              fontSize: f.fontSize,
            });
            return `<img src="${src}" style="${base} height:${f.fontSize * 3 + 12}px;" />`;
          }
          if (f.key === "qr") {
            const src = await qrDataUrl(previewProduct?.barcode || previewProduct?.sku || "", f.fontSize * 6);
            return `<img src="${src}" style="${base} width:${f.fontSize * 6}px; height:${f.fontSize * 6}px;" />`;
          }
          return `<div style="${base}">${value}</div>`;
        })
      );

      labelsHtml.push(
        `<div style="position:relative; width:${widthMm}mm; height:${heightMm}mm; overflow:hidden; ${
          i > 0 ? "margin-top:1mm;" : ""
        }">${fieldHtml.join("")}</div>`
      );
    }

    printHtml({
      title: `Labels - ${name}`,
      bodyHtml: labelsHtml.join(""),
      pageWidthMm: widthMm,
      pageHeightMm: paperType === "A4_SHEET" ? undefined : heightMm * copies + (copies - 1),
    });
  }

  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-semibold">Label Designer</h1>
          <p className="text-slate text-sm mt-1">Design barcode & sticker labels for thermal, sticker, or A4 printers</p>
        </div>
        <button onClick={newTemplate} className="btn-ghost flex items-center gap-2">
          <Plus size={16} /> New Template
        </button>
      </div>

      {error && <div className="card p-4 bg-danger-light text-danger mb-4">{error}</div>}

      <div className="grid grid-cols-12 gap-6">
        {/* Template list */}
        <div className="col-span-2 space-y-2">
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => loadTemplate(t)}
              className={`w-full text-left card p-3 text-xs ${selectedId === t.id ? "border-primary" : ""}`}
            >
              <div className="font-medium flex items-center gap-1.5">
                <Tag size={12} /> {t.name}
              </div>
              <div className="text-slate mt-0.5">
                {t.widthMm}×{t.heightMm}mm
              </div>
            </button>
          ))}
        </div>

        {/* Settings */}
        <div className="col-span-4 card p-5 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Template Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate mb-1">Paper Type</label>
            <select className="input" value={paperType} onChange={(e) => setPaperType(e.target.value as LabelPaperType)}>
              <option value="THERMAL_ROLL">Thermal Roll</option>
              <option value="STICKER_SHEET">Sticker Sheet</option>
              <option value="A4_SHEET">A4 Sheet</option>
              <option value="CONTINUOUS">Continuous Roll</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Width (mm)</label>
              <input className="input" type="number" value={widthMm} onChange={(e) => setWidthMm(Number(e.target.value))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">Height (mm)</label>
              <input className="input" type="number" value={heightMm} onChange={(e) => setHeightMm(Number(e.target.value))} />
            </div>
          </div>

          <div className="pt-2">
            <label className="block text-xs font-medium text-slate mb-2">Fields</label>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {fields.map((f) => (
                <div key={f.key} className="border border-black/5 rounded-lg p-2.5">
                  <label className="flex items-center gap-2 text-sm font-medium mb-1.5">
                    <input type="checkbox" checked={f.enabled} onChange={(e) => updateField(f.key, { enabled: e.target.checked })} />
                    {FIELD_LABELS[f.key]}
                  </label>
                  {f.enabled && (
                    <div className="grid grid-cols-4 gap-1.5 text-xs">
                      <input
                        className="input py-1 text-xs"
                        type="number"
                        title="X (mm)"
                        value={f.x}
                        onChange={(e) => updateField(f.key, { x: Number(e.target.value) })}
                      />
                      <input
                        className="input py-1 text-xs"
                        type="number"
                        title="Y (mm)"
                        value={f.y}
                        onChange={(e) => updateField(f.key, { y: Number(e.target.value) })}
                      />
                      <input
                        className="input py-1 text-xs"
                        type="number"
                        title="Font size"
                        value={f.fontSize}
                        onChange={(e) => updateField(f.key, { fontSize: Number(e.target.value) })}
                      />
                      <select
                        className="input py-1 text-xs"
                        value={f.align}
                        onChange={(e) => updateField(f.key, { align: e.target.value as LabelField["align"] })}
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                      {f.key === "customText" && (
                        <input
                          className="input py-1 text-xs col-span-4"
                          placeholder="Custom text..."
                          value={f.customValue || ""}
                          onChange={(e) => updateField(f.key, { customValue: e.target.value })}
                        />
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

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

        {/* Live preview */}
        <div className="col-span-6 card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-semibold">Live Preview</h2>
            <select className="input w-56 text-sm" value={previewProductId} onChange={(e) => setPreviewProductId(e.target.value)}>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-black/[0.03] rounded-lg p-8 flex items-center justify-center min-h-[200px]">
            <div
              className="relative bg-white shadow-card"
              style={{ width: widthMm * PX_PER_MM, height: heightMm * PX_PER_MM }}
            >
              {fields
                .filter((f) => f.enabled)
                .map((f) => {
                  const style: React.CSSProperties = {
                    position: "absolute",
                    left: f.x * PX_PER_MM,
                    top: f.y * PX_PER_MM,
                    fontSize: f.fontSize,
                    fontWeight: f.bold ? 700 : 400,
                    textAlign: f.align,
                    transform: `rotate(${f.rotation}deg)`,
                    whiteSpace: "nowrap",
                  };
                  if (f.key === "barcode") {
                    return (
                      <div key={f.key} style={style}>
                        <Barcode value={previewProduct?.barcode || previewProduct?.sku || "0000000000000"} height={f.fontSize * 3} fontSize={f.fontSize} />
                      </div>
                    );
                  }
                  if (f.key === "qr") {
                    return (
                      <div key={f.key} style={style}>
                        <QrCode value={previewProduct?.barcode || previewProduct?.sku || ""} sizePx={f.fontSize * 6} />
                      </div>
                    );
                  }
                  return (
                    <div key={f.key} style={style}>
                      {fieldValue(f.key, previewProduct, f)}
                    </div>
                  );
                })}
            </div>
          </div>

          <div className="flex items-center justify-between mt-5">
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate">Copies</label>
              <input
                type="number"
                min={1}
                className="input w-20 py-1.5"
                value={copies}
                onChange={(e) => setCopies(Math.max(1, Number(e.target.value)))}
              />
            </div>
            <button onClick={handlePrint} className="btn-primary flex items-center gap-2">
              <Printer size={16} /> Print Labels
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
