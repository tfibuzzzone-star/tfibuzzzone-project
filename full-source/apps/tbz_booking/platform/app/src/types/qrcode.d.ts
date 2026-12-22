// Types for the part of `qrcode` (1.5.4) the app uses: the core encoder.
declare module 'qrcode/lib/core/qrcode' {
  export function create(text: string, options?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): {
    modules: { size: number; get(row: number, col: number): number | boolean };
    version: number;
  };
}
