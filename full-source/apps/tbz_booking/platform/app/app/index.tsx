import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { bootHandOver } from '../src/lib/boot';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '@tbz/shared';
import { cachedApi, invalidate, peek, prefetch, type Movie, type MovieShow } from '../src/lib/api';
import { useI18n } from '../src/lib/i18n';
import { useMood } from '../src/lib/mood';
import { runtime, time, day, dayKey } from '../src/lib/format';
import { Poster } from '../src/components/Poster';
import { Bone, Button, Chip, DemoBanner, ErrorState, Page, Skeleton, T, styles } from '../src/components/ui';

type MovieDetail = Movie & { shows: MovieShow[] };
const moviePath = (id: string) => `/v1/movies/${id}`;

/**
 * The featured film's nearest upcoming shows. Loading the film's detail here is also the prefetch for the film page,
 * and the first show's seat map (the most likely next screen) is fetched in the background.
 */
function useNextShows(id: string, n: number): MovieShow[] {
  const [detail, setDetail] = useState<MovieDetail | undefined>(() => peek<MovieDetail>(moviePath(id)));
  useEffect(() => { cachedApi<MovieDetail>(moviePath(id)).then(setDetail).catch(() => {}); }, [id]);
  const next = useMemo(() => {
    const now = Date.now();
    return (detail?.shows ?? []).filter((s) => new Date(s.starts_at).getTime() > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, n);
  }, [detail, n]);
  useEffect(() => { if (next[0]) prefetch(`/v1/shows/${next[0].id}`); }, [next[0]?.id]);
  return next;
}

/** Search entry point (G-07 search lives at /search; this is the way in from home). */
function SearchEntry() {
  const { t } = useI18n();
  return (
    <Pressable testID="search-entry" accessibilityRole="link" accessibilityLabel={t('searchEntry')} onPress={() => router.push('/search')}
      style={({ pressed, hovered }: any) => ({ minHeight: 52, borderRadius: 999, borderWidth: 1, borderColor: hovered ? colors.gold : colors.line, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, opacity: pressed ? 0.85 : 1 })}>
      <T size={18} color={colors.gold}>⌕</T>
      <T color={colors.textMuted}>{t('searchEntry')}</T>
    </Pressable>
  );
}

/** Premium hero with the featured film: mood colour from its poster, large artwork, next shows one tap away. */
function Hero({ movie, wide }: { movie: Movie; wide: boolean }) {
  const { t, lang } = useI18n();
  const mood = useMood(movie.id, movie.poster_url);
  const next = useNextShows(movie.id, 5);
  const title = lang === 'te' && movie.title_te ? movie.title_te : movie.title;
  const today = dayKey(new Date().toISOString());
  return (
    <LinearGradient testID="hero" colors={[mood.deep, colors.bg]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }}
      style={{ borderRadius: 22, padding: wide ? 40 : 18, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, flexDirection: 'row', gap: wide ? 36 : 16, alignItems: 'center' }}>
      <View style={{ position: 'absolute', right: -120, top: -140, width: 420, height: 420, borderRadius: 420, backgroundColor: mood.accent, opacity: 0.22 }} />
      <View style={{ position: 'absolute', left: -80, bottom: -160, width: 300, height: 300, borderRadius: 300, backgroundColor: colors.gold, opacity: 0.06 }} />
      <Poster id={movie.id} title={movie.title} titleTe={movie.title_te} width={wide ? 240 : 118} certificate={movie.certificate} uri={movie.poster_url} glow={mood.accent} />
      <View style={{ flex: 1, gap: wide ? 14 : 8, minWidth: 0 }}>
        <T size={12} weight="800" color={colors.gold} style={{ letterSpacing: 2, textTransform: 'uppercase' }}>{t('featured')}</T>
        <T size={wide ? 48 : 26} weight="900" style={{ letterSpacing: -0.5 }} numberOfLines={2}>{title}</T>
        <T size={wide ? 15 : 13} color={colors.textMuted} numberOfLines={1}>{[movie.certificate, movie.language, runtime(movie.runtime_min), movie.genres.join(' · ')].filter(Boolean).join(' · ')}</T>
        {wide && movie.synopsis ? <T color={colors.textMuted} style={{ maxWidth: 560 }} numberOfLines={2}>{movie.synopsis}</T> : null}
        {wide ? <View style={styles.row}><Button testID="hero-book" label={t('bookTickets')} onPress={() => router.push(`/movie/${movie.id}`)} /></View> : null}
        {wide ? <HeroShows shows={next} today={today} /> : null}
      </View>
      {/* Phone: the button and next shows sit under the poster row, full width (HeroPhoneFooter). */}
    </LinearGradient>
  );
}

const HERO_SHOWS_H = 84;

function HeroShows({ shows, today }: { shows: MovieShow[]; today: string }) {
  const { t } = useI18n();
  // A fixed height, reserved before the shows arrive, and one scrolling line of chips: no layout shift (CLS).
  if (!shows.length) return <View style={{ height: HERO_SHOWS_H }} />;
  return (
    <View style={{ gap: 8, height: HERO_SHOWS_H }}>
      <T size={13} weight="700" color={colors.goldSoft}>{t('nextShows')}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
        {shows.map((s) => (
          <Chip key={s.id} testID={`hero-show-${s.id}`} label={`${dayKey(s.starts_at) === today ? '' : day(s.starts_at) + ' · '}${time(s.starts_at)}`} sub={s.theatre}
            onPress={() => router.push(`/show/${s.id}`)} onHover={() => prefetch(`/v1/shows/${s.id}`)} />
        ))}
      </ScrollView>
    </View>
  );
}

function HeroPhoneFooter({ movie }: { movie: Movie }) {
  const { t } = useI18n();
  const next = useNextShows(movie.id, 3);
  return (
    <View style={{ gap: 12 }}>
      <Button testID="hero-book" label={t('bookTickets')} onPress={() => router.push(`/movie/${movie.id}`)} />
      <HeroShows shows={next} today={dayKey(new Date().toISOString())} />
    </View>
  );
}

function HomeSkeleton({ wide, posterW, cols }: { wide: boolean; posterW: number; cols: number }) {
  return (
    <Skeleton>
      <View style={{ borderRadius: 22, borderWidth: 1, borderColor: colors.line, padding: wide ? 40 : 18, flexDirection: 'row', gap: wide ? 36 : 16, alignItems: 'center' }}>
        <Bone width={wide ? 240 : 118} height={Math.round((wide ? 240 : 118) * 1.5)} r={14} />
        <View style={{ flex: 1, gap: 12 }}>
          <Bone width={80} height={12} />
          <Bone width="80%" height={wide ? 48 : 26} />
          <Bone width="60%" height={14} />
          {wide ? <Bone width={180} height={48} r={999} /> : null}
        </View>
      </View>
      <Bone width={180} height={26} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {Array.from({ length: cols * 2 }, (_, i) => (
          <View key={i} style={{ width: posterW, gap: 6 }}>
            <Bone width={posterW} height={Math.round(posterW * 1.5)} r={14} />
            <Bone width="80%" height={16} />
            <Bone width="60%" height={12} />
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

export default function Home() {
  const { t, lang } = useI18n();
  const { width } = useWindowDimensions();
  const [movies, setMovies] = useState<Movie[] | null>(() => peek<{ movies: Movie[] }>('/v1/movies')?.movies ?? null);
  const [error, setError] = useState<unknown>(null);
  const load = () => { setError(null); cachedApi<{ movies: Movie[] }>('/v1/movies').then((r) => setMovies(r.movies)).catch(setError); };
  useEffect(load, []);
  // The app has drawn the films (or the error): remove the boot shell's overlay (src/lib/boot.ts).
  useLayoutEffect(() => bootHandOver(!!movies || !!error), [movies, error]);

  const wide = width > 760;
  const [gridW, setGridW] = useState(Math.min(width, 1120) - 32);
  const cols = gridW > 960 ? 5 : gridW > 660 ? 4 : gridW > 400 ? 3 : 2;
  const posterW = Math.floor((gridW - (cols - 1) * 14) / cols) - 1;
  const hero = movies?.[0];

  return (
    <Page>
      <SearchEntry />
      <DemoBanner />
      {error ? (
        <ErrorState error={error} subject="list" actions={[{ label: t('tryAgain'), onPress: () => { invalidate('/v1/movies'); load(); } }, { label: t('findCinema'), onPress: () => router.push('/cinemas') }]} />
      ) : !movies ? <HomeSkeleton wide={wide} posterW={posterW} cols={cols} /> : !movies.length ? (
        <View testID="films-empty" style={[styles.card, { gap: 12 }]}>
          <T weight="700">{t('noFilms')}</T>
          <Button label={t('findCinema')} onPress={() => router.push('/cinemas')} />
        </View>
      ) : (
        <>
          {hero ? <Hero movie={hero} wide={wide} /> : null}
          {hero && !wide ? <HeroPhoneFooter movie={hero} /> : null}
          <View style={[styles.row, { justifyContent: 'space-between', marginTop: 8 }]}>
            <T size={24} weight="800">{t('nowShowing')}</T>
            <Pressable testID="home-cinemas" accessibilityRole="link" onPress={() => router.push('/cinemas')} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <T size={15} weight="700" color={colors.gold}>{t('findCinema')} ›</T>
            </Pressable>
          </View>
          <View onLayout={(e) => setGridW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, rowGap: 24 }}>
            {movies.map((m) => (
              <Pressable key={m.id} onPress={() => router.push(`/movie/${m.id}`)} onHoverIn={() => prefetch(moviePath(m.id))} onFocus={() => prefetch(moviePath(m.id))} onPressIn={() => prefetch(moviePath(m.id))}
                testID={`movie-${m.id}`} accessibilityRole="link" style={({ pressed, hovered }: any) => ({ width: posterW, gap: 6, opacity: pressed ? 0.85 : 1, transform: hovered ? [{ translateY: -3 }] : undefined })}>
                <Poster id={m.id} title={m.title} titleTe={m.title_te} width={posterW} certificate={m.certificate} uri={m.poster_url} />
                <T weight="700" numberOfLines={1}>{lang === 'te' && m.title_te ? m.title_te : m.title}</T>
                <T size={12} color={colors.textMuted} numberOfLines={1}>{[m.language, runtime(m.runtime_min), m.genres.join(' · ')].filter(Boolean).join(' · ')}</T>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </Page>
  );
}
