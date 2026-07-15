import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { Response } from "express";

export interface ReportColumn {
  key: string;
  header: string;
  width?: number;
  align?: "left" | "right" | "center";
}

function csvEscape(value: unknown): string {
  const str = value == null ? "" : String(value);
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function sendCsv(res: Response, filename: string, columns: ReportColumn[], rows: Record<string, unknown>[]) {
  const header = columns.map((c) => csvEscape(c.header)).join(",");
  const lines = rows.map((row) => columns.map((c) => csvEscape(row[c.key])).join(","));
  const csv = [header, ...lines].join("\n");

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.csv"`);
  res.send("\uFEFF" + csv); // BOM so Excel opens UTF-8 (Urdu names, Rs. symbol) correctly
}

export async function sendXlsx(
  res: Response,
  filename: string,
  sheetName: string,
  columns: ReportColumn[],
  rows: Record<string, unknown>[]
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ERA MART POS";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 18 }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE4F2EC" } };

  rows.forEach((row) => sheet.addRow(row));

  columns.forEach((c, i) => {
    if (c.align) sheet.getColumn(i + 1).alignment = { horizontal: c.align };
  });

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
}

export function sendPdf(
  res: Response,
  filename: string,
  title: string,
  subtitle: string,
  columns: ReportColumn[],
  rows: Record<string, unknown>[]
) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);

  const doc = new PDFDocument({ margin: 40, size: "A4", layout: columns.length > 5 ? "landscape" : "portrait" });
  doc.pipe(res);

  doc.fontSize(16).fillColor("#0F6B4C").text(title, { align: "left" });
  doc.fontSize(9).fillColor("#5B6B66").text(subtitle);
  doc.moveDown(1);

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const colWidth = pageWidth / columns.length;
  const startX = doc.page.margins.left;
  let y = doc.y;

  function drawRow(values: string[], opts: { bold?: boolean; bg?: string } = {}) {
    if (y > doc.page.height - doc.page.margins.bottom - 20) {
      doc.addPage();
      y = doc.page.margins.top;
    }
    if (opts.bg) {
      doc.rect(startX, y - 2, pageWidth, 16).fill(opts.bg);
      doc.fillColor("#14261F");
    }
    doc.font(opts.bold ? "Helvetica-Bold" : "Helvetica").fontSize(8);
    values.forEach((v, i) => {
      doc.text(v, startX + i * colWidth, y, { width: colWidth - 4, align: columns[i]?.align || "left" });
    });
    y += 16;
  }

  drawRow(
    columns.map((c) => c.header),
    { bold: true, bg: "#E4F2EC" }
  );

  rows.forEach((row) => {
    drawRow(columns.map((c) => String(row[c.key] ?? "")));
  });

  doc.end();
}
