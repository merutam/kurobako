#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Kurobako contributors

# Derives the raster icons from public/favicon.svg, the mark the pages draw
# (components/icons.tsx): its dark variant, in tokens.css's night colors, so
# the icon is the same in a tab, on a home screen and on the page. Needs
# ImageMagick 7 (`magick`) with an SVG renderer (Inkscape or librsvg).
#   public/favicon.ico          browsers that skip the SVG: 16, 32, 48 and
#                               64 px on the dark page color
#   public/apple-touch-icon.png iOS home screen: 180 px, opaque, with a margin
#                               for the rounded corners iOS draws
#   public/logo.png             128 px, transparent
#   public/icon-192.png         the installed app (manifest.webmanifest): 192
#   public/icon-512.png         and 512 px, opaque, with a margin
#   public/icon-maskable.png    512 px for Android's shaped icons: the drawing
#                               within the central circle a mask always keeps
set -eu
cd "$(dirname "$0")/../public"
background="#14121a" # the page at night (tokens.css --bg)

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# The dark variant with its colors written out: not every renderer reads
# custom properties or a prefers-color-scheme query.
sed -e '/<style>/,/<\/style>/d' \
  -e 's/currentColor/#efeae0/g' \
  -e 's/var(--mark-accent)/#e8b04f/g' \
  -e 's/var(--mark-bg)/#14121a/g' \
  -e 's/var(--mark-top)/#333036/g' \
  -e 's/var(--mark-side)/#232128/g' \
  favicon.svg >"$tmp/mark.svg"

# The mark at `size` px, transparent.
mark() {
  magick -background none -density 1200 "$tmp/mark.svg" -resize "$1x$1" "$2"
}
# The mark at `size` px, centered on an opaque `canvas`-px square.
framed() {
  mark "$1" "$tmp/framed.png"
  magick "$tmp/framed.png" -background "$background" -gravity center -extent "$2x$2" \
    -alpha remove -alpha off -strip -define png:compression-level=9 "$3"
}

for size in 16 32 48 64; do framed "$size" "$size" "$tmp/$size.png"; done
magick "$tmp/16.png" "$tmp/32.png" "$tmp/48.png" "$tmp/64.png" favicon.ico
mark 128 "$tmp/logo.png"
magick "$tmp/logo.png" -strip -define png:compression-level=9 logo.png
framed 150 180 apple-touch-icon.png
framed 160 192 icon-192.png
framed 432 512 icon-512.png
# 288 px: its corners stay inside the 80% circle (410 px across) every mask keeps.
framed 288 512 icon-maskable.png
echo "Wrote public/favicon.ico, apple-touch-icon.png, logo.png and the app's icons."
