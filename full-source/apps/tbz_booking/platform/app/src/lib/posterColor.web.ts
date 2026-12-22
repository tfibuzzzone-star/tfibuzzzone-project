// Web: the dominant colourful hue of a poster, read from a 24 × 36 downscaled copy on a canvas.
// Needs the image host to allow CORS (crossOrigin="anonymous"); otherwise the canvas is tainted and this returns null.
export function posterHue(url: string): Promise<{ h: number; s: number } | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const w = 24, h = 36;
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        // Hue histogram weighted by saturation × mid-lightness, so black backgrounds and white titles do not win.
        const bins = new Array(36).fill(0), sat = new Array(36).fill(0);
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
          const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
          if (d < 0.08) continue;
          const s = d / (1 - Math.abs(2 * l - 1));
          let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
          hue = (hue * 60 + 360) % 360;
          const weight = s * (1 - Math.abs(2 * l - 1));
          bins[Math.floor(hue / 10)] += weight; sat[Math.floor(hue / 10)] += s * weight;
        }
        let best = -1, bestW = 0;
        bins.forEach((v, i) => { if (v > bestW) { bestW = v; best = i; } });
        resolve(best < 0 ? null : { h: best * 10 + 5, s: Math.round(Math.min(0.8, Math.max(0.35, sat[best] / bestW)) * 100) });
      } catch { resolve(null); }
    };
    img.src = url;
  });
}
