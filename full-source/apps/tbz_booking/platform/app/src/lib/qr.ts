// QR code for a ticket, built with the MIT-licensed `qrcode` package (core encoder only: no canvas, no Node APIs),
// so the same matrix renders on web (SVG) and native (Views).
import { create } from 'qrcode/lib/core/qrcode';

export interface QrMatrix { size: number; dark: (row: number, col: number) => boolean }

export function qrMatrix(text: string): QrMatrix {
  const { modules } = create(text, { errorCorrectionLevel: 'M' });
  return { size: modules.size, dark: (r, c) => !!modules.get(r, c) };
}

/** SVG path data: one 1×1 square per dark module, in module units (add the quiet zone in the viewBox). */
export function qrPath(m: QrMatrix): string {
  let d = '';
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) if (m.dark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  }
  return d;
}
