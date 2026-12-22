// Seat map on the web (G-03 B-014/B-015, G-10 B-017): a thin React wrapper around the plain DOM widget in
// src/web/seatmap-dom.js. React never renders the 850 seats: the widget draws them once and a tap only changes that
// seat's attributes, so a tap stays well under a frame on a slow phone. When the boot shell already drew this
// show's map (index.html, before the bundle loaded), the widget is adopted with its DOM nodes and the seats the
// customer has already tapped.
import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { useI18n } from '../lib/i18n';
import { takeBootSeatMap } from '../lib/boot';
import { createSeatMap, type SeatMapWidget } from '../web/seatmap-dom';
import type { SeatMapProps } from './SeatMapParts';

export { Legend, type SeatMapProps, type SeatState } from './SeatMapParts';

const same = (a: string[], b: Set<string>) => a.length === b.size && a.every((k) => b.has(k));

export const SeatMap = memo(function SeatMap({ layout, status, selected, highlight, onChange, onLimit, locked, max = 10, screenLabel, showId }: SeatMapProps) {
  const { t } = useI18n();
  const host = useRef<HTMLDivElement>(null);
  const widget = useRef<SeatMapWidget | null>(null);
  const latest = useRef({ onChange, onLimit, selected });
  latest.current = { onChange, onLimit, selected };
  const labels = { screenLabel, mapLabel: t('seatMap'), zoomInLabel: t('zoomIn'), zoomOutLabel: t('zoomOut') };

  useLayoutEffect(() => {
    const el = host.current!;
    const adopted = takeBootSeatMap(showId, layout.id);
    const w = adopted ?? createSeatMap(el, layout, {
      status, selected: [...selected], highlight: highlight ? [...highlight] : [], readOnly: !onChange, locked, max, showId, ...labels,
    });
    w.mount(el);
    w.setOptions({
      onToggle: (_key, keys) => latest.current.onChange?.(keys),
      onLimit: () => latest.current.onLimit?.(),
    });
    widget.current = w;
    if (adopted) {
      adopted.setLabels(labels);
      adopted.setStatus(status);
      // Seats tapped on the boot's map before the app took over become the app's selection.
      const tapped = adopted.getSelected();
      if (!same(tapped, selected)) {
        if (tapped.length && onChange) onChange(tapped);
        else adopted.setSelected([...selected]);
      }
    }
    return () => { w.destroy(); widget.current = null; };
  }, [layout]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { widget.current?.setStatus(status); }, [status]);
  useEffect(() => { widget.current?.setSelected([...selected]); }, [selected]);
  useEffect(() => { widget.current?.setHighlight(highlight ? [...highlight] : []); }, [highlight]);
  useEffect(() => { widget.current?.setOptions({ locked: !!locked, max, readOnly: !onChange }); }, [locked, max, !onChange]);
  useEffect(() => { widget.current?.setLabels(labels); }, [labels.screenLabel, labels.mapLabel, labels.zoomInLabel, labels.zoomOutLabel]);

  return <div ref={host} style={{ width: '100%' }} />;
});
