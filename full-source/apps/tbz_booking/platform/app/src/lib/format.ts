export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');
const tz = { timeZone: 'Asia/Kolkata' } as const;
export const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { ...tz, hour: 'numeric', minute: '2-digit' });
export const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { ...tz, weekday: 'short', day: 'numeric', month: 'short' });
export const dayKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA', tz);
export const runtime = (min?: number) => (min ? `${Math.floor(min / 60)}h ${min % 60}m` : '');

/** Deterministic cinematic colours for generated poster art (no third-party artwork needed). */
export function palette(seed: string): [string, string, string] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const hue = (h >>> 0) % 360;
  return [`hsl(${hue} 70% 42%)`, `hsl(${(hue + 40) % 360} 65% 18%)`, `hsl(${(hue + 200) % 360} 60% 8%)`];
}

/** Seat keys in reading order: A2 before A10. */
export const seatSort = (keys: Iterable<string>) => [...keys].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
