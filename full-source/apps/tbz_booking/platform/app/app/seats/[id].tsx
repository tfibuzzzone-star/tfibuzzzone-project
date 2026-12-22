import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { bestSeats, colors, type Layout } from '@tbz/shared';
import { api } from '../../src/lib/api';
import { useI18n } from '../../src/lib/i18n';
import { Legend, SeatMap } from '../../src/components/SeatMap';
import { Chip, ErrorState, Loading, Page, T, styles } from '../../src/components/ui';

/** Seat map preview for a screen without listed shows (the fix for directory theatres). */
export default function SeatPreview() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { t } = useI18n();
  const [layout, setLayout] = useState<Layout | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [count, setCount] = useState(2);
  const load = () => { setError(null); api<Layout>(`/v1/layouts/${id}`).then(setLayout).catch(setError); };
  useEffect(load, [id]);
  const pick = useMemo(() => (layout ? bestSeats(layout, () => true, count, 1)[0] : undefined), [layout, count]);

  if (error) {
    return (
      <Page>
        <ErrorState error={error} subject="layout" actions={[
          ...((error as any)?.status === 404 ? [] : [{ label: t('tryAgain'), onPress: load }]),
          { label: t('findCinema'), onPress: () => router.replace('/cinemas') },
        ]} />
      </Page>
    );
  }
  if (!layout) return <Page><Loading /></Page>;
  return (
    <Page>
      <T size={24} weight="900">{name ?? t('seatMap')}</T>
      {layout.illustrative ? <T size={13} color={colors.warning}>{t('illustrative')}</T> : null}
      <T size={13} color={colors.textMuted}>{t('noShows')}</T>
      <View style={styles.row}>
        <T size={14} color={colors.textMuted}>{t('bestForMe')}:</T>
        {[1, 2, 3, 4, 5, 6].map((n) => <Chip key={n} label={String(n)} active={n === count} onPress={() => setCount(n)} />)}
      </View>
      <SeatMap layout={layout} status={{}} selected={new Set()} highlight={new Set(pick?.keys)} screenLabel={t('screen')} />
      {pick ? <T size={13} color={colors.goldSoft} style={{ textAlign: 'center' }}>{pick.keys.join(', ')} · {t('viewAngle')} {pick.viewAngle}°</T> : null}
      <Legend items={[{ color: colors.seatFree, label: 'Classic' }, { color: '#33405E', label: 'Premium' }, { color: '#3E3354', label: 'Recliner' }]} />
    </Page>
  );
}
