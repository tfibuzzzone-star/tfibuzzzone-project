// Seat map on iOS and Android (the web uses SeatMap.web.tsx, a plain DOM widget).
// B-015: each seat is a memoised cell that re-renders only when its own state changes, so a tap does not re-render
// the whole hall. B-017: the − / + buttons zoom the map up to 46 pt seats (≥ 44 × 44 touch targets); the map pans
// sideways (horizontal scroll) and with the page (vertical).
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { colors, type SeatPosition } from '@tbz/shared';
import { useI18n } from '../lib/i18n';
import { T } from './ui';
import { tierColor, type SeatMapProps, type SeatState } from './SeatMapParts';

export { Legend, type SeatMapProps, type SeatState } from './SeatMapParts';

const ZOOM_TARGET = 46;

const Seat = memo(function Seat({ p, row, st, sel, hi, size, gap, readOnly, onPress }: {
  p: SeatPosition; row: string; st: SeatState; sel: boolean; hi: boolean; size: number; gap: number; readOnly: boolean; onPress: (key: string) => void;
}) {
  const free = st === 'free';
  const bg = sel ? colors.gold : free ? tierColor[p.tier] : colors.seatTaken;
  return (
    <Pressable testID={`seat-${p.key}`} disabled={readOnly || (!free && !sel)} onPress={() => onPress(p.key)}
      accessibilityRole="checkbox" accessibilityState={{ checked: sel, disabled: !free && !sel }} aria-checked={sel}
      accessibilityLabel={`Row ${row} seat ${p.label}, ${p.tier}${free ? '' : ', taken'}`}
      style={{
        width: size, height: size, marginHorizontal: gap / 2, borderRadius: size * 0.28, borderBottomLeftRadius: size * 0.12, borderBottomRightRadius: size * 0.12,
        backgroundColor: bg, alignItems: 'center', justifyContent: 'center',
        borderWidth: hi && !sel ? 2 : p.tier === 'recliner' ? 1 : 0, borderColor: hi ? colors.goldSoft : '#7C6AA8', opacity: free || sel ? 1 : 0.55,
      }}>
      <T size={Math.max(8, size * 0.36)} weight="600" color={sel ? colors.bg : free ? colors.seatText : '#3A3E4A'}>
        {free || sel ? (p.accessible ? '♿' : p.label) : '×'}
      </T>
    </Pressable>
  );
});

export const SeatMap = memo(function SeatMap({ layout, status, selected, highlight, onChange, onLimit, locked, max = 10, screenLabel }: SeatMapProps) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const [zoom, setZoom] = useState(1);
  const widest = Math.max(...layout.rows.map((r) => r.positions.length));
  const avail = Math.min(width, 1120) - 32 - 48;
  const base = Math.max(18, Math.min(34, Math.floor(avail / widest) - 4));
  const maxZoom = Math.max(1, ZOOM_TARGET / base);
  const z = Math.min(zoom, maxZoom);
  const size = base * z;
  const gap = (base < 24 ? 3 : 4) * z;
  const mapWidth = widest * (size + gap) + 48;
  const latest = useRef({ selected, onChange, onLimit, locked, max });
  latest.current = { selected, onChange, onLimit, locked, max };
  const press = useCallback((key: string) => {
    const { selected: sel, onChange: change, onLimit: limit, locked: lock, max: most } = latest.current;
    if (!change || lock) return;
    const next = new Set(sel);
    if (next.has(key)) next.delete(key);
    else if (next.size >= most) { limit?.(); return; }
    else next.add(key);
    change([...next]);
  }, []);
  const rows = useMemo(() => layout.rows, [layout]);

  return (
    <View>
      {maxZoom > 1.01 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          {([['−', 'zoomOut', -1], ['+', 'zoomIn', 1]] as const).map(([sym, key, dir]) => (
            <Pressable key={key} testID={`map-${key === 'zoomIn' ? 'zoom-in' : 'zoom-out'}`} accessibilityRole="button" accessibilityLabel={t(key)}
              disabled={dir < 0 ? z <= 1 : z >= maxZoom} onPress={() => setZoom(Math.min(maxZoom, Math.max(1, z * (dir > 0 ? 1.6 : 1 / 1.6))))}
              style={{ width: 44, height: 44, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', opacity: (dir < 0 ? z <= 1 : z >= maxZoom) ? 0.4 : 1 }}>
              <T size={22} weight="700" color={colors.gold}>{sym}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
      <ScrollView horizontal contentContainerStyle={{ minWidth: '100%', justifyContent: 'center' }} showsHorizontalScrollIndicator>
        <View style={{ width: mapWidth, alignItems: 'center', paddingVertical: 8 }} accessibilityLabel={t('seatMap')}>
          <View style={{ width: '82%', height: 10, borderTopLeftRadius: 200, borderTopRightRadius: 200, borderTopWidth: 4, borderColor: colors.gold, shadowColor: colors.gold, shadowOpacity: 0.8, shadowRadius: 24, marginBottom: 4 }} />
          <T size={11} color={colors.textMuted} style={{ letterSpacing: 6, marginBottom: 20 }}>{screenLabel}</T>
          {rows.map((row) => (
            <View key={row.label} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: gap + 2 }}>
              <T size={11} color={colors.textMuted} style={{ width: 24, textAlign: 'center' }}>{row.label}</T>
              {row.positions.map((p, i) => p.kind !== 'seat'
                ? <View key={i} style={{ width: size * 0.9, marginHorizontal: gap / 2 }} />
                : <Seat key={p.key} p={p} row={row.label} st={status[p.key] ?? 'free'} sel={selected.has(p.key)} hi={!!highlight?.has(p.key)} size={size} gap={gap} readOnly={!onChange} onPress={press} />)}
              <T size={11} color={colors.textMuted} style={{ width: 24, textAlign: 'center' }}>{row.label}</T>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
});
