import { useEffect } from 'react';
import { Link, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { appFonts } from '../src/lib/fonts';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { colors } from '@tbz/shared';
import { I18nProvider, useI18n } from '../src/lib/i18n';
import { T } from '../src/components/ui';
import { acknowledgeBookingMount, BookingErrorBoundary } from '../src/components/Recovery';
import { bootDone } from '../src/lib/boot';
import { warmStart } from '../src/lib/api';

// Not on My bookings or a ticket: those open from device storage alone and must make no API call (offline, T-032).
const startPath = typeof window !== 'undefined' && window.location ? window.location.pathname + window.location.search : '';
if (!/(\/|%2F)(bookings|ticket)(\/|%2F|$|\?|&)/i.test(startPath)) warmStart();

function HeaderRight() {
  const { lang, setLang, t } = useI18n();
  // Phones: the header keeps Search, My bookings and the language toggle; Cinemas is on the home page instead.
  const compact = useWindowDimensions().width < 480;
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginRight: 12 }}>
      <Link href="/search" asChild>
        <Pressable testID="nav-search" accessibilityRole="link" accessibilityLabel={t('search')} style={{ paddingHorizontal: 6, paddingVertical: 8, minWidth: 32, alignItems: 'center' }}>
          <T size={22} weight="700" color={colors.gold}>⌕</T>
        </Pressable>
      </Link>
      {compact ? null : (
        <Link href="/cinemas" asChild>
          <Pressable accessibilityRole="link" style={{ paddingHorizontal: 6, paddingVertical: 8 }}><T size={14} weight="600">{t('cinemas')}</T></Pressable>
        </Link>
      )}
      <Link href="/bookings" asChild>
        <Pressable testID="nav-bookings" accessibilityRole="link" style={{ paddingHorizontal: 6, paddingVertical: 8 }}><T size={14} weight="600">{t('myBookings')}</T></Pressable>
      </Link>
      <Pressable testID="lang-toggle" accessibilityRole="button" accessibilityLabel={lang === 'en' ? 'తెలుగులో చూడండి' : 'View in English'}
        onPress={() => setLang(lang === 'en' ? 'te' : 'en')}
        style={{ borderWidth: 1, borderColor: colors.gold, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
        <T size={13} weight="700" color={colors.gold}>{lang === 'en' ? 'తెలుగు' : 'English'}</T>
      </Pressable>
    </View>
  );
}

function Brand() {
  // On phones the header also holds Cinemas, My bookings and the language toggle, so the wordmark shows "TBZ" only.
  // The accessible name still contains the visible text (B-001).
  const compact = useWindowDimensions().width < 480;
  return (
    <Link href="/" asChild>
      <Pressable accessibilityRole="link" accessibilityLabel="TBZ Cinemas, home" style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <T size={20} weight="900" color={colors.gold} style={{ letterSpacing: 2 }}>TBZ{' '}</T>
        {compact ? null : <T size={14} weight="600" color={colors.textMuted} style={{ letterSpacing: 3 }}>CINEMAS</T>}
      </Pressable>
    </Link>
  );
}

export function ErrorBoundary(props: { error: Error; retry: () => void }) {
  useEffect(() => { bootDone(); }, []);
  return <BookingErrorBoundary {...props} />;
}

export default function RootLayout() {
  useEffect(acknowledgeBookingMount, []);
  const [loaded, failed] = useFonts(appFonts);
  // Web paints straight away with the system font stack and swaps fonts in (fonts.web.ts); native waits for them.
  if (!loaded && !failed && Platform.OS !== 'web') return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <I18nProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text, headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg }, headerTitle: () => <Brand />, headerRight: () => <HeaderRight />, headerBackButtonDisplayMode: 'minimal',
      }} />
    </I18nProvider>
  );
}
