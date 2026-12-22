import { Component, useEffect, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { colors } from '@tbz/shared';

type RecoveryWindow = Window & { __tbzRecovery?: { mounted(): void } };

export function acknowledgeBookingMount() {
  if (Platform.OS === 'web') (window as RecoveryWindow).__tbzRecovery?.mounted();
}

export function errorDetail(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? 'The browser did not provide error details.');
}

export function RecoveryPanel({ title, error, action, label }: {
  title: string; error: unknown; action: () => void; label: string;
}) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 24, gap: 16 }} testID="tbz-recovery">
      <Text accessibilityRole="alert" style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>{title}</Text>
      <Text selectable style={{ color: colors.goldSoft, fontSize: 15 }}>{errorDetail(error)}</Text>
      <Pressable accessibilityRole="button" onPress={action} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 14, borderRadius: 8, backgroundColor: colors.gold }}>
        <Text style={{ color: colors.bg, fontWeight: '700' }}>{label}</Text>
      </Pressable>
    </ScrollView>
  );
}

export function BookingErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(acknowledgeBookingMount, []);
  return <RecoveryPanel title="TBZ Booking could not open this page" error={error}
    action={Platform.OS === 'web' ? () => window.location.reload() : retry} label="Try again" />;
}

type BoundaryProps = { children: ReactNode; fallback(error: unknown): ReactNode };

export class RecoveryBoundary extends Component<BoundaryProps, { failure?: { error: unknown } }> {
  state: { failure?: { error: unknown } } = {};
  static getDerivedStateFromError(error: unknown) { return { failure: { error } }; }
  render() {
    return this.state.failure ? this.props.fallback(this.state.failure.error) : this.props.children;
  }
}
