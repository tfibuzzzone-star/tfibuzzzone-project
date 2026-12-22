// Ticket card with QR code (T-032). Renders only from a SavedBooking, so a saved ticket needs no API (offline).
// Used by the confirmed state of app/show/[id].tsx and by app/ticket/[ref].tsx.
import { Platform, View } from 'react-native';
import { colors, ticketQrPayload, type SavedBooking } from '@tbz/shared';
import { useI18n } from '../lib/i18n';
import { day, rupees, seatSort, time } from '../lib/format';
import { T, styles } from './ui';
import { QrCode } from './QrCode';

/** True when the web app already runs from the home screen (installed), so the hint is not needed. */
function standalone(): boolean {
  try { return typeof window !== 'undefined' && !!window.matchMedia?.('(display-mode: standalone)').matches; } catch { return false; }
}

export function Ticket({ booking, confirmed, saved }: { booking: SavedBooking; confirmed?: boolean; saved?: boolean | null }) {
  const { t, lang } = useI18n();
  const title = lang === 'te' && booking.titleTe ? booking.titleTe : booking.title;
  return (
    <View testID="ticket" style={[styles.card, { borderColor: colors.gold, gap: 10, alignSelf: 'center', width: '100%', maxWidth: 440 }]}>
      {confirmed ? <T size={13} weight="700" color={colors.success}>✓ {t('bookingConfirmed')}</T> : null}
      <T size={26} weight="900">{title}</T>
      <T color={colors.textMuted}>{booking.theatre} · {booking.screen}</T>
      <T weight="700">{day(booking.startsAt)} · {time(booking.startsAt)}</T>
      <T testID="ticket-seats" size={22} weight="800" color={colors.goldSoft}>{seatSort(booking.seats).join('  ')}</T>
      <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.line, marginVertical: 6 }} />
      <View style={{ alignItems: 'center', paddingVertical: 4 }}>
        <QrCode testID="ticket-qr" value={ticketQrPayload(booking.reference)} size={200} label={`${t('qrLabel')} ${booking.reference}`} />
      </View>
      <T size={12} color={colors.textMuted}>{t('bookingRef')}</T>
      <T testID="booking-ref" size={24} weight="900" style={{ letterSpacing: 2 }}>{booking.reference}</T>
      <T>{t('total')}: {rupees(booking.total)}</T>
      <T size={12} color={colors.warning}>{t('ticketNote')}</T>
      {saved === true ? <T testID="ticket-saved" size={12} color={colors.success}>{t('savedOnDevice')}</T> : null}
      {saved === false ? <T testID="ticket-not-saved" size={12} color={colors.warning}>{t('notSaved')}</T> : null}
      {Platform.OS === 'web' && !standalone() ? <T testID="add-to-home" size={12} color={colors.textMuted}>{t('addToHome')}</T> : null}
    </View>
  );
}
