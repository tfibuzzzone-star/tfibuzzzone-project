// Native QR code: one View per row run of dark modules (no SVG library needed). Web version: QrCode.web.tsx.
import { useMemo } from 'react';
import { View } from 'react-native';
import { qrMatrix } from '../lib/qr';

const QUIET = 4; // modules of white border required around a QR code

export function QrCode({ value, size = 200, label, testID }: { value: string; size?: number; label: string; testID?: string }) {
  const rows = useMemo(() => {
    const m = qrMatrix(value);
    const out: { r: number; c: number; w: number }[][] = [];
    for (let r = 0; r < m.size; r++) {
      const runs: { r: number; c: number; w: number }[] = [];
      for (let c = 0; c < m.size; c++) {
        if (!m.dark(r, c)) continue;
        const last = runs[runs.length - 1];
        if (last && last.c + last.w === c) last.w++; else runs.push({ r, c, w: 1 });
      }
      out.push(runs);
    }
    return { size: m.size, out };
  }, [value]);
  const unit = size / (rows.size + QUIET * 2);
  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={label}
      style={{ width: size, height: size, backgroundColor: '#FFFFFF', borderRadius: 8 }}>
      {rows.out.flat().map(({ r, c, w }) => (
        <View key={`${r}-${c}`} style={{ position: 'absolute', backgroundColor: '#000000', left: (c + QUIET) * unit, top: (r + QUIET) * unit, width: w * unit + 0.5, height: unit + 0.5 }} />
      ))}
    </View>
  );
}
