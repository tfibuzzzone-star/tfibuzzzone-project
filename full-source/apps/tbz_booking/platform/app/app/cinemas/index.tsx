import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { colors } from '@tbz/shared';
import { api, type TheatreSummary } from '../../src/lib/api';
import { useI18n } from '../../src/lib/i18n';
import { Bone, Button, Chip, ErrorState, Page, Skeleton, T, styles } from '../../src/components/ui';

type Res = { total: number; page: number; theatres: TheatreSummary[] };

export default function Cinemas() {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  const [data, setData] = useState<Res | null>(null);
  const [error, setError] = useState<unknown>(null);
  const seq = useRef(0);

  const load = (page = 0) => {
    const n = ++seq.current;
    setError(null);
    const qs = new URLSearchParams({ page: String(page), ...(q ? { q } : {}), ...(state ? { state } : {}) });
    api<Res>(`/v1/theatres?${qs}`).then((r) => {
      if (n !== seq.current) return; // ignore stale responses
      setData((prev) => (page && prev ? { ...r, theatres: [...prev.theatres, ...r.theatres] } : r));
    }).catch((e) => { if (n === seq.current) setError(e); });
  };
  useEffect(() => { const h = setTimeout(() => load(0), 200); return () => clearTimeout(h); }, [q, state]);

  return (
    <Page>
      <T size={28} weight="900">{t('findCinema')}</T>
      <TextInput testID="cinema-search" value={q} onChangeText={setQ} placeholder={t('searchCinemas')} placeholderTextColor={colors.textMuted}
        accessibilityLabel={t('searchCinemas')} autoCorrect={false}
        style={{ minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 16, fontSize: 16 }} />
      <View style={styles.row}>
        <Chip label={t('allStates')} active={!state} onPress={() => setState('')} />
        <Chip testID="state-ap" label="Andhra Pradesh" active={state === 'ap'} onPress={() => setState('ap')} />
        <Chip testID="state-ts" label="Telangana" active={state === 'ts'} onPress={() => setState('ts')} />
      </View>
      {error ? <ErrorState error={error} subject="list" actions={[{ label: t('tryAgain'), onPress: () => load(0) }, { label: t('allFilms'), onPress: () => router.replace('/') }]} /> : !data ? (
        <Skeleton testID="cinemas-skeleton">
          <Bone width={120} height={13} />
          {Array.from({ length: 6 }, (_, i) => <Bone key={i} height={70} r={14} />)}
        </Skeleton>
      ) : !data.theatres.length ? (
        <View testID="cinemas-empty" style={[styles.card, { gap: 12 }]}>
          <T weight="700">{t('noCinemas')}</T>
          <Button label={t('clearSearch')} onPress={() => { setQ(''); setState(''); }} />
        </View>
      ) : (
        <>
          <T size={13} color={colors.textMuted}>{data.total.toLocaleString('en-IN')} {t('results')}</T>
          <View style={{ gap: 10 }}>
            {data.theatres.map((c) => (
              <Pressable key={c.id} onPress={() => router.push(`/cinema/${c.id}`)} testID={`cinema-${c.id}`} accessibilityRole="link" style={({ pressed }) => [styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.85 : 1 }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T weight="700">{c.name}</T>
                    <T size={13} color={colors.textMuted}>{[c.locality, c.district, c.state].filter((v, i, a) => v && a.indexOf(v) === i).join(', ')}</T>
                  </View>
                  {c.has_shows ? <View style={{ backgroundColor: colors.success, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}><T size={11} weight="700" color={colors.bg}>{t('shows')}</T></View> : null}
                  <T color={colors.gold} weight="700">›</T>
                </Pressable>
            ))}
          </View>
          {data.theatres.length < data.total ? <Button kind="ghost" label={t('loadMore')} onPress={() => load(data.page + 1)} /> : null}
        </>
      )}
    </Page>
  );
}
