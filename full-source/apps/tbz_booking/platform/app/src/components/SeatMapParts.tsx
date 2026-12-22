// Pieces shared by the seat map on the web (SeatMap.web.tsx, plain DOM) and on iOS/Android (SeatMap.tsx).
import { View } from 'react-native';
import { colors, type Layout } from '@tbz/shared';
import { T } from './ui';

export type SeatState = 'free' | 'held' | 'booked' | 'blocked';
export const tierColor = { classic: colors.seatFree, premium: '#33405E', recliner: '#3E3354' } as const;

export interface SeatMapProps {
  layout: Layout;
  status: Record<string, SeatState>;
  selected: Set<string>;
  highlight?: Set<string>;
  /** The customer changed the selection (all selected keys). Without it the map is read-only. */
  onChange?: (keys: string[]) => void;
  /** A tap would go over `max` seats. */
  onLimit?: () => void;
  /** Taps are ignored (e.g. while the seats are being held). */
  locked?: boolean;
  max?: number;
  screenLabel: string;
  /** The show this map belongs to (lets the web map adopt the boot shell's map, see src/lib/boot.ts). */
  showId?: string;
}

export function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center' }}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: i.color }} />
          <T size={12} color={colors.textMuted}>{i.label}</T>
        </View>
      ))}
    </View>
  );
}
