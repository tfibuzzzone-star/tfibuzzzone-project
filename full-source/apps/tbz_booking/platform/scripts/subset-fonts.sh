#!/usr/bin/env bash
# B-008: web fonts for the app (and the WordPress plugin ZIP) as small WOFF2 files.
# The output in platform/app/assets/fonts/ is committed, so builds and CI do not need this tool.
# Rerun only when the font packages or the needed characters change:
#   pip install fonttools brotli && bash platform/scripts/subset-fonts.sh
# Inter: Latin (incl. Latin Extended A/B, combining marks) + punctuation, ₹ and the symbol blocks the UI uses
#        (arrows, maths, geometric shapes, misc symbols, dingbats), default OpenType features + tnum/case.
# Noto Sans Telugu: every glyph and every OpenType feature (Telugu shaping needs them all), only converted to WOFF2.
# Native (iOS/Android) keeps the full TTFs from the @expo-google-fonts packages (app/src/lib/fonts.ts).
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
pkgs="$here/node_modules/@expo-google-fonts"
out="$here/app/assets/fonts"
mkdir -p "$out"
for w in 400Regular 600SemiBold 700Bold 800ExtraBold 900Black; do
  pyftsubset "$pkgs/inter/$w/Inter_$w.ttf" --flavor=woff2 --output-file="$out/Inter_$w.woff2" \
    --unicodes='U+0000-024F,U+0300-036F,U+2000-206F,U+20A0-20CF,U+2100-214F,U+2190-21FF,U+2200-22FF,U+25A0-25FF,U+2600-26FF,U+2700-27BF' \
    --layout-features+=tnum,case
  pyftsubset "$pkgs/noto-sans-telugu/$w/NotoSansTelugu_$w.ttf" --flavor=woff2 --output-file="$out/NotoSansTelugu_$w.woff2" \
    --unicodes='*' --glyphs='*' --layout-features='*' --name-IDs='*' --notdef-outline
done
ls -l "$out"
