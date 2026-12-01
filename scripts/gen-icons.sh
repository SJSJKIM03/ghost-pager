#!/usr/bin/env bash
# Rasterize app/public/icons/icon.svg into the PWA icons (run once; the PNGs are committed).
# Needs ImageMagick (convert) with an SVG delegate.
set -euo pipefail
cd "$(dirname "$0")/../app/public/icons"

convert -background none -density 384 icon.svg -resize 512x512 icon-512.png
convert -background none -density 384 icon.svg -resize 192x192 icon-192.png
convert -background none -density 384 icon.svg -resize 180x180 apple-touch-icon.png

# Maskable: full-bleed background, artwork shrunk into the 80 % safe zone.
sed -e 's|<rect width="512" height="512" rx="112" fill="url(#bg)"/>|<rect width="512" height="512" fill="url(#bg)"/>|' \
    -e 's|<g id="art">|<g id="art" transform="translate(256 262) scale(0.78) translate(-256 -262)">|' \
    icon.svg > /tmp/ghost-pager-maskable.svg
convert -background none -density 384 /tmp/ghost-pager-maskable.svg -resize 512x512 maskable-512.png
rm -f /tmp/ghost-pager-maskable.svg

ls -l *.png
