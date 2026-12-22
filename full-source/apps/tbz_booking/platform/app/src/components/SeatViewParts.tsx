// Shared pieces of the 3D view from a seat (web: SeatView.web.tsx, native fallback: SeatView.tsx).
import { View } from 'react-native';
import { colors } from '@tbz/shared';
import type { SeatFacts } from '@tbz/seatview';
import type { Layout } from '@tbz/shared';
import type { SeatState } from './SeatMap';
import type { HallRef } from '../lib/halls';
import { useI18n } from '../lib/i18n';
import { T } from './ui';

export interface SeatViewProps {
  visible: boolean;
  onClose: () => void;
  layout: Layout;
  /** The customer's selected seats, in display order. The first one opens. */
  keys: string[];
  status: Record<string, SeatState>;
  title: string;
  titleTe?: string | null;
  trailerUrl?: string | null;
  cinemaName?: string;
  screenName?: string;
  seatPrices?: Readonly<Record<string, number>>;
  onBookSeat?: (key: string) => void;
  /** Captured hall for this screen (Real Hall view); the drawn 3D view is used without one or when it fails. */
  hall?: HallRef | null;
  /** performance.now() of the tap that opened the view (Real Hall stage timings). */
  openedAt?: number;
}

export function FactsCard({ facts, testID }: { facts: SeatFacts; testID?: string }) {
  const { t } = useI18n();
  const o = facts.obstruction;
  const heads = !o.headsInFront ? t('no') : `${t('yes')} · ${o.blocked > 0.02 ? t('blocksPicture') : t('belowPicture')}`;
  const ideal = facts.fill >= 30 && facts.fill <= 50;
  return (
    <View testID={testID} style={{ backgroundColor: 'rgba(7,8,12,0.78)', borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, gap: 2, maxWidth: 300 }}>
      <T size={15} weight="800" color={colors.goldSoft}>{t('row')} {facts.row} · {t('seat')} {facts.seat}</T>
      <T size={13}>{facts.distance.toFixed(1)} m {t('toScreen')}</T>
      <T size={13}>{t('viewAngle')} {Math.round(facts.fill)}° <T size={12} color={ideal ? colors.success : colors.textMuted}>({t('idealRange')})</T></T>
      <T size={13}>{t('headsInFront')}: <T size={13} weight="700" color={o.headsInFront ? colors.warning : colors.success}>{heads}</T></T>
    </View>
  );
}
