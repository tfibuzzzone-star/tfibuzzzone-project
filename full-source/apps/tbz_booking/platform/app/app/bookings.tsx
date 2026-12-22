// My bookings (T-032): tickets saved on this device. Reads device storage only, so it works without the API.
import { Link, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, splitBookings, type SavedBooking } from '@tbz/shared';
import { useI18n } from '../src/lib/i18n';
import { useSavedBookings } from '../src/lib/bookings';
import { day, rupees, seatSort, time } from '../src/lib/format';
import { Button, Loading, Page, T, styles } from '../src/components/ui';

function BookingRow({ booking, past }: { booking: SavedBooking; past?: boolean }) {
  const { t, lang } = useI18n();
  const title = lang === 'te' && booking.titleTe ? booking.titleTe : booking.title;
  return (
    <Link href={`/ticket/${encodeURIComponent(booking.reference)}`} asChild>
      <Pressable testID={`booking-${booking.reference}`} accessibilityRole="link"
        style={StyleSheet.flatten([styles.card, { gap: 4 }, past ? { backgroundColor: colors.bg } : null])}>
        <T size={19} weight="800">{title}</T>
        <T color={colors.textMuted}>{booking.theatre} · {booking.screen}</T>
        <T weight="700" color={past ? colors.textMuted : colors.text}>{day(booking.startsAt)} · {time(booking.startsAt)}</T>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <T size={14} color={colors.goldSoft}>{seatSort(booking.seats).join(', ')} · {booking.seats.length} {t('seatsCount')} · {rupees(booking.total)}</T>
          <T size={14} weight="700" style={{ letterSpacing: 1 }}>{booking.reference}</T>
        </View>
      </Pressable>
    </Link>
  );
}

export default function MyBookings() {
  const { t } = useI18n();
  const bookings = useSavedBookings();
  if (!bookings) return <Page><Loading /></Page>;
  const { upcoming, past } = splitBookings(bookings);
  return (
    <Page>
      <T size={30} weight="900" style={{ letterSpacing: -0.5 }}>{t('myBookings')}</T>
      {!bookings.length ? (
        <View testID="bookings-empty" style={[styles.card, { gap: 12 }]}>
          <T weight="700">{t('noBookings')}</T>
          <T size={14} color={colors.textMuted}>{t('noBookingsSub')}</T>
          <Button label={t('bookTickets')} onPress={() => router.push('/')} />
        </View>
      ) : null}
      {upcoming.length ? (
        <View testID="bookings-upcoming" style={{ gap: 10 }}>
          <T size={19} weight="800" color={colors.gold}>{t('upcoming')}</T>
          {upcoming.map((b) => <BookingRow key={b.reference} booking={b} />)}
        </View>
      ) : null}
      {past.length ? (
        <View testID="bookings-past" style={{ gap: 10 }}>
          <T size={19} weight="800" color={colors.textMuted}>{t('pastBookings')}</T>
          {past.map((b) => <BookingRow key={b.reference} booking={b} past />)}
        </View>
      ) : null}
    </Page>
  );
}
