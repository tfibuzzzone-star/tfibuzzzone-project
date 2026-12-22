import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type DimensionValue, type TextStyle, type ViewStyle } from 'react-native';
import { colors, radius } from '@tbz/shared';
import { useI18n } from '../lib/i18n';
import { errorInfo, type Subject } from '../lib/errors';

export function Page({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const inner = <View style={styles.inner}>{children}</View>;
  return scroll ? <ScrollView style={styles.page} contentContainerStyle={{ paddingBottom: 120 }}>{inner}</ScrollView> : <View style={styles.page}>{inner}</View>;
}

const FAMILY_SUFFIX = { '400': '400Regular', normal: '400Regular', '500': '600SemiBold', '600': '600SemiBold', '700': '700Bold', bold: '700Bold', '800': '800ExtraBold', '900': '900Black' } as const;
const TELUGU = /[\u0C00-\u0C7F]/;
function hasTelugu(node: ReactNode): boolean {
  if (typeof node === 'string') return TELUGU.test(node);
  if (Array.isArray(node)) return node.some(hasTelugu);
  return false;
}

export function T({ children, size = 16, weight = '400', color = colors.text, style, numberOfLines, testID, onPress }: { children: ReactNode; size?: number; weight?: TextStyle['fontWeight']; color?: string; style?: TextStyle; numberOfLines?: number; testID?: string; onPress?: () => void }) {
  const w = String(weight) as keyof typeof FAMILY_SUFFIX;
  const telugu = hasTelugu(children);
  const face = (telugu ? 'NotoSansTelugu_' : 'Inter_') + (FAMILY_SUFFIX[w] ?? '400Regular');
  const fontFamily = Platform.OS === 'web' ? `${face}, System` : face; // web: system font until the face has loaded
  return <Text testID={testID} onPress={onPress} numberOfLines={numberOfLines} style={[{ color, fontSize: size, fontFamily, lineHeight: Math.round(size * (telugu ? 1.6 : 1.4)) }, style]}>{children}</Text>;
}

export function Button({ label, onPress, kind = 'primary', disabled, busy, testID, style }: { label: string; onPress: () => void; kind?: 'primary' | 'ghost'; disabled?: boolean; busy?: boolean; testID?: string; style?: ViewStyle }) {
  const primary = kind === 'primary';
  return (
    <Pressable testID={testID} accessibilityRole="button" disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [styles.button, primary ? styles.primary : styles.ghost, (disabled || busy) && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.98 }] }, style]}>
      {busy ? <ActivityIndicator color={primary ? colors.bg : colors.gold} /> : <T weight="700" color={primary ? colors.bg : colors.gold}>{label}</T>}
    </Pressable>
  );
}

export function Chip({ label, active, onPress, sub, testID, onHover, accent }: { label: string; active?: boolean; onPress?: () => void; sub?: string; testID?: string; onHover?: () => void; accent?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress}
      onHoverIn={onHover} onFocus={onHover} onPressIn={onHover}
      style={({ pressed, hovered }: any) => [styles.chip, accent && !active ? { borderColor: accent } : null, hovered && !active ? { borderColor: colors.gold } : null, active && styles.chipActive, pressed && { opacity: 0.8 }]}>
      <T size={14} weight="600" color={active ? colors.bg : colors.text}>{label}</T>
      {sub ? <T size={11} color={active ? colors.bg : colors.textMuted}>{sub}</T> : null}
    </Pressable>
  );
}

/** One shimmering placeholder block. Pulses gently; stays still when the device asks for reduced motion. */
export function Bone({ width = '100%', height = 16, r = 8, style }: { width?: DimensionValue; height?: DimensionValue; r?: number; style?: ViewStyle }) {
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!live || reduce) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]));
      loop.start();
    });
    return () => { live = false; loop?.stop(); };
  }, [pulse]);
  return <Animated.View style={[{ width, height, borderRadius: r, backgroundColor: colors.surfaceRaised, opacity: pulse }, style]} />;
}

/** Skeleton wrapper: announces "Loading" once to screen readers; children are the placeholder layout. */
export function Skeleton({ children, testID = 'skeleton' }: { children: ReactNode; testID?: string }) {
  const { t } = useI18n();
  return <View testID={testID} accessibilityRole="progressbar" accessibilityLabel={t('loading')} aria-busy style={{ gap: 20 }}>{children}</View>;
}

/** Generic page skeleton: a title, a line and a few cards (used where no screen-specific skeleton exists). */
export function Loading() {
  return (
    <Skeleton>
      <Bone width="60%" height={30} />
      <Bone width="40%" height={14} />
      {[0, 1, 2].map((i) => <Bone key={i} height={76} r={radius.card} />)}
    </Skeleton>
  );
}

export interface Recovery { label: string; onPress: () => void; testID?: string }

/**
 * Error state with a plain-language title and body (EN + TE) and at least one recovery button (G-13).
 * The first action is the primary one.
 */
export function ErrorState({ error, subject, actions }: { error: unknown; subject?: Subject; actions: Recovery[] }) {
  const { t } = useI18n();
  const info = errorInfo(error, subject);
  return (
    <View testID="error-state" style={[styles.card, { borderColor: info.kind === 'offline' || info.kind === 'busy' ? colors.warning : colors.danger, gap: 12, padding: 20 }]} accessibilityRole="alert">
      <T testID={`error-${info.kind}`} size={19} weight="800">{t(info.title)}</T>
      <T color={colors.textMuted}>{t(info.body)}</T>
      <View style={styles.row}>
        {actions.map((a, i) => <Button key={a.label} testID={a.testID ?? (i === 0 ? 'error-action' : undefined)} kind={i === 0 ? 'primary' : 'ghost'} label={a.label} onPress={a.onPress} />)}
      </View>
    </View>
  );
}

export function DemoBanner() {
  const { t } = useI18n();
  return <View style={styles.demo}><T size={12} color={colors.warning}>{t('demoNotice')}</T></View>;
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  inner: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 16, gap: 20, paddingTop: 12 },
  button: { minHeight: 48, paddingHorizontal: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.gold },
  ghost: { borderWidth: 1, borderColor: colors.gold },
  chip: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center' },
  chipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: 16 },
  demo: { borderWidth: 1, borderColor: '#5a4718', backgroundColor: '#1c170a', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
});
