import { Image, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '@tbz/shared';
import { palette } from '../lib/format';
import { T } from './ui';

/**
 * Poster artwork at a fixed 2:3 size (the box is reserved before anything loads, so nothing shifts: CLS).
 * With a poster URL the image fades in over the generated art; without one the generated cinematic art is the poster
 * (no third-party artwork until rights are in place).
 */
export function Poster({ id, title, titleTe, width, certificate, uri, glow }: { id: string; title: string; titleTe?: string; width: number; certificate?: string; uri?: string | null; glow?: string }) {
  const [a, b, c] = palette(id);
  const height = Math.round(width * 1.5);
  return (
    <View style={{ width, height, borderRadius: 14, ...(glow ? { shadowColor: glow, shadowOpacity: 0.9, shadowRadius: 40, shadowOffset: { width: 0, height: 12 } } : {}) }}>
      <LinearGradient colors={[a, b, c]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }}
        style={{ width, height, borderRadius: 14, padding: Math.max(10, width * 0.07), justifyContent: 'flex-end', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
        <View style={{ position: 'absolute', top: -width * 0.3, right: -width * 0.3, width: width * 0.9, height: width * 0.9, borderRadius: width, backgroundColor: 'rgba(255,255,255,0.08)' }} />
        {titleTe ? <T size={Math.max(14, width * 0.11)} weight="800" color={colors.goldSoft} numberOfLines={2}>{titleTe}</T> : null}
        <T size={Math.max(12, width * 0.085)} weight="700" numberOfLines={2} style={{ textTransform: 'uppercase', letterSpacing: 1 }}>{title}</T>
        {uri ? <Image source={{ uri }} resizeMode="cover" accessibilityIgnoresInvertColors style={{ position: 'absolute', top: 0, left: 0, width, height }} /> : null}
        {certificate ? <View style={{ position: 'absolute', top: 10, left: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 4, paddingHorizontal: 5 }}><T size={10} weight="700">{certificate}</T></View> : null}
      </LinearGradient>
    </View>
  );
}
