import { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, FileJson } from "lucide-react";
import { api } from "@/api/client";
import { Branch } from "@/types";

type ReportType = "sales" | "stock" | "tax";

interface ReportColumn {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
}

interface ReportData {
  title: string;
  subtitle: string;
  columns: ReportColumn[];
  rows: Record<string, unknown>[];
}

const REPORT_TABS: { key: ReportType; label: string }[] = [
  { key: "sales", label: "Sales Report" },
  { key: "stock", label: "Stock Report" },
  { key: "tax", label: "Tax Report" },
];

function defaultDate(daysAgo: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export default function Reports() {
  const [reportType, setReportType] = useState<ReportType>("sales");
  const [from, setFrom] = useState(defaultDate(30));
  const [to, setTo] = useState(defaultDate(0));
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);

  useEffect(() => {
    api.get("/branches").then((r) => setBranches(r.data));
  }, []);

  async function loadReport() {
    setLoading(true);
    try {
      const { data } = await api.get(`/reports/${reportType}`, {
        params: {
          from: reportType !== "stock" ? from : undefined,
          to: reportType !== "stock" ? to : undefined,
          branchId: branchId || undefined,
          lowStockOnly: reportType === "stock" ? lowStockOnly : undefined,
        },
      });
      setData(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportType]);

  async function handleExport(format: "csv" | "xlsx" | "pdf") {
    setExporting(format);
    try {
      const response = await api.get(`/reports/${reportType}`, {
        params: {
          from: reportType !== "stock" ? from : undefined,
          to: reportType !== "stock" ? to : undefined,
          branchId: branchId || undefined,
          lowStockOnly: reportType === "stock" ? lowStockOnly : undefined,
          format,
        },
        responseType: "blob",
      });
      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${reportType}-report.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="p-8 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-2xl font-display font-semibold">Reports</h1>
        <p className="text-slate text-sm mt-1">Sales, stock, and tax reports — export to Excel, CSV, or PDF</p>
      </div>

      <div className="flex gap-2 mb-5">
        {REPORT_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setReportType(t.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              reportType === t.key ? "bg-primary text-white" : "bg-white border border-black/10 text-slate hover:bg-black/5"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="card p-4 mb-5 flex flex-wrap items-end gap-3">
        {reportType !== "stock" && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">From</label>
              <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate mb-1">To</label>
              <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </>
        )}
        <div>
          <label className="block text-xs font-medium text-slate mb-1">Branch</label>
          <select className="input" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        {reportType === "stock" && (
          <label className="flex items-center gap-2 text-sm text-slate pb-2.5">
            <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
            Low/out of stock only
          </label>
        )}
        <button onClick={loadReport} className="btn-primary">
          {loading ? "Loading..." : "Run Report"}
        </button>

        <div className="ml-auto flex gap-2">
          <button onClick={() => handleExport("csv")} disabled={!!exporting} className="btn-ghost border border-black/10 flex items-center gap-1.5 text-sm">
            <FileJson size={15} /> {exporting === "csv" ? "..." : "CSV"}
          </button>
          <button onClick={() => handleExport("xlsx")} disabled={!!exporting} className="btn-ghost border border-black/10 flex items-center gap-1.5 text-sm">
            <FileSpreadsheet size={15} /> {exporting === "xlsx" ? "..." : "Excel"}
          </button>
          <button onClick={() => handleExport("pdf")} disabled={!!exporting} className="btn-ghost border border-black/10 flex items-center gap-1.5 text-sm">
            <FileText size={15} /> {exporting === "pdf" ? "..." : "PDF"}
          </button>
        </div>
      </div>

      {data && (
        <div className="card overflow-hidden">
          <div className="px-5 py-3 border-b border-black/5">
            <h2 className="font-display font-semibold">{data.title}</h2>
            <p className="text-xs text-slate mt-0.5">{data.subtitle}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate uppercase tracking-wide bg-black/[0.02]">
                  {data.columns.map((c) => (
                    <th key={c.key} className={`px-4 py-2.5 font-medium whitespace-nowrap ${c.align === "right" ? "text-right" : ""}`}>
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, i) => (
                  <tr key={i} className="border-t border-black/5">
                    {data.columns.map((c) => (
                      <td key={c.key} className={`px-4 py-2.5 whitespace-nowrap ${c.align === "right" ? "text-right" : ""}`}>
                        {String(row[c.key] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
                {data.rows.length === 0 && (
                  <tr>
                    <td colSpan={data.columns.length} className="px-4 py-8 text-center text-slate">
                      No data for this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!data && !loading && (
        <div className="card p-10 text-center text-slate flex flex-col items-center gap-2">
          <Download size={24} className="opacity-40" />
          Run a report to see results here.
        </div>
      )}
    </div>
  );
}
