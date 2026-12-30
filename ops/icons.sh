#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Kurobako contributors

# Derives the raster icons, in tokens.css's night colors. The installed app's
# are the mark the pages draw (src/web/client/shared/mark.js), so it opens with
# the same drawing it then shows. Only a tab's icon is public/favicon.svg, drawn
# simpler to read at 16 px. Needs Bun and ImageMagick 7 (`magick`) with an SVG
# renderer (Inkscape or librsvg).
#   public/favicon.ico          browsers that skip the SVG: 16, 32, 48 and
#                               64 px, transparent like the SVG
#   public/apple-touch-icon.png iOS home screen: 180 px, opaque, with a margin
#                               for the rounded corners iOS draws
#   public/logo.png             128 px, transparent, with a dark outline so it
#                               reads on a light ground too
#   public/icon-192.png         the installed app (manifest.webmanifest): 192
#   public/icon-512.png         and 512 px, opaque, with a margin
#   public/icon-maskable.png    512 px for Android's shaped icons: the drawing
#                               within the central circle a mask always keeps
set -eu
cd "$(dirname "$0")/../public"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# tokens.css at night, with layout.css's .mark mixes worked out: not every
# renderer reads custom properties or color-mix().
background="#131312" # --bg
ink="#ece9e2"        # --ink
lid="#31312f"        # 14% of the ink over the ground
right="#222221"      # 7%
cursor="#ffb09f"     # --kind-pdf

# The page's mark, cut as close as favicon.svg.
bun --no-env-file -e '
  import { mark } from "../src/web/client/shared/mark.js";
  console.log(mark(107));
' | sed \
  -e "s/<svg /<svg xmlns=\"http:\/\/www.w3.org\/2000\/svg\" /" \
  -e 's/viewBox="0 0 120 120"/viewBox="6.5 6.6 107 107"/' \
  -e "s/currentColor/$ink/g" \
  -e "s/class=\"lid\"/fill=\"$lid\"/g" \
  -e "s/class=\"left\"/fill=\"$background\"/" \
  -e "s/class=\"right\"/fill=\"$right\"/" \
  -e "s/class=\"cursor\"/fill=\"$cursor\" stroke=\"$cursor\"/" \
  >"$tmp/mark.svg"
# The same over its own silhouette, thicker.
sed -E \
  -e "s/(<svg [^>]*>)(.*)<\/svg>/\1<style>.outline *{fill:$background;stroke:$background;stroke-width:14}<\/style><g class=\"outline\">\2<\/g>\2<\/svg>/" \
  "$tmp/mark.svg" >"$tmp/outlined.svg"

# `svg` at `size` px, transparent.
draw() {
  magick -background none -density 1200 "$1" -resize "$2x$2" "$3"
}
# The page's mark at `size` px, centered on an opaque `canvas`-px square.
framed() {
  draw "$tmp/mark.svg" "$1" "$tmp/framed.png"
  magick "$tmp/framed.png" -background "$background" -gravity center -extent "$2x$2" \
    -alpha remove -alpha off -strip -define png:compression-level=9 "$3"
}

for size in 16 32 48 64; do draw favicon.svg "$size" "$tmp/$size.png"; done
magick "$tmp/16.png" "$tmp/32.png" "$tmp/48.png" "$tmp/64.png" favicon.ico
draw "$tmp/outlined.svg" 128 "$tmp/logo.png"
magick "$tmp/logo.png" -strip -define png:compression-level=9 logo.png
framed 150 180 apple-touch-icon.png
framed 160 192 icon-192.png
framed 432 512 icon-512.png
# 288 px: its corners stay inside the 80% circle (410 px across) every mask keeps.
framed 288 512 icon-maskable.png
echo "Wrote public/favicon.ico, apple-touch-icon.png, logo.png and the app's icons."
