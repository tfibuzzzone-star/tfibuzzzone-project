// Smart search (G-07): one box for films, cinemas and shows. The server parses dates, times, formats, language,
// price, seats and places into filter chips (tap one to remove it) and forgives Telugu script, transliteration
// and typos. Results update as you type (debounced) and the query stays in the URL (/search?q=…).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { colors } from '@tbz/shared';
import { api } from '../src/lib/api';
import { rupees, day, time } from '../src/lib/format';
import { useI18n, type Key } from '../src/lib/i18n';
import { ErrorState, Page, T, styles } from '../src/components/ui';

interface Chip { kind: string; value: string; label: string; label_te: string; query: string }
interface FilmHit { type: 'film'; id: string; title: string; title_te: string | null; language: string; why: string[]; shows: number }
interface CinemaHit { type: 'cinema'; id: string; name: string; locality: string; district: string; demo: boolean; why: string[]; shows: number }
interface ShowHit {
  type: 'show'; id: string; movie_id: string; title: string; title_te: string | null; theatre: string; locality: string;
  starts_at: string; language: string; format: string; min_price: number; free: number; why: string[];
}
interface SearchResponse { q: string; chips: Chip[]; relaxed: string[]; results: (FilmHit | CinemaHit)[]; shows: ShowHit[] }

const SUGGESTIONS = ['Telugu IMAX after 6 pm near Kadapa', 'కొత్త కథలు', 'ravi theater', 'vizag tomorrow evening', '4 seats together under 200', 'ఈరోజు సాయంత్రం హైదరాబాద్'];
const WHY: Record<string, Key> = {
  name: 'whyName', spelling: 'whySpelling', title_te: 'whyTitleTe', address: 'whyAddress', place: 'whyPlace', language: 'whyLanguage',
  format: 'whyFormat', date: 'whyDate', time: 'whyTime', price: 'whyPrice', seats: 'whySeats', together: 'whyTogether', film: 'whyFilm', cinema: 'whyCinema',
};
const RELAXED: Record<string, Key> = { format: 'whyFormat', time: 'whyTime', price: 'whyPrice', seats: 'whySeats', date: 'whyDate', language: 'whyLanguage', place: 'whyPlace' };

export default function Search() {
  const { t, lang } = useI18n();
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(typeof params.q === 'string' ? params.q : '');
  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const seq = useRef(0);
  const input = useRef<{ focus: () => void } | null>(null);

  const load = (query: string) => {
    const n = ++seq.current;
    if (!query.trim()) { setData(null); setLoading(false); setError(null); return; }
    setLoading(true);
    setError(null);
    api<SearchResponse>(`/v1/search?q=${encodeURIComponent(query)}`)
      .then((r) => { if (n === seq.current) { setData(r); setLoading(false); } })
      .catch((e) => { if (n === seq.current) { setError(e); setLoading(false); } });
  };
  useEffect(() => {
    const h = setTimeout(() => { load(q); router.setParams({ q: q || undefined }); }, 250);
    return () => clearTimeout(h);
  }, [q]);

  const why = (codes: string[]) => codes.map((c) => (WHY[c] ? t(WHY[c]) : c)).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
  const films = data?.results.filter((r): r is FilmHit => r.type === 'film') ?? [];
  const cinemas = data?.results.filter((r): r is CinemaHit => r.type === 'cinema') ?? [];
  const shows = data?.shows ?? [];
  const nothing = !!data && !films.length && !cinemas.length && !shows.length;
  const pick = (s: string) => { setQ(s); input.current?.focus(); };

  return (
    <Page>
      <T size={28} weight="900">{t('searchTitle')}</T>
      <View accessibilityRole="search" style={{ gap: 8 }}>
        <TextInput ref={input as never} testID="search-input" value={q} onChangeText={setQ} placeholder={t('searchPlaceholder')} placeholderTextColor={colors.textMuted}
          accessibilityLabel={t('searchLabel')} autoCorrect={false} autoCapitalize="none" autoFocus returnKeyType="search" onSubmitEditing={() => load(q)}
          style={{ minHeight: 56, borderRadius: 16, borderWidth: 1, borderColor: colors.gold, backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 18, fontSize: 17 }} />
        <T size={13} color={colors.textMuted}>{t('searchHint')}</T>
      </View>

      {data && data.chips.length ? (
        <View style={{ gap: 8 }}>
          <T size={13} color={colors.textMuted}>{t('searchUnderstood')}</T>
          <View style={styles.row} testID="search-chips">
            {data.chips.map((c) => {
              const label = lang === 'te' ? c.label_te : c.label;
              return (
                <Pressable key={c.kind} testID={`chip-${c.kind}`} accessibilityRole="button" accessibilityLabel={`${t('removeFilter')}: ${label}`} onPress={() => pick(c.query)}
                  style={({ pressed }) => [styles.chip, { flexDirection: 'row', gap: 8, borderColor: colors.gold, opacity: pressed ? 0.8 : 1 }]}>
                  <T size={14} weight="600">{label}</T>
                  <T size={16} weight="700" color={colors.gold}>×</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {data && data.relaxed.length && !nothing ? (
        <View style={[styles.card, { borderColor: colors.warning }]} testID="search-relaxed">
          <T size={14}>{t('searchRelaxed')} {data.relaxed.map((r) => (RELAXED[r] ? t(RELAXED[r]) : r)).join(', ')}</T>
        </View>
      ) : null}

      {error ? <ErrorState error={error} subject="list" actions={[{ label: t('tryAgain'), onPress: () => load(q) }, { label: t('allFilms'), onPress: () => router.replace('/') }]} /> : null}

      {loading && !data && !error ? <Skeleton /> : null}

      {!q.trim() || nothing ? (
        <View style={{ gap: 10 }} testID={nothing ? 'search-empty' : 'search-suggestions'}>
          {nothing ? <T size={18} weight="700">{t('searchNothing')}</T> : null}
          <T size={14} color={colors.textMuted}>{nothing ? t('searchNothingSub') : t('searchTry')}</T>
          <View style={styles.row}>
            {SUGGESTIONS.map((s, i) => (
              <Pressable key={s} testID={`suggestion-${i}`} accessibilityRole="button" onPress={() => pick(s)}
                style={({ pressed }) => [styles.chip, { opacity: pressed ? 0.8 : 1 }]}>
                <T size={14}>{s}</T>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {data && !error ? (
        <View style={{ gap: 20, opacity: loading ? 0.6 : 1 }} accessibilityLiveRegion="polite">
          {films.length ? (
            <Group title={t('searchFilms')}>
              {films.map((f) => (
                <Row key={f.id} testID={`result-film-${f.id}`} onPress={() => router.push(`/movie/${f.id}`)}
                  title={lang === 'te' && f.title_te ? f.title_te : f.title}
                  sub={[lang === 'te' ? f.title : f.title_te, f.language, f.shows ? `${f.shows} ${t('searchShowsCount')}` : ''].filter(Boolean).join(' · ')}
                  why={`${t('matches')}: ${why(f.why)}`} />
              ))}
            </Group>
          ) : null}
          {cinemas.length ? (
            <Group title={t('searchCinemasGroup')}>
              {cinemas.map((c) => (
                <Row key={c.id} testID={`result-cinema-${c.id}`} onPress={() => router.push(`/cinema/${c.id}`)} title={c.name}
                  sub={[c.locality, c.district].filter((v, i, a) => v && a.indexOf(v) === i).join(', ') + (c.shows ? ` · ${c.shows} ${t('searchShowsCount')}` : '')}
                  why={`${t('matches')}: ${why(c.why)}`} />
              ))}
            </Group>
          ) : null}
          {shows.length ? (
            <Group title={t('searchShows')}>
              {shows.map((s) => (
                <Row key={s.id} testID={`result-show-${s.id}`} onPress={() => router.push(`/show/${s.id}`)}
                  title={`${day(s.starts_at)}, ${time(s.starts_at)} · ${lang === 'te' && s.title_te ? s.title_te : s.title}`}
                  sub={`${s.theatre}, ${s.locality} · ${s.format} · ${t('searchFrom')} ${rupees(s.min_price)} · ${s.free} ${t('searchFree')}`}
                  why={`${t('matches')}: ${why(s.why)}`} />
              ))}
            </Group>
          ) : null}
        </View>
      ) : null}
    </Page>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <T size={20} weight="800" color={colors.gold} style={{ letterSpacing: 0.5 }}>{title}</T>
      <View style={{ gap: 10 }}>{children}</View>
    </View>
  );
}

function Row({ title, sub, why, onPress, testID }: { title: string; sub: string; why: string; onPress: () => void; testID: string }) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="link"
      style={({ pressed }) => [styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, opacity: pressed ? 0.85 : 1 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <T weight="700">{title}</T>
        {sub ? <T size={13} color={colors.textMuted}>{sub}</T> : null}
        <T size={12} color={colors.textMuted}>{why}</T>
      </View>
      <T color={colors.gold} weight="700">›</T>
    </Pressable>
  );
}

function Skeleton() {
  return (
    <View style={{ gap: 10 }} testID="search-skeleton" accessibilityLabel="Loading">
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.card, { gap: 8 }]}>
          <View style={{ height: 16, width: `${60 - i * 8}%`, borderRadius: 6, backgroundColor: colors.line }} />
          <View style={{ height: 12, width: '40%', borderRadius: 6, backgroundColor: colors.line }} />
        </View>
      ))}
    </View>
  );
}
