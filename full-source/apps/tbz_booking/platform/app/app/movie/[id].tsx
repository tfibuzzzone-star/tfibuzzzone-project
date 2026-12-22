import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { bootHandOver } from '../../src/lib/boot';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '@tbz/shared';
import { cachedApi, invalidate, peek, prefetch, type Movie, type MovieShow } from '../../src/lib/api';
import { useI18n } from '../../src/lib/i18n';
import { useMood } from '../../src/lib/mood';
import { day, dayKey, runtime, time } from '../../src/lib/format';
import { Poster } from '../../src/components/Poster';
import { Bone, Button, Chip, DemoBanner, ErrorState, Page, Skeleton, T, styles } from '../../src/components/ui';

type Detail = Movie & { shows: MovieShow[] };

function ShowsSkeleton() {
  return (
    <Skeleton testID="shows-skeleton">
      <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2, 3].map((i) => <Bone key={i} width={96} height={44} r={12} />)}</View>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.card, { gap: 12 }]}>
          <Bone width="50%" height={18} />
          <Bone width="35%" height={12} />
          <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map((j) => <Bone key={j} width={84} height={52} r={12} />)}</View>
        </View>
      ))}
    </Skeleton>
  );
}

export default function MoviePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
  const { width } = useWindowDimensions();
  const path = `/v1/movies/${id}`;
  // The film's card data is usually already here from the home list, so the header paints on the first frame.
  const listed = peek<{ movies: Movie[] }>('/v1/movies')?.movies.find((m) => m.id === id);
  const [movie, setMovie] = useState<Detail | null>(() => peek<Detail>(path) ?? null);
  const [error, setError] = useState<unknown>(null);
  const [date, setDate] = useState('');
  const load = () => { setError(null); cachedApi<Detail>(path).then(setMovie).catch(setError); };
  useEffect(load, [id]);
  // The app has drawn the film (or the error): remove the boot shell's overlay (src/lib/boot.ts).
  useLayoutEffect(() => bootHandOver(!!movie || !!error), [movie, error]);
  const head: Movie | undefined = movie ?? listed;
  const mood = useMood(head?.id ?? String(id), head?.poster_url);

  const upcoming = useMemo(() => {
    const now = Date.now() - 15 * 60_000;
    return (movie?.shows ?? []).filter((s) => new Date(s.starts_at).getTime() > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  }, [movie]);
  const dates = useMemo(() => [...new Set(upcoming.map((s) => dayKey(s.starts_at)))], [upcoming]);
  const active = date && dates.includes(date) ? date : dates[0];
  const byTheatre = useMemo(() => {
    const map = new Map<string, MovieShow[]>();
    for (const s of upcoming) if (dayKey(s.starts_at) === active) map.set(s.theatre_id, [...(map.get(s.theatre_id) ?? []), s]);
    return [...map.values()]; // theatres in order of their earliest show: the nearest show is always first
  }, [upcoming, active]);
  // Prefetch the seat map of the nearest show (the most likely next tap).
  useEffect(() => { const first = byTheatre[0]?.[0]; if (first) prefetch(`/v1/shows/${first.id}`); }, [byTheatre]);

  if (error) {
    return (
      <Page>
        <ErrorState error={error} subject="film" actions={[
          ...((error as any)?.status === 404 ? [] : [{ label: t('tryAgain'), onPress: () => { invalidate(path); load(); } }]),
          { label: t('allFilms'), onPress: () => router.replace('/'), testID: (error as any)?.status === 404 ? 'error-action' : 'error-films' },
          { label: t('findCinema'), onPress: () => router.push('/cinemas') },
        ]} />
      </Page>
    );
  }
  const wide = width > 760;
  const posterW = wide ? 260 : 132;
  return (
    <Page>
      <DemoBanner />
      <LinearGradient colors={[mood.deep, colors.bg]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }}
        style={{ borderRadius: 22, padding: wide ? 36 : 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, flexDirection: 'row', gap: wide ? 32 : 16, alignItems: wide ? 'flex-end' : 'center' }}>
        <View style={{ position: 'absolute', right: -100, top: -120, width: 380, height: 380, borderRadius: 380, backgroundColor: mood.accent, opacity: 0.22 }} />
        {head ? <Poster id={head.id} title={head.title} titleTe={head.title_te} width={posterW} certificate={head.certificate} uri={head.poster_url} glow={mood.accent} />
          : <Bone width={posterW} height={Math.round(posterW * 1.5)} r={14} />}
        <View style={{ flex: 1, gap: 8, minWidth: 0 }}>
          {head ? (
            <>
              <T testID="film-title" size={wide ? 44 : 26} weight="900" style={{ letterSpacing: -0.5 }}>{lang === 'te' && head.title_te ? head.title_te : head.title}</T>
              <T size={wide ? 15 : 13} color={colors.textMuted}>{[head.certificate, head.language, runtime(head.runtime_min), head.genres.join(', ')].filter(Boolean).join('  ·  ')}</T>
              {head.synopsis ? <T color={colors.textMuted} size={wide ? 16 : 14} style={{ maxWidth: 640 }} numberOfLines={wide ? 4 : 3}>{head.synopsis}</T> : null}
            </>
          ) : <><Bone width="80%" height={30} /><Bone width="50%" height={14} /></>}
        </View>
      </LinearGradient>

      {!movie ? <ShowsSkeleton /> : !upcoming.length ? (
        <View testID="shows-empty" style={[styles.card, { gap: 12 }]}>
          <T>{t('noShows')}</T>
          <Button label={t('findCinema')} onPress={() => router.push('/cinemas')} />
        </View>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {dates.map((d) => {
              const iso = upcoming.find((s) => dayKey(s.starts_at) === d)!.starts_at;
              return <Chip key={d} testID={`date-${d}`} label={day(iso)} active={d === active} onPress={() => setDate(d)} />;
            })}
          </ScrollView>
          {byTheatre.map((shows) => (
            <View key={shows[0].theatre_id} style={[styles.card, { gap: 12 }]}>
              <View>
                <T weight="700" size={17}>{shows[0].theatre}</T>
                <T size={13} color={colors.textMuted}>{[shows[0].locality, shows[0].district].filter((v, i, a) => v && a.indexOf(v) === i).join(', ')}</T>
              </View>
              <View style={styles.row}>
                {shows.map((s) => {
                  const left = s.free / Math.max(1, s.capacity);
                  const sub = left < 0.2 ? t('fillingFast') : `${s.format}`;
                  return <Chip key={s.id} testID={`show-${s.id}`} label={time(s.starts_at)} sub={sub} accent={left < 0.2 ? colors.warning : undefined}
                    onHover={() => prefetch(`/v1/shows/${s.id}`)} onPress={() => router.push(`/show/${s.id}`)} />;
                })}
              </View>
            </View>
          ))}
        </>
      )}
    </Page>
  );
}
