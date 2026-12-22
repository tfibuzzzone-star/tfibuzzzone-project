// Fonts for the web build (and the WordPress plugin ZIP): WOFF2 files made by platform/scripts/subset-fonts.sh.
// Inter keeps Latin, punctuation, ₹ and the UI symbols; Noto Sans Telugu keeps every glyph and shaping feature.
// About 470 KB for all ten instead of 2.6 MB of TTFs, so the plugin ZIP stays under the 2 MB upload limit (B-008).
// Same family names as src/lib/fonts.ts (native), so <T> in components/ui.tsx works unchanged.
//
// G-03 B-013: the faces are declared with CSS @font-face instead of being loaded up front with expo-font. The
// browser then downloads only the faces the page actually uses, when it first draws text in them (a Telugu face
// only once Telugu text is on screen), instead of all ten files (470 KB) competing with the page's data on a slow
// phone. font-display: fallback keeps the system font if a face is not there within ~100 ms, and swaps it in during
// the next 3 s at most.
import { whenBootDone } from './boot';

const faces: Record<string, string> = {
  Inter_400Regular: require('../../assets/fonts/Inter_400Regular.woff2'),
  Inter_600SemiBold: require('../../assets/fonts/Inter_600SemiBold.woff2'),
  Inter_700Bold: require('../../assets/fonts/Inter_700Bold.woff2'),
  Inter_800ExtraBold: require('../../assets/fonts/Inter_800ExtraBold.woff2'),
  Inter_900Black: require('../../assets/fonts/Inter_900Black.woff2'),
  NotoSansTelugu_400Regular: require('../../assets/fonts/NotoSansTelugu_400Regular.woff2'),
  NotoSansTelugu_600SemiBold: require('../../assets/fonts/NotoSansTelugu_600SemiBold.woff2'),
  NotoSansTelugu_700Bold: require('../../assets/fonts/NotoSansTelugu_700Bold.woff2'),
  NotoSansTelugu_800ExtraBold: require('../../assets/fonts/NotoSansTelugu_800ExtraBold.woff2'),
  NotoSansTelugu_900Black: require('../../assets/fonts/NotoSansTelugu_900Black.woff2'),
};

function declareFonts() {
  if (typeof document === 'undefined' || document.getElementById('tbz-fonts')) return;
  const style = document.createElement('style');
  style.id = 'tbz-fonts';
  style.textContent = Object.entries(faces)
    .map(([family, uri]) => `@font-face{font-family:"${family}";src:url("${typeof uri === 'string' ? uri : (uri as any)?.uri ?? ''}") format("woff2");font-display:fallback}`)
    .join('\n');
  document.head.appendChild(style);
}
// While the boot shell is on screen its page data and the app bundle come first. The faces follow once the app's
// page has been painted (with the same system font as the boot shell, so the hand-over changes nothing on screen);
// then they swap in on the same text.
const afterPaint = () => {
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f: () => void) => setTimeout(f, 16);
  raf(() => raf(() => setTimeout(declareFonts, 250)));
};
whenBootDone(afterPaint);

/** Nothing for expo-font to load on the web: the @font-face rules above do it on demand. */
export const appFonts = {};
