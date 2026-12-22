// Mood colour per film (G-01, GOAL target 1): taken from the poster artwork when the film has one, otherwise from
// the generated palette that also paints the placeholder poster. Used for hero gradients, glows and accents.
import { useEffect, useState } from 'react';
import { palette } from './format';
import { posterHue } from './posterColor';

export interface Mood { accent: string; deep: string; glow: string; source: 'poster' | 'generated' }

const known = new Map<string, Mood>();

export function generatedMood(id: string): Mood {
  const [a, b] = palette(id);
  return { accent: a, deep: b, glow: a.replace(/\)$/, ' / 0.35)'), source: 'generated' };
}

const fromHue = ({ h, s }: { h: number; s: number }): Mood =>
  ({ accent: `hsl(${h} ${s}% 45%)`, deep: `hsl(${h} ${s}% 16%)`, glow: `hsl(${h} ${s}% 45% / 0.35)`, source: 'poster' });

/** The film's mood colours. Starts with the generated palette and switches once the poster has been read. */
export function useMood(id: string | undefined, posterUrl?: string | null): Mood {
  const key = id ? `${id}|${posterUrl ?? ''}` : '';
  const [mood, setMood] = useState<Mood>(() => known.get(key) ?? generatedMood(id ?? 'tbz'));
  useEffect(() => {
    if (!id) return;
    const hit = known.get(key);
    if (hit) { setMood(hit); return; }
    const fallback = generatedMood(id);
    setMood(fallback);
    if (!posterUrl) { known.set(key, fallback); return; }
    let live = true;
    posterHue(posterUrl).then((hue) => {
      const m = hue ? fromHue(hue) : fallback;
      known.set(key, m);
      if (live) setMood(m);
    });
    return () => { live = false; };
  }, [key]);
  return mood;
}
