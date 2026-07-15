import { useEffect, useRef } from "react";
import QRCode from "qrcode";

export default function QrCode({ value, sizePx = 60 }: { value: string; sizePx?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!ref.current || !value) return;
    QRCode.toCanvas(ref.current, value, { width: sizePx, margin: 0 }).catch(() => {
      // Ignore render errors for empty/placeholder values while editing in the designer
    });
  }, [value, sizePx]);

  return <canvas ref={ref} width={sizePx} height={sizePx} />;
}
