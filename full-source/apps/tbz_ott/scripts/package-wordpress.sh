#!/usr/bin/env bash
set -euo pipefail
destination=${1:-/tmp/tbz-ott.zip}
staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
plugin="$staging/tbz-ott"
mkdir -p "$plugin/assets" "$plugin/media"
npm run build
cp wordpress/tbz-ott.php "$plugin/"
cp dist/app.css dist/app.js "$plugin/assets/"
cp -R dist/assets dist/chunks "$plugin/assets/"
find "$plugin/assets" -name '*.br' -delete
cp media/big-buck-bunny.jpg media/big-buck-bunny-poster.jpg "$plugin/media/"
ffmpeg -nostdin -hide_banner -loglevel error -y -i media/big-buck-bunny.mp4 \
  -map 0:v:0 -map 0:a:0 -vf 'scale=640:360,setsar=1,fps=24' -c:v libx264 \
  -preset veryfast -threads 3 -b:v 165k -maxrate 190k -bufsize 380k -pix_fmt yuv420p \
  -c:a aac -b:a 64k -ac 2 -movflags +faststart "$plugin/media/big-buck-bunny.mp4"
(cd "$staging" && zip -q -r "$destination" tbz-ott)
stat -c '%s bytes' "$destination"
sha256sum "$destination"
