import JsBarcode from "jsbarcode";
import QRCode from "qrcode";

export function barcodeDataUrl(value: string, opts?: { height?: number; width?: number; fontSize?: number }): string {
  const canvas = document.createElement("canvas");
  try {
    JsBarcode(canvas, value, {
      format: "CODE128",
      height: opts?.height ?? 30,
      width: opts?.width ?? 1.4,
      fontSize: opts?.fontSize ?? 10,
      margin: 0,
      background: "#ffffff",
    });
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}

export async function qrDataUrl(value: string, size = 80): Promise<string> {
  try {
    return await QRCode.toDataURL(value, { width: size, margin: 0 });
  } catch {
    return "";
  }
}

/**
 * Opens a dedicated print window sized to the given page (in millimeters), writes the
 * supplied HTML fragment into it, and triggers the OS print dialog. Works in a regular
 * browser and inside Electron (which uses the same Chromium print pipeline, including
 * any thermal/label printer already installed as a system printer with its own driver).
 */
export function printHtml(options: { title: string; bodyHtml: string; pageWidthMm: number; pageHeightMm?: number }) {
  const { title, bodyHtml, pageWidthMm, pageHeightMm } = options;
  const win = window.open("", "_blank", "width=500,height=700");
  if (!win) {
    alert("Please allow pop-ups for this app to enable printing.");
    return;
  }

  const pageSize = pageHeightMm ? `${pageWidthMm}mm ${pageHeightMm}mm` : `${pageWidthMm}mm auto`;

  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        <style>
          @page { size: ${pageSize}; margin: 0; }
          * { box-sizing: border-box; }
          body { margin: 0; font-family: 'Courier New', monospace; color: #14261F; }
          .sheet { width: ${pageWidthMm}mm; ${pageHeightMm ? `height: ${pageHeightMm}mm;` : ""} padding: 2mm; overflow: hidden; }
        </style>
      </head>
      <body>
        <div class="sheet">${bodyHtml}</div>
        <script>
          window.onload = function () {
            window.print();
            window.onafterprint = function () { window.close(); };
          };
        </script>
      </body>
    </html>
  `);
  win.document.close();
}
