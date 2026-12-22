// Native (iOS/Android) fallback for the 3D view from a seat. The web build uses SeatView.web.tsx (WebGL).
import { Modal, View } from 'react-native';
import { colors } from '@tbz/shared';
import { seatFacts } from '@tbz/seatview';
import { useI18n } from '../lib/i18n';
import { Button, T, styles } from './ui';
import { FactsCard, type SeatViewProps } from './SeatViewParts';

export type { SeatViewProps };

export function SeatViewModal({ visible, onClose, layout, keys, status }: SeatViewProps) {
  const { t } = useI18n();
  const facts = keys[0] ? seatFacts(layout, keys[0], (k) => (status[k] ?? 'free') !== 'free' && !keys.includes(k)) : null;
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' }}>
        <View style={[styles.card, { gap: 14, margin: 16 }]}>
          <T size={19} weight="800">{t('viewFromSeat')}</T>
          <T color={colors.textMuted}>{t('appOnlyWeb')}</T>
          {facts ? <FactsCard facts={facts} /> : null}
          <Button label={t('close')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
