// 3D view from a seat (web). Full-screen WebGL view of the hall from the selected seat's real eye position, with
// the trailer (or a generated demo trailer) on the screen, a seat switcher, side-by-side compare and seat facts.
// three.js is loaded only when the view opens (dynamic import of '@tbz/seatview/viewer').
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View, type LayoutChangeEvent } from 'react-native';
import { colors } from '@tbz/shared';
import { referenceSeats, seatFacts, WebGLContextError } from '@tbz/seatview';
import type { SeatViewer } from '@tbz/seatview/viewer';
import { useI18n } from '../lib/i18n';
import { Chip, T } from './ui';
import { FactsCard, type SeatViewProps } from './SeatViewParts';
import { RealHallOpen } from './RealHallView.web';
import { errorDetail } from './Recovery';

export type { SeatViewProps };

type Phase = 'loading' | 'ready' | 'nowebgl';

export function SeatViewModal(props: SeatViewProps) {
  // Mount the heavy view only while open, so closing frees the GPU context.
  if (!props.visible) return null;
  return <SeatViewChooser {...props} />;
}

/** Real Hall view when the screen has a captured hall; the drawn 3D view otherwise, or when the capture fails. */
function SeatViewChooser(props: SeatViewProps) {
  const [mode, setMode] = useState<'real' | 'drawn'>(props.hall ? 'real' : 'drawn');
  const [reason, setReason] = useState<unknown>();
  const [openedAt] = useState(() => props.openedAt ?? performance.now());
  if (mode === 'real' && props.hall) {
    return <RealHallOpen {...props} hall={props.hall} openedAt={openedAt}
      onFallback={(error) => { setReason(error); setMode('drawn'); }} onDrawn={() => setMode('drawn')} />;
  }
  return <SeatViewOpen {...props} notice={reason} staticOnly={reason instanceof WebGLContextError} />;
}

function SeatViewOpen({ onClose, layout, keys, status, title, titleTe, trailerUrl, notice, staticOnly }: SeatViewProps & { notice?: unknown; staticOnly?: boolean }) {
  const { t, lang } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<SeatViewer | null>(null);
  const closeRef = useRef<{ focus?: () => void } | null>(null);
  const [phase, setPhase] = useState<Phase>(staticOnly ? 'nowebgl' : 'loading');
  const [failure, setFailure] = useState<unknown>(staticOnly ? notice : undefined);
  const [seatA, setSeatA] = useState(keys[0]);
  const [seatB, setSeatB] = useState<string | null>(null);
  const [sound, setSound] = useState(false);
  const [size, setSize] = useState({ w: 1, h: 1 });

  const mine = useMemo(() => new Set(keys), [keys]);
  const takenKey = Object.entries(status).filter(([k, s]) => s !== 'free' && !mine.has(k)).map(([k]) => k).sort().join(',');
  const taken = useMemo(() => new Set(takenKey ? takenKey.split(',') : []), [takenKey]);
  const isTaken = (k: string) => taken.has(k);
  const refs = useMemo(() => referenceSeats(layout), [layout]);

  // Create the viewer once and keep the textual seat facts available after a graphics failure.
  useEffect(() => {
    if (staticOnly) return;
    const fail = (error: unknown) => {
      viewerRef.current?.dispose();
      viewerRef.current = null;
      setFailure(error);
      setPhase('nowebgl');
    };
    let cancelled = false;
    const reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    import('@tbz/seatview/viewer').then(({ createSeatViewer }) => {
      if (cancelled || !canvasRef.current) return;
      try {
        viewerRef.current = createSeatViewer({
          canvas: canvasRef.current, layout, taken, mine, reducedMotion,
          titles: { en: title, te: titleTe }, trailerUrl, onError: fail,
        });
        viewerRef.current.setSeats([seatA, ...(seatB ? [seatB] : [])]);
        setPhase('ready');
      } catch (error) {
        fail(error);
      }
    }).catch((error) => { if (!cancelled) fail(error); });
    return () => { cancelled = true; viewerRef.current?.dispose(); viewerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { viewerRef.current?.setSeats([seatA, ...(seatB ? [seatB] : [])]); }, [seatA, seatB, phase]);
  const firstTaken = useRef(taken);
  useEffect(() => { if (taken !== firstTaken.current) viewerRef.current?.setTaken(taken); }, [taken]);
  // Sound starts inside the tap itself (not in an effect), so iOS Safari allows the AudioContext to play (M-5).
  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    viewerRef.current?.setSound(next);
  };

  // The parent re-renders often (hold countdown, live seat updates); keep the latest onClose in a ref so the
  // keyboard listener and the initial focus are set up once, when the view opens (M-4).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Keyboard: Esc closes, arrows look around, 0 recentres. Focus moves to Close once, on open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = viewerRef.current;
      if (e.key === 'Escape') { e.preventDefault(); onCloseRef.current(); return; }
      if (!v) return;
      const step = e.shiftKey ? 15 : 5;
      if (e.key === 'ArrowLeft') v.look(step, 0);
      else if (e.key === 'ArrowRight') v.look(-step, 0);
      else if (e.key === 'ArrowUp') v.look(0, step);
      else if (e.key === 'ArrowDown') v.look(0, -step);
      else if (e.key === '0') v.resetLook();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    const focus = setTimeout(() => closeRef.current?.focus?.(), 50);
    return () => { document.removeEventListener('keydown', onKey); clearTimeout(focus); };
  }, []);

  const factsA = seatFacts(layout, seatA, isTaken);
  const factsB = seatB ? seatFacts(layout, seatB, isTaken) : null;
  const sideBySide = size.w >= size.h;
  const compareOptions = useMemo(() => {
    const out: { key: string; label: string }[] = [];
    const push = (key: string | undefined, label: string) => { if (key && key !== seatA && !out.some((o) => o.key === key)) out.push({ key, label }); };
    for (const k of keys) push(k, k);
    push(refs.front, `${t('front')} · ${refs.front}`);
    push(refs.middle, `${t('middle')} · ${refs.middle}`);
    push(refs.back, `${t('back')} · ${refs.back}`);
    return out;
  }, [keys, refs, seatA, t]);
  const toggleCompare = () => setSeatB((b) => (b ? null : compareOptions[0]?.key ?? null));
  const name = lang === 'te' && titleTe ? titleTe : title;
  const label = factsA ? `${t('viewFromSeat')} ${factsA.key}: ${t('viewAngle')} ${Math.round(factsA.fill)}°, ${factsA.distance.toFixed(1)} m ${t('toScreen')}` : t('viewFromSeat');

  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={onClose}>
      <View testID="seatview" accessibilityViewIsModal style={{ flex: 1, backgroundColor: '#000' }}>
        {/* Top bar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.bg, borderBottomWidth: 1, borderColor: colors.line }}>
          <Pressable ref={closeRef as never} testID="seatview-close" accessibilityRole="button" accessibilityLabel={t('close')} onPress={onClose}
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
            <T size={18} weight="700">✕</T>
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={16} weight="800" numberOfLines={1}>{t('viewFromSeat')} · {name}</T>
            <T size={12} color={colors.textMuted} numberOfLines={1}>{trailerUrl ? t('trailer') : t('demoTrailer')}{layout.illustrative ? ` · ${t('illustrativeHall')}` : ''}</T>
            {notice !== undefined ? <T testID="seatview-fallback" size={12} color={colors.warning}>
              {staticOnly ? t('noWebgl') : t('realHallFallback')} · {errorDetail(notice)}
            </T> : null}
          </View>
          {/* Accessible name is the plain word "Sound" (same as the visible label); aria-checked alone carries
              on/off, and the speaker icon is hidden from assistive technology (L-8). */}
          {phase !== 'nowebgl' ? <Pressable testID="seatview-sound" role="switch" aria-checked={sound} aria-label={t('sound')}
            onPress={toggleSound}
            style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: sound ? colors.gold : colors.line, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
            <View aria-hidden><T size={13} weight="700" color={sound ? colors.gold : colors.text}>{sound ? '🔊' : '🔇'}</T></View>
            <T size={13} weight="700" color={sound ? colors.gold : colors.text}>{t('sound')}</T>
          </Pressable> : null}
        </View>

        {/* 3D canvas with one facts card per view */}
        <View style={{ flex: 1, position: 'relative' }} onLayout={(e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {phase !== 'nowebgl' ? <canvas ref={canvasRef} data-testid="seatview-canvas" tabIndex={0} role="img" aria-label={label}
            style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', outlineColor: colors.gold, cursor: 'grab' }} /> : null}
          {phase !== 'ready' ? (
            <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 } as never}>
              <T testID={phase === 'nowebgl' ? 'seatview-nowebgl' : 'seatview-loading'} color={phase === 'nowebgl' ? colors.warning : colors.textMuted} style={{ textAlign: 'center' }}>
                {phase === 'nowebgl' ? t('noWebgl') : t('building3d')}
              </T>
              {failure !== undefined && !staticOnly ? <Text testID="seatview-error-detail" style={{ fontSize: 13, color: colors.goldSoft }} selectable>{errorDetail(failure)}</Text> : null}
              {phase === 'nowebgl' && factsA ? <FactsCard facts={factsA} /> : null}
            </View>
          ) : null}
          {phase === 'ready' ? [factsA, factsB].map((f, i) => (f ? (
            <View key={i} pointerEvents="none" style={{ position: 'absolute', padding: 10,
              ...(factsB && sideBySide ? { left: `${i * 50}%`, top: 0 } : factsB ? { left: 0, top: i === 0 ? 0 : '50%' } : { left: 0, top: 0 }) } as never}>
              <FactsCard facts={f} testID={`seatview-facts-${i}`} />
            </View>
          ) : null)) : null}
          {phase === 'ready' && factsB && sideBySide ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 2, backgroundColor: colors.bg } as never} /> : null}
          {phase === 'ready' && factsB && !sideBySide ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 2, backgroundColor: colors.bg } as never} /> : null}
        </View>

        {/* Seat switcher and compare */}
        <View style={{ backgroundColor: colors.bg, borderTopWidth: 1, borderColor: colors.line, paddingVertical: 8, gap: 6 }}>
          <ScrollView horizontal contentContainerStyle={{ gap: 8, paddingHorizontal: 12, alignItems: 'center' }}>
            <T size={12} color={colors.textMuted}>{t('seat')}</T>
            {keys.map((k) => <Chip key={k} testID={`seatview-seat-${k}`} label={k} active={k === seatA} onPress={() => { setSeatA(k); if (seatB === k) setSeatB(null); }} />)}
            {phase !== 'nowebgl' ? <Chip testID="seatview-compare" label={`⇆ ${t('compareSeats')}`} active={!!seatB} onPress={toggleCompare} /> : null}
          </ScrollView>
          {seatB && phase !== 'nowebgl' ? (
            <ScrollView horizontal contentContainerStyle={{ gap: 8, paddingHorizontal: 12, alignItems: 'center' }}>
              <T size={12} color={colors.textMuted}>{t('compareWith')}</T>
              {compareOptions.map((o) => <Chip key={o.key} testID={`seatview-compare-${o.key}`} label={o.label} active={o.key === seatB} onPress={() => setSeatB(o.key)} />)}
            </ScrollView>
          ) : null}
          <T size={11} color={colors.textMuted} style={{ paddingHorizontal: 12 }}>{t('lookAround')} · Esc {t('close')}</T>
        </View>
      </View>
    </Modal>
  );
}

