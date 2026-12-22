import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { colors } from '@tbz/shared';
import { cachedApi, invalidate, prefetch } from '../../src/lib/api';
import { useI18n } from '../../src/lib/i18n';
import { day, dayKey, time } from '../../src/lib/format';
import { Button, Chip, ErrorState, Loading, Page, T, styles } from '../../src/components/ui';

interface Theatre {
  id: string; name: string; address?: string; locality: string; district: string; state: string; demo: boolean; status_note?: string;
  sources: { label: string; url: string; checked?: string }[];
  screens: { id: string; name: string; reported_capacity: number | null; layout: { id: string; illustrative: boolean; capacity: number } | null }[];
  shows: { id: string; starts_at: string; title: string; screen: string; format: string; certificate?: string }[];
}

export default function CinemaPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const [c, setC] = useState<Theatre | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [showSources, setShowSources] = useState(false);
  const load = () => { setError(null); cachedApi<Theatre>(`/v1/theatres/${id}`).then(setC).catch(setError); };
  useEffect(load, [id]);

  const days = useMemo(() => {
    const m = new Map<string, Theatre['shows']>();
    for (const s of c?.shows ?? []) m.set(dayKey(s.starts_at), [...(m.get(dayKey(s.starts_at)) ?? []), s]);
    return [...m.values()];
  }, [c]);

  if (error) {
    return (
      <Page>
        <ErrorState error={error} subject="cinema" actions={[
          ...((error as any)?.status === 404 ? [] : [{ label: t('tryAgain'), onPress: () => { invalidate(`/v1/theatres/${id}`); load(); } }]),
          { label: t('findCinema'), onPress: () => router.replace('/cinemas') },
          { label: t('allFilms'), onPress: () => router.replace('/') },
        ]} />
      </Page>
    );
  }
  if (!c) return <Page><Loading /></Page>;
  return (
    <Page>
      <View style={{ gap: 4 }}>
        <T size={30} weight="900">{c.name}</T>
        <T color={colors.textMuted}>{[c.address, c.locality, c.district, c.state].filter((v, i, a) => v && a.indexOf(v) === i).join(', ')}</T>
      </View>

      <T size={20} weight="800">{t('shows')}</T>
      {days.length === 0 ? <T testID="shows-empty" color={colors.textMuted}>{t('noShows')}</T> : days.map((list) => (
        <View key={list[0].starts_at} style={[styles.card, { gap: 10 }]}>
          <T weight="700" color={colors.goldSoft}>{day(list[0].starts_at)}</T>
          <View style={styles.row}>
            {list.map((s) => <Chip key={s.id} testID={`show-${s.id}`} label={time(s.starts_at)} sub={s.title} onHover={() => prefetch(`/v1/shows/${s.id}`)} onPress={() => router.push(`/show/${s.id}`)} />)}
          </View>
        </View>
      ))}

      <T size={20} weight="800">{t('screens')}</T>
      <View style={{ gap: 10 }}>
        {c.screens.map((s) => (
          <View key={s.id} style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <View style={{ flex: 1 }}>
              <T weight="700">{s.name}</T>
              <T size={13} color={colors.textMuted}>{s.layout ? `${s.layout.capacity} seats${s.layout.illustrative ? ' · illustrative' : ''}` : ''}</T>
            </View>
            {s.layout ? <Button testID={`seatmap-${s.id}`} kind="ghost" label={t('seatMap')} onPress={() => router.push({ pathname: '/seats/[id]', params: { id: s.layout!.id, name: `${c.name} · ${s.name}` } })} /> : null}
          </View>
        ))}
      </View>

      {c.sources.length ? (
        <View style={{ gap: 6 }}>
          <Pressable accessibilityRole="button" onPress={() => setShowSources(!showSources)}><T size={13} color={colors.textMuted}>{t('sources')} {showSources ? '▴' : '▾'}</T></Pressable>
          {showSources ? (
            <View style={{ gap: 4 }}>
              {c.status_note ? <T size={12} color={colors.textMuted}>{c.status_note}</T> : null}
              {c.sources.map((s) => <T key={s.url} size={12} color={colors.textMuted} style={{ textDecorationLine: 'underline' }} onPress={() => Linking.openURL(s.url)}>{s.label}{s.checked ? ` (checked ${s.checked})` : ''}</T>)}
            </View>
          ) : null}
        </View>
      ) : null}
    </Page>
  );
}
