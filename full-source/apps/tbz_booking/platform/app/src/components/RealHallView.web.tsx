// Real Hall view (web): the captured hall from the seat's seated eye level, darkened for a show, lit by the trailer,
// with spatial sound and gyroscope look-around (platform/docs/REAL-HALL-VIEW.md sections 2–5).
// First a pre-rendered still (≤ 0.3 s), then the coarse splat, then full detail. Any failure (no manifest, no WebGL 2,
// a file that does not load) hands over to the drawn 3D view through onFallback.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { colors, seats as layoutSeats } from '@tbz/shared';
import { comfort, fetchBytes, loadManifest, pickStill, type Comfort, type HallManifest } from '@tbz/seatview';
import type { RealHallViewer, Stage } from '@tbz/seatview/viewer';
import { useI18n, type Key } from '../lib/i18n';
import { rupees } from '../lib/format';
import type { HallRef } from '../lib/halls';
import { Button, Chip, T } from './ui';
import type { SeatViewProps } from './SeatViewParts';

export interface RealHallProps extends Omit<SeatViewProps, 'visible' | 'hall'> {
  hall: HallRef;
  openedAt: number;
  onFallback(reason: unknown): void;
  onDrawn(): void;
}

function Switch({ testID, on, label, onPress, icon }: { testID: string; on: boolean; label: string; onPress: () => void; icon: string }) {
  return (
    <Pressable testID={testID} role="switch" aria-checked={on} aria-label={label} onPress={onPress}
      style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: on ? colors.gold : colors.line, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
      <View aria-hidden><T size={13} weight="700" color={on ? colors.gold : colors.text}>{icon}</T></View>
      <T size={13} weight="700" color={on ? colors.gold : colors.text}>{label}</T>
    </Pressable>
  );
}

function ComfortCard({ c, seat, row }: { c: Comfort; seat: string; row: string }) {
  const { t } = useI18n();
  const n = (k: Key, v: number) => t(k).replace('{n}', String(v));
  const up = Math.round(c.lookUp);
  const turn = Math.round(c.turn);
  return (
    <View testID="realhall-comfort" style={{ backgroundColor: 'rgba(7,8,12,0.8)', borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, gap: 2, maxWidth: 340 }}>
      <T size={15} weight="800" color={colors.goldSoft}>{t('row')} {row} · {t('seat')} {seat}</T>
      <T size={13}>{c.distance.toFixed(1)} m {t('toScreen')} · {t('viewAngle')} {Math.round(c.fill)}°</T>
      <T size={13}>{up >= 0 ? n('lookUpN', up) : n('lookDownN', -up)} · {c.turnSide === 'none' ? t('turnNone') : n(c.turnSide === 'left' ? 'turnLeftN' : 'turnRightN', turn)}</T>
      <T size={13}>{n('obstructionN', Math.round(c.obstruction))}</T>
      {c.notes.map((note, i) => (
        <T key={i} size={12} color={colors.textMuted}>
          {'deg' in note ? n(note.key, note.deg) : 'pct' in note ? n(note.key, note.pct) : t(note.key)}
        </T>
      ))}
    </View>
  );
}

export function RealHallOpen({ onClose, layout, keys, status, title, titleTe, trailerUrl, cinemaName, screenName, seatPrices, onBookSeat, hall, openedAt, onFallback, onDrawn }: RealHallProps) {
  const { t, lang } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<RealHallViewer | null>(null);
  const closeRef = useRef<{ focus?: () => void } | null>(null);
  const [manifest, setManifest] = useState<HallManifest | null>(null);
  const [stage, setStage] = useState<Stage>('still');
  const [ready, setReady] = useState(false);
  // The still comes from halls.ts, so it shows on the first render, before the manifest arrives (RH-B1).
  const [initialStill] = useState(() => pickStill(hall.stills, layout.rows.map((r) => r.label), keys[0].replace(/\d+$/, ''))?.url ?? null);
  const [still, setStill] = useState<string | null>(initialStill);
  const [seat, setSeat] = useState(keys[0]);
  const [sound, setSound] = useState(false);
  const [lightsUp, setLightsUp] = useState(false);
  const [gyro, setGyro] = useState(false);
  const [gyroNote, setGyroNote] = useState('');
  const [hud, setHud] = useState(true);
  const hudTimer = useRef<number | undefined>(undefined);
  const showHud = useCallback(() => {
    setHud(true);
    window.clearTimeout(hudTimer.current);
    hudTimer.current = window.setTimeout(() => {
      if (document.activeElement === closeRef.current || !document.activeElement?.matches('[data-realhall-controls] :focus-visible')) setHud(false);
    }, 2500);
  }, []);
  useEffect(() => {
    showHud();
    return () => window.clearTimeout(hudTimer.current);
  }, [showHud]);
  const reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const gyroAvailable = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  const mine = useMemo(() => new Set(keys), [keys]);
  const takenKey = Object.entries(status).filter(([k, s]) => s !== 'free' && !mine.has(k)).map(([k]) => k).sort().join(',');
  const taken = useMemo(() => new Set(takenKey ? takenKey.split(',') : []), [takenKey]);
  const fallbackRef = useRef(onFallback);
  fallbackRef.current = onFallback;

  // 1. Manifest, then the still for this seat's row (shown at once), then the viewer code and the splats.
  // The viewer code and the splat files start downloading at once, in parallel with the manifest (coarse ≤ 1.5 s).
  const viewerModule = useMemo(() => import('@tbz/seatview/viewer'), []);

  useEffect(() => {
    let cancelled = false;
    let blobUrl: string | null = null;
    loadManifest(hall.manifestUrl).then((m) => {
      if (cancelled) return;
      setManifest(m);
      const row = seat.replace(/\d+$/, '');
      const s = pickStill(m.stills, layout.rows.map((r) => r.label), row);
      if (s && !initialStill) fetchBytes(s.url).then((b) => {
        if (cancelled) return;
        blobUrl = URL.createObjectURL(new Blob([b], { type: 'image/webp' }));
        setStill(blobUrl);
      }).catch(() => {});
    }).catch((e) => { if (!cancelled) fallbackRef.current(e); });
    return () => { cancelled = true; if (blobUrl) URL.revokeObjectURL(blobUrl); };
    // The still is for the seat the view opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hall.manifestUrl]);

  useEffect(() => {
    if (!manifest) return;
    let cancelled = false;
    viewerModule.then(({ createRealHallViewer }) => {
      if (cancelled || !canvasRef.current) return;
      try {
        viewerRef.current = createRealHallViewer({
          canvas: canvasRef.current, layout, manifest, seat, taken, reducedMotion, openedAt,
          titles: { en: title, te: titleTe }, trailerUrl,
          onStage: (s) => setStage(s),
          onError: (e) => fallbackRef.current(e),
          onGyro: (on) => setGyro(on),
        });
        setReady(true);
        // Gyroscope on by default where no permission prompt is needed (Android); off under reduced motion (section 5).
        const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent;
        if (DOE && typeof DOE.requestPermission !== 'function' && !reducedMotion) viewerRef.current.setGyro(true);
      } catch (e) {
        fallbackRef.current(e);
      }
    }).catch((e) => { if (!cancelled) fallbackRef.current(e); });
    return () => { cancelled = true; viewerRef.current?.dispose(); viewerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest]);

  useEffect(() => { viewerRef.current?.setSeat(seat); }, [seat]);

  // Sound starts inside the tap (iOS Safari): synchronous call into the viewer (M-5).
  const toggleSound = () => { const next = !sound; setSound(next); viewerRef.current?.setSound(next); };
  const toggleLights = () => { const next = !lightsUp; setLightsUp(next); viewerRef.current?.setLightsUp(next); };
  const toggleGyro = () => {
    const v = viewerRef.current;
    if (!v) return;
    setGyroNote('');
    // requestPermission() must run inside this tap on iOS.
    v.setGyro(!gyro).then((on) => { if (!gyro && !on) setGyroNote(t('gyroDenied')); }).catch(() => {});
  };

  // First frame (section 7: ≤ 0.3 s): recorded for the QA harness and as a performance mark.
  const onStillShown = () => {
    const ms = performance.now() - openedAt;
    try { performance.mark('tbz-realhall-still'); } catch { /* old browser */ }
    const w = window as unknown as { __tbzTest?: Record<string, unknown> };
    w.__tbzTest = w.__tbzTest ?? {};
    w.__tbzTest.realHallStillMs = ms;
  };

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = viewerRef.current;
      if (e.key === 'Escape') { e.preventDefault(); onCloseRef.current(); return; }
      showHud();
      if (!v || e.ctrlKey || e.metaKey || e.altKey) return;
      const step = e.shiftKey ? 15 : 5;
      if (e.key === 'ArrowLeft') v.look(-step, 0);
      else if (e.key === 'ArrowRight') v.look(step, 0);
      else if (e.key === 'ArrowUp') v.look(0, step);
      else if (e.key === 'ArrowDown') v.look(0, -step);
      else if (e.key === '0') v.resetLook();
      else if (e.key === 'a' || e.key === 'A') v.lean(-0.05, 0);
      else if (e.key === 'd' || e.key === 'D') v.lean(0.05, 0);
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    const focus = setTimeout(() => closeRef.current?.focus?.(), 50);
    return () => { document.removeEventListener('keydown', onKey); clearTimeout(focus); };
  }, [showHud]);

  const c = useMemo(() => comfort(layout, seat, (k) => taken.has(k), manifest), [layout, seat, taken, manifest]);
  const row = seat.replace(/\d+$/, '');
  const seatLabel = seat.slice(row.length);
  const allSeats = useMemo(() => layoutSeats(layout), [layout]);
  const position = allSeats.find((s) => s.key === seat);
  const alternate = keys.find((k) => k !== keys[0])
    ?? allSeats.find((s) => s.key !== keys[0] && s.key.startsWith(row) && status[s.key] === 'free')?.key;
  const price = seatPrices?.[seat] ?? (position ? layout.tierPrices[position.tier] : undefined);
  const stageText = stage === 'still' ? t('realHallStill') : stage === 'coarse' ? t('realHallCoarse')
    : stage === 'detail' ? t('realHallDetail') : t('realHallFull');
  const glass = { backgroundColor: 'rgba(13,14,19,0.84)', border: '1px solid rgba(255,255,255,.18)', backdropFilter: 'blur(14px)' };
  const hudStyle = { opacity: hud ? 1 : 0, pointerEvents: hud ? 'auto' : 'none', transition: reducedMotion ? undefined : 'opacity 180ms' } as const;
  const label = c ? `${t('realHall')} · ${t('viewFromSeat')} ${seat}: ${t('viewAngle')} ${Math.round(c.fill)}°, ${c.distance.toFixed(1)} m ${t('toScreen')}` : t('realHall');

  return (
    <Modal visible transparent={false} animationType="none" onRequestClose={onClose}>
      <View testID="realhall" accessibilityViewIsModal style={{ flex: 1, backgroundColor: '#000' }}>
        <View style={{ flex: 1, position: 'relative' }}>
          <canvas ref={canvasRef} onPointerDown={showHud} onPointerUp={showHud} onClick={showHud} onFocus={showHud} data-testid="realhall-canvas" tabIndex={0} role="img" aria-label={label}
            style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', outlineColor: colors.gold, cursor: 'grab' }} />
          {still && stage === 'still' ? (
            <img data-testid="realhall-still" src={still} alt={label} draggable={false} onLoad={onStillShown}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
          ) : null}
          {!still && stage === 'still' ? (
            <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' } as never}>
              <T testID="realhall-loading" color={colors.textMuted}>{t('building3d')}</T>
            </View>
          ) : null}
          <div data-realhall-controls onPointerDown={showHud} onFocus={showHud} onBlur={showHud}
            style={{ ...hudStyle, position: 'absolute', zIndex: 1, top: 'max(10px, env(safe-area-inset-top))', left: 10, right: 10 }}>
            <div style={{ ...glass, display: 'flex', alignItems: 'center', gap: 8, padding: 7, borderRadius: 24 }}>
              <Pressable ref={closeRef as never} testID="realhall-close" accessibilityRole="button" accessibilityLabel={t('close')} onPress={onClose}
                style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
                <T size={18} weight="700">✕</T>
              </Pressable>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={14} weight="800" numberOfLines={2}>{t('viewFromSeat')} {seat} • {[cinemaName, screenName].filter(Boolean).join(' ') || (lang === 'te' && titleTe ? titleTe : title)}</T>
                <T size={11} color={colors.goldSoft}>{t('eyeLevel70')}</T>
              </View>
            </div>
          </div>

          <div data-realhall-controls onPointerDown={showHud} onFocus={showHud} onBlur={showHud}
            style={{ ...glass, ...hudStyle, position: 'absolute', zIndex: 1, bottom: 'max(10px, env(safe-area-inset-bottom))', left: 10, right: 10, borderRadius: 20, padding: 10 }}>
            <View style={{ gap: 6 }}>
              <T size={12} color={colors.goldSoft}>{seat}{position ? ` • ${t(position.tier)}` : ''}{price !== undefined ? ` (${rupees(price)})` : ''}</T>
              {onBookSeat ? <Button testID="realhall-book" label={t('bookThisSeat')} disabled={status[seat] !== 'free'} onPress={() => onBookSeat(seat)} style={{ minHeight: 44 }} /> : null}
              <ScrollView horizontal contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
                {alternate ? <Switch testID="realhall-compare" on={seat !== keys[0]} label={t('compareSeats')} icon="↔" onPress={() => setSeat((key) => key === keys[0] ? alternate : keys[0])} /> : null}
                {keys.length > 1 ? keys.map((key) => <Chip key={key} testID={`realhall-seat-${key}`} label={key} active={key === seat} onPress={() => setSeat(key)} />) : null}
                {gyroAvailable ? <Switch testID="realhall-gyro" on={gyro} label={t('moveDevice')} icon="↻" onPress={toggleGyro} /> : null}
                <Switch testID="realhall-sound" on={sound} label={t('sound')} icon={sound ? '♪' : '♩'} onPress={toggleSound} />
                <Switch testID="realhall-lights" on={lightsUp} label={t('lightsUp')} icon="☼" onPress={toggleLights} />
                <Chip testID="realhall-drawn" label={t('drawnView')} onPress={onDrawn} />
              </ScrollView>
              {gyroNote ? <T size={12} color={colors.warning}>{gyroNote}</T> : null}
              <T testID="realhall-stage" size={11} color={colors.textMuted}>{ready ? stageText : t('realHallStill')}</T>
              {manifest?.capture.synthetic ? <T size={11} color={colors.textMuted}>{t('realHallSample')}</T> : null}
              {c ? <details>
                <summary data-testid="realhall-comfort-toggle" style={{ color: colors.textMuted, fontSize: 12 }}>{t('viewAngle')}</summary>
                <ComfortCard c={c} seat={seatLabel} row={row} />
              </details> : null}
            </View>
          </div>
        </View>
      </View>
    </Modal>
  );
}
