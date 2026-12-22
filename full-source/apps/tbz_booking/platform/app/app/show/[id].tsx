// Show page: seat map → review → confirmed ticket (G-02). One primary action per step, and a sticky bar that
// always shows the chosen seats, the live total from the first tap and the next step.
// Guest flow (G-19): no sign-in anywhere; the ticket is saved on this device.
import { Suspense, lazy, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { bestSeats, colors, radius, seats as layoutSeats, type Layout } from '@tbz/shared';
import { ApiError, api, cachedApi, invalidate, peek, subscribeSeats } from '../../src/lib/api';
import { useI18n, type Key } from '../../src/lib/i18n';
import { useMood } from '../../src/lib/mood';
import { errorInfo } from '../../src/lib/errors';
import { day, rupees, seatSort, time } from '../../src/lib/format';
import { Legend, SeatMap, type SeatState } from '../../src/components/SeatMap';
import { Bone, Button, Chip, DemoBanner, ErrorState, Page, Skeleton, T, styles, type Recovery } from '../../src/components/ui';
import { saveBooking } from '../../src/lib/bookings';
import { hallFor, type HallRef } from '../../src/lib/halls';
import { RecoveryBoundary, RecoveryPanel } from '../../src/components/Recovery';
import { isAppleMobileBrowser } from '@tbz/seatview';
import { bootHandOver, bootSelection } from '../../src/lib/boot';
import type { SavedBooking } from '@tbz/shared';

// Heavy, rarely-first parts load on demand: the 3D view (three.js is a further dynamic import inside) and the
// ticket with its QR encoder.
const loadSeatView = () => import('../../src/components/SeatView');
const SeatViewModal = lazy(() => loadSeatView().then((m) => ({ default: m.SeatViewModal })));
const Ticket = lazy(() => import('../../src/components/Ticket').then((m) => ({ default: m.Ticket })));

interface Show {
  id: string; movie_id?: string; screen_id?: string; starts_at: string; title: string; title_te?: string; theatre: string; theatre_id: string; screen: string; locality: string; format: string; language: string; certificate?: string;
  poster_url?: string | null; trailer_url?: string | null;
  layout: Layout; seats: { seat_key: string; status: SeatState; price: number; tier: string }[];
}
interface Hold { holdId: string; token: string; expiresAt: string; seats: string[]; total: number }
interface Booking { reference: string; seats: string[]; total: number; createdAt: string }
type Step = 'seats' | 'review';
/** A problem shown in the sticky bar, with the one button that fixes it. */
interface BarProblem { error: unknown; action?: Recovery }
const TIERS = ['classic', 'premium', 'recliner'] as const;
const tierColor = { classic: colors.seatFree, premium: '#33405E', recliner: '#3E3354' } as const;

/**
 * First frame of the Real Hall view (section 2: ≤ 0.3 s): the pre-rendered still from the nearest row, drawn by the
 * show page itself while the view's code loads, so the screen is never blank. The view shows the same image next.
 */
function HallStill({ hall, layout, seat }: { hall: HallRef; layout: Layout; seat?: string }) {
  const labels = layout.rows.map((r) => r.label);
  const at = labels.indexOf((seat ?? '').replace(/\d+$/, ''));
  const still = [...hall.stills].sort((a, b) => Math.abs(labels.indexOf(a.row) - at) - Math.abs(labels.indexOf(b.row) - at))[0];
  if (Platform.OS !== 'web' || !still) return null;
  return (
    <View style={{ position: 'fixed', inset: 0, zIndex: 1000, backgroundColor: '#000' } as never}>
      <img data-testid="realhall-still" src={still.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    </View>
  );
}

function ShowSkeleton({ narrow }: { narrow: boolean }) {
  const cols = narrow ? 12 : 18;
  return (
    <Skeleton testID="show-skeleton">
      <View style={{ gap: 8 }}><Bone width="55%" height={26} /><Bone width="75%" height={14} /></View>
      <View style={[styles.card, { gap: 10 }]}>
        <Bone width={140} height={16} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{Array.from({ length: 8 }, (_, i) => <Bone key={i} width={44} height={44} r={12} />)}</View>
        <Bone height={48} r={999} />
      </View>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Bone width="70%" height={6} r={6} />
        {Array.from({ length: 9 }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 4 }}>{Array.from({ length: cols }, (_, c) => <Bone key={c} width={narrow ? 22 : 30} height={narrow ? 22 : 30} r={6} />)}</View>
        ))}
      </View>
    </Skeleton>
  );
}

export default function ShowPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
  const path = `/v1/shows/${id}`;
  // Usually prefetched by the film page or the home hero, so the seat map renders on the first frame.
  const [show, setShow] = useState<Show | null>(() => peek<Show>(path) ?? null);
  const [status, setStatus] = useState<Record<string, SeatState>>(() => Object.fromEntries((peek<Show>(path)?.seats ?? []).map((s) => [s.seat_key, s.status])));
  // Seats tapped on the boot shell's seat map before the app loaded stay selected (src/lib/boot.ts).
  const [selected, setSelected] = useState<Set<string>>(() => new Set(bootSelection(String(id))));
  const [count, setCount] = useState(2);
  const [pickIndex, setPickIndex] = useState(0);
  const [step, setStep] = useState<Step>('seats');
  const [hold, setHold] = useState<Hold | null>(null);
  const [holdPending, setHoldPending] = useState(false);
  const [booking, setBooking] = useState<SavedBooking | null>(null);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState<BarProblem | null>(null);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [viewOpen, setViewOpen] = useState(false);
  const closeView = useCallback(() => setViewOpen(false), []);
  const viewOpenedAt = useRef(0);
  const openView = useCallback(() => { viewOpenedAt.current = typeof performance !== 'undefined' ? performance.now() : 0; setViewOpen(true); }, []);
  const narrow = useWindowDimensions().width < 640;
  const mood = useMood(show?.movie_id ?? show?.title, show?.poster_url);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  // Seats that belong to this customer: an active hold, or a hold request still on its way (M-7). A seat refresh can
  // run before setHold has re-rendered the page, so applySeats reads these refs, never the `hold` state.
  const holdRef = useRef<Hold | null>(hold);
  holdRef.current = hold;
  const holdingRef = useRef<ReadonlySet<string>>(new Set());
  const tRef = useRef(t);
  tRef.current = t;

  const applySeats = useCallback((list: Show['seats']) => {
    const map: Record<string, SeatState> = {};
    for (const s of list) map[s.seat_key] = s.status;
    // Keep the same object when nothing changed, so the (memoised) seat map does not re-render for nothing.
    setStatus((prev) => {
      const keys = Object.keys(map);
      return keys.length === Object.keys(prev).length && keys.every((k) => prev[k] === map[k]) ? prev : map;
    });
    // Someone else took a seat this customer had picked (but not yet held): drop it and say so.
    // The customer's own held (or being held) seats are never lost.
    if (holdRef.current || holdingRef.current.size) return;
    const lost = [...selectedRef.current].filter((k) => map[k] !== 'free');
    if (lost.length) {
      setSelected((prev) => new Set([...prev].filter((k) => !lost.includes(k))));
      setNotice(`${seatSort(lost).join(', ')}: ${tRef.current('justTaken')}`);
    }
  }, []);

  const refreshSeats = useCallback(() => api<{ seats: Show['seats'] }>(`${path}/seats`).then((r) => applySeats(r.seats)).catch(() => {}), [path, applySeats]);
  const load = () => {
    setError(null);
    const cached = !!peek<Show>(path);
    cachedApi<Show>(path).then((s) => { setShow(s); applySeats(s.seats); if (cached) refreshSeats(); }).catch(setError);
  };
  useEffect(load, [id]);

  const hall = useMemo(() => hallFor(show), [show]);
  useEffect(() => {
    if (!hall || Platform.OS !== 'web' || typeof window === 'undefined' || isAppleMobileBrowser(navigator)) return;
    for (const still of hall.stills) { const image = new Image(); image.decoding = 'async'; image.src = still.url; }
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const run = () => {
      loadSeatView().catch(() => {});
      import('@tbz/seatview').then((m) => m.prefetchHall(hall.manifestUrl)).catch(() => {});
      import('@tbz/seatview/viewer').catch(() => {});
    };
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(run, { timeout: 500 }); return () => w.cancelIdleCallback?.(id); }
    const timer = setTimeout(run, 100);
    return () => clearTimeout(timer);
  }, [hall]);

  // Live seat status: server-sent events on web, falling back to polling while the stream is down or busy (503);
  // polling elsewhere.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof EventSource !== 'undefined') return subscribeSeats(String(id), refreshSeats);
    const h = setInterval(refreshSeats, 6000);
    return () => clearInterval(h);
  }, [id, refreshSeats]);

  const byKey = useMemo(() => new Map(show ? layoutSeats(show.layout).map((s) => [s.key, s]) : []), [show]);
  const tierOf = (k: string) => (byKey.get(k)?.tier ?? 'classic') as (typeof TIERS)[number];
  const priceOf = (k: string) => (show ? show.layout.tierPrices[tierOf(k)] : 0);
  const total = [...selected].reduce((sum, k) => sum + priceOf(k), 0);
  const picks = useMemo(() => (show ? bestSeats(show.layout, (k) => (status[k] ?? 'free') === 'free', count, 3) : []), [show, status, count]);

  const backToSeats = (p: BarProblem | null) => { setHold(null); holdRef.current = null; setHoldPending(false); setStep('seats'); setReviewError(null); setProblem(p); };

  useEffect(() => { if (!hold) return; const h = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(h); }, [hold]);
  const secondsLeft = hold ? Math.max(0, Math.round((new Date(hold.expiresAt).getTime() - now) / 1000)) : 0;
  useEffect(() => {
    if (hold && !booking && secondsLeft === 0) {
      setSelected(new Set());
      backToSeats({ error: new ApiError(410, 'expired', 'expired'), action: { label: t('chooseAgain'), onPress: () => chooseBestRef.current(), testID: 'notice-action' } });
      refreshSeats();
    }
  }, [secondsLeft]);

  // Optimistic seat selection: the tap changes the seat at once; the server checks only when the customer continues.
  // The seat map draws the tapped seat itself (B-015); the rest of the page (bar, total) follows in a transition, so
  // the tap is painted before React re-renders anything.
  const onSeatsChange = useCallback((keys: string[]) => {
    startTransition(() => { setNotice(''); setProblem(null); setSelected(new Set(keys)); });
  }, []);
  const onSeatLimit = useCallback(() => setNotice(tRef.current('maxSeats')), []);
  // The app has drawn the show (or its error): the boot shell's overlay goes (its seat map was adopted above).
  useLayoutEffect(() => bootHandOver(!!show || !!error), [show, error]);

  function chooseBest() {
    setProblem(null);
    const p = picks[pickIndex % Math.max(1, picks.length)];
    if (!p) { setNotice(t('noBlock')); return; }
    setSelected(new Set(p.keys));
    setNotice(`${p.keys.join(', ')} · ${t('viewAngle')} ${p.viewAngle}°`);
    setPickIndex((i) => i + 1);
  }

  const chooseBestRef = useRef(chooseBest);
  chooseBestRef.current = chooseBest;

  const backToShows = () => router.replace(show?.movie_id ? `/movie/${show.movie_id}` : '/');

  // Continue: the review opens at once (optimistic) while the hold request is on its way; Confirm unlocks when the
  // seats are held. If the hold fails the customer is back on the map with the reason and one recovery button.
  const holdSelection = async (selection: ReadonlySet<string>) => {
    if (!selection.size) return;
    setNotice(''); setProblem(null); setReviewError(null);
    setStep('review'); setHoldPending(true);
    holdingRef.current = new Set(selection);
    try {
      const h = await api<Hold>('/v1/holds', { body: { showId: id, seats: [...selection] } });
      holdRef.current = h; // before the re-render, so a seat refresh that lands first already sees the hold
      setHold(h); setNow(Date.now()); setHoldPending(false);
      invalidate(path); // availability changed: the next visit loads fresh
    } catch (e) {
      const err = e as ApiError;
      const kind = errorInfo(err, 'show').kind;
      if (err.status === 409 && err.detail?.unavailable) {
        setStatus((s) => ({ ...s, ...Object.fromEntries(err.detail.unavailable.map((k: string) => [k, 'held'])) }));
        setSelected((prev) => new Set([...prev].filter((k) => !err.detail.unavailable.includes(k))));
      }
      const action: Recovery = kind === 'taken' ? { label: t('otherSeats'), onPress: () => chooseBestRef.current(), testID: 'notice-action' }
        : kind === 'started' || kind === 'disabled' || kind === 'notFound' ? { label: t('backToShows'), onPress: backToShows, testID: 'notice-action' }
        : { label: t('tryAgain'), onPress: () => doHoldRef.current(), testID: 'notice-action' };
      backToSeats({ error: err, action });
    } finally { holdingRef.current = new Set(); }
  };
  const doHold = () => holdSelection(selected);
  const bookFromView = (key: string) => {
    if (status[key] !== 'free') return;
    const next = new Set([key]);
    setSelected(next);
    closeView();
    void holdSelection(next);
  };
  const doHoldRef = useRef(doHold);
  doHoldRef.current = doHold;

  const doConfirm = async () => {
    if (!hold) return;
    setBusy(true); setReviewError(null);
    try {
      const b = await api<Booking>(`/v1/holds/${hold.holdId}/confirm`, { body: { token: hold.token } });
      const ticket: SavedBooking = {
        reference: b.reference, showId: show?.id ?? String(id), title: show?.title ?? '', ...(show?.title_te ? { titleTe: show.title_te } : {}),
        theatre: show?.theatre ?? '', screen: show?.screen ?? '', startsAt: show?.starts_at ?? b.createdAt,
        seats: b.seats, total: b.total, createdAt: b.createdAt ?? new Date().toISOString(),
      };
      setBooking(ticket);
      saveBooking(ticket).then(setSaved); // kept on this device for My bookings (T-032)
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 410 || err.status === 404) {
        setSelected(new Set());
        backToSeats({ error: new ApiError(410, 'expired', err.message), action: { label: t('chooseAgain'), onPress: () => chooseBestRef.current(), testID: 'notice-action' } });
        refreshSeats();
      } else setReviewError(err);
    } finally { setBusy(false); }
  };

  /** Change seats: release the hold (no cost) and go back to the map with the same seats still picked. */
  const doChange = async () => {
    const h = hold;
    backToSeats(null);
    if (h) { try { await api(`/v1/holds/${h.holdId}`, { method: 'DELETE', headers: { 'X-TBZ-Hold-Token': h.token } }); } catch {} refreshSeats(); }
  };

  if (error) {
    const missing = (error as ApiError)?.status === 404;
    return (
      <Page>
        <ErrorState error={error} subject="show" actions={[
          ...(missing ? [] : [{ label: t('tryAgain'), onPress: () => { invalidate(path); load(); } }]),
          { label: t('allFilms'), onPress: () => router.replace('/') },
          { label: t('findCinema'), onPress: () => router.push('/cinemas') },
        ]} />
      </Page>
    );
  }
  if (!show) return <Page><ShowSkeleton narrow={narrow} /></Page>;
  const title = lang === 'te' && show.title_te ? show.title_te : show.title;

  if (booking) {
    return (
      <Page>
        <Suspense fallback={<Skeleton><Bone height={420} r={radius.card} /></Skeleton>}>
          <Ticket booking={booking} confirmed saved={saved} />
        </Suspense>
        <Button testID="my-bookings" kind="ghost" label={t('myBookings')} onPress={() => router.push('/bookings')} />
        <Button label={t('newBooking')} onPress={() => router.replace('/')} />
      </Page>
    );
  }

  const mm = String(Math.floor(secondsLeft / 60));
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const seatList = seatSort(selected);
  const held = !!hold;
  const reviewing = step === 'review';
  const problemInfo = problem ? errorInfo(problem.error, 'show') : null;
  const breakdown = TIERS.map((tier) => ({ tier, n: seatList.filter((k) => tierOf(k) === tier).length, price: show.layout.tierPrices[tier] })).filter((r) => r.n);
  const whenText = `${day(show.starts_at)} · ${time(show.starts_at)}`;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Page>
        <DemoBanner />
        <LinearGradient colors={[mood.deep, colors.bg]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.card, padding: 16, gap: 4, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', right: -60, top: -80, width: 220, height: 220, borderRadius: 220, backgroundColor: mood.accent, opacity: 0.2 }} />
          <T size={24} weight="900">{title}</T>
          <T color={colors.textMuted}>{show.theatre} · {show.screen} · {show.format} · {whenText}</T>
          {show.layout.illustrative && !reviewing ? <T size={12} color={colors.warning}>{t('illustrative')}</T> : null}
        </LinearGradient>

        {reviewing ? (
          <View testID="review" style={{ gap: 16 }}>
            <T size={24} weight="800">{t('review')}</T>
            <View style={[styles.card, { gap: 14, padding: 20 }]}>
              <ReviewRow label={t('cinema')} value={`${show.theatre} · ${show.screen}${show.locality ? ` · ${show.locality}` : ''}`} />
              <ReviewRow label={t('when')} value={`${whenText} · ${show.format} · ${show.language}`} />
              <View style={{ gap: 6 }}>
                <T size={13} color={colors.textMuted}>{t('seatsLabel')}</T>
                <View style={styles.row}>{seatList.map((k) => (
                  <View key={k} style={{ borderRadius: 8, backgroundColor: colors.gold, paddingHorizontal: 10, paddingVertical: 4 }}><T size={14} weight="700" color={colors.bg}>{k}</T></View>
                ))}</View>
              </View>
              <View style={{ height: 1, backgroundColor: colors.line }} />
              <View testID="price-breakdown" style={{ gap: 6 }}>
                <T size={13} color={colors.textMuted}>{t('price')}</T>
                {breakdown.map((r) => <PriceRow key={r.tier} label={`${t(r.tier as Key)} · ${r.n} × ${rupees(r.price)}`} value={rupees(r.n * r.price)} />)}
                <PriceRow label={t('noFee')} value={t('free')} />
                <PriceRow label={t('total')} value={rupees(held ? hold!.total : total)} strong />
              </View>
            </View>
            <View style={[styles.card, { gap: 8, backgroundColor: colors.bg }]}>
              <T weight="700" color={colors.goldSoft}>{t('goodToKnow')}</T>
              {(['ruleDemo', 'ruleHold', 'ruleChange', 'ruleGuest'] as const).map((k) => <T key={k} size={14} color={colors.textMuted}>•  {t(k)}</T>)}
            </View>
            {reviewError ? <ErrorState error={reviewError} subject="show" actions={[{ label: t('tryAgain'), onPress: doConfirm }, { label: t('changeSeats'), onPress: doChange }]} /> : null}
          </View>
        ) : (
          <>
            <View style={[styles.card, { gap: 10 }]}>
              <T weight="700">{t('howMany')}</T>
              <View style={styles.row}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <Chip key={n} testID={`count-${n}`} label={String(n)} active={n === count} onPress={() => { setCount(n); setPickIndex(0); }} />)}
              </View>
              <Button testID="best-seats" label={pickIndex ? t('another') : `✦ ${t('bestForMe')}`} onPress={chooseBest} />
              <T size={13} color={colors.textMuted}>{t('tapSeats')}</T>
            </View>
            <SeatMap layout={show.layout} status={status} selected={selected} onChange={onSeatsChange} onLimit={onSeatLimit} locked={held || holdPending} max={10} screenLabel={t('screen')} showId={String(id)} />
            <Legend items={[...TIERS.map((tier) => ({ color: tierColor[tier], label: `${t(tier)} ${rupees(show.layout.tierPrices[tier])}` })), { color: colors.gold, label: t('selected') }, { color: colors.seatTaken, label: t('taken') }]} />
            <T size={11} color={colors.textMuted} style={{ textAlign: 'center' }}>● {t('live')}</T>
          </>
        )}
        {narrow ? <View style={{ height: 90 }} /> : null /* room for the taller two-line bottom bar */}
      </Page>

      <View testID="booking-bar" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.line, padding: 14, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 24 }}>
        <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 10 }}>
          {problemInfo ? (
            <View testID="notice-problem" accessibilityRole="alert" style={[styles.row, { justifyContent: 'space-between', borderWidth: 1, borderColor: problemInfo.kind === 'busy' || problemInfo.kind === 'offline' ? colors.warning : colors.danger, borderRadius: 12, padding: 10 }]}>
              <View style={{ flex: 1, minWidth: 180 }}>
                <T testID={`error-${problemInfo.kind}`} size={14} weight="700">{t(problemInfo.title)}</T>
                <T size={12} color={colors.textMuted}>{t(problemInfo.body)}</T>
              </View>
              {problem?.action ? <Button testID={problem.action.testID} kind="ghost" label={problem.action.label} onPress={problem.action.onPress} style={{ minHeight: 44 }} /> : null}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: narrow ? 'wrap' : 'nowrap', alignItems: 'center', gap: 12 }}>
            {selected.size && !(reviewing && narrow) ? <Button testID="view-from-seat" kind="ghost" label={`◉ ${t('viewFromSeat')}`} onPress={openView} style={{ paddingHorizontal: 14 }} /> : null}
            <View style={narrow ? { flex: 1, minWidth: 150 } : { flex: 1 }}>
              {notice && !reviewing ? <T testID="notice" size={13} color={colors.goldSoft} numberOfLines={2}>{notice}</T> : null}
              {reviewing ? (
                <T testID="hold-status" size={14} weight="700" color={held && secondsLeft < 60 ? colors.danger : colors.text}>{held ? `${t('seatsHeld')} · ${mm}:${ss} ${t('timeLeft')}` : t('holding')}</T>
              ) : (
                <T testID="bar-seats" size={14} color={colors.textMuted} numberOfLines={1}>{selected.size ? `${seatList.join(', ')} · ${selected.size} ${t(selected.size === 1 ? 'seatOne' : 'seatsCount')}` : t('chooseSeats')}</T>
              )}
              <T testID="bar-total" size={20} weight="800">{rupees(held ? hold!.total : total)}</T>
            </View>
            {reviewing ? (
              <View style={{ flexDirection: 'row', gap: 12, ...(narrow ? { width: '100%' } : {}) }}>
                <Button testID="change-seats" kind="ghost" label={t('changeSeats')} onPress={doChange} disabled={busy} style={narrow ? { flex: 1, paddingHorizontal: 10 } : undefined} />
                <Button testID="confirm" label={t('confirm')} onPress={doConfirm} disabled={!held} busy={busy || holdPending} style={narrow ? { flex: 2, paddingHorizontal: 10 } : undefined} />
              </View>
            ) : (
              <Button testID="hold" label={`${t('continue')} →`} onPress={doHold} disabled={!selected.size} style={narrow ? { minWidth: 140, flexGrow: 1 } : { minWidth: 180 }} />
            )}
          </View>
        </View>
      </View>
      {viewOpen ? (
        <RecoveryBoundary fallback={(error) => (
          <Modal visible onRequestClose={closeView}>
            <RecoveryPanel title="Seat preview could not open" error={error} action={closeView} label="Back to seat map" />
          </Modal>
        )}>
          <Suspense fallback={hall ? <HallStill hall={hall} layout={show.layout} seat={seatList[0]} /> : null}>
            <SeatViewModal visible={viewOpen} onClose={closeView} layout={show.layout} keys={seatList} status={status}
              title={show.title} titleTe={show.title_te} trailerUrl={show.trailer_url} cinemaName={show.theatre} screenName={show.screen}
              seatPrices={Object.fromEntries(show.seats.map(({ seat_key, price }) => [seat_key, price]))} onBookSeat={bookFromView} hall={hall} openedAt={viewOpenedAt.current} />
          </Suspense>
        </RecoveryBoundary>
      ) : null}
    </View>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <T size={13} color={colors.textMuted}>{label}</T>
      <T weight="700">{value}</T>
    </View>
  );
}

function PriceRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <T size={strong ? 17 : 14} weight={strong ? '800' : '400'} color={strong ? colors.text : colors.textMuted}>{label}</T>
      <T size={strong ? 17 : 14} weight={strong ? '800' : '600'}>{value}</T>
    </View>
  );
}
