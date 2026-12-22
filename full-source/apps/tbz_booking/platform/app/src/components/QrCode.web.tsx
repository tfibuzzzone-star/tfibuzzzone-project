// Web QR code: an inline SVG (sharp at any zoom, prints well). Native version: QrCode.tsx.
import { useMemo } from 'react';
import { qrMatrix, qrPath } from '../lib/qr';

const QUIET = 4; // modules of white border required around a QR code

export function QrCode({ value, size = 200, label, testID }: { value: string; size?: number; label: string; testID?: string }) {
  const { n, d } = useMemo(() => { const m = qrMatrix(value); return { n: m.size + QUIET * 2, d: qrPath(m) }; }, [value]);
  return (
    <svg data-testid={testID} data-qr-value={value} role="img" aria-label={label} width={size} height={size}
      viewBox={`${-QUIET} ${-QUIET} ${n} ${n}`} shapeRendering="crispEdges" style={{ display: 'block', borderRadius: 8 }}>
      <rect x={-QUIET} y={-QUIET} width={n} height={n} fill="#FFFFFF" />
      <path d={d} fill="#000000" />
    </svg>
  );
}
