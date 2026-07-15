import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

export default function Barcode({
  value,
  height = 30,
  widthPx = 1.4,
  fontSize = 10,
  displayValue = true,
}: {
  value: string;
  height?: number;
  widthPx?: number;
  fontSize?: number;
  displayValue?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, value, {
        format: "CODE128",
        height,
        width: widthPx,
        fontSize,
        displayValue,
        margin: 0,
        background: "transparent",
      });
    } catch {
      // Invalid barcode value (e.g. empty/placeholder while editing) — fail silently in the designer
    }
  }, [value, height, widthPx, fontSize, displayValue]);

  return <svg ref={ref} />;
}
