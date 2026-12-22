// One saved ticket with its QR code (T-032). Reads device storage only, so it opens without the API (offline).
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, type SavedBooking } from '@tbz/shared';
import { useI18n } from '../../src/lib/i18n';
import { findBooking } from '../../src/lib/bookings';
import { Button, Loading, Page, T, styles } from '../../src/components/ui';
import { Ticket } from '../../src/components/Ticket';

export default function TicketPage() {
  const { ref } = useLocalSearchParams<{ ref: string }>();
  const { t } = useI18n();
  const [booking, setBooking] = useState<SavedBooking | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setBooking(undefined);
    findBooking(String(ref ?? '')).then((b) => { if (live) setBooking(b); });
    return () => { live = false; };
  }, [ref]);

  if (booking === undefined) return <Page><Loading /></Page>;
  return (
    <Page>
      {booking ? <Ticket booking={booking} /> : (
        <View testID="ticket-missing" style={[styles.card, { gap: 8 }]}>
          <T weight="700">{t('ticketNotFound')}</T>
          <T size={14} color={colors.textMuted}>{String(ref ?? '')}</T>
        </View>
      )}
      <Button kind="ghost" label={t('myBookings')} onPress={() => router.push('/bookings')} />
    </Page>
  );
}
