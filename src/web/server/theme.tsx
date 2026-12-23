// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Kept in the browser and laid over every page before it shows (head/parts/custom-theme.js).
import { ASSETS_PATH, TOKENS } from "../../assets";
import { Heading, Layout, type SiteView } from "./components/layout";

type Pair = readonly [light: string, dark: string];

/** A token's light and dark values in a preset, as `--name: light-dark(#light, #dark)`. */
const pairOf = (css: string, token: string): Pair | null => {
  const found = new RegExp(
    `--${token}:\\s*light-dark\\(\\s*(#[0-9a-fA-F]{3,8})\\s*,\\s*(#[0-9a-fA-F]{3,8})\\s*\\)`,
  ).exec(css);
  return found?.[1] && found[2] ? [found[1], found[2]] : null;
};

/**
 * A preset in small, light then dark: its paper, "Aa" in its ink, a line in
 * its accent. SVG attributes, not styles, as the CSP allows no inline style.
 */
const Swatch = ({ css }: { css: string }) => {
  const bg = pairOf(css, "bg");
  const fg = pairOf(css, "fg");
  const accent = pairOf(css, "accent");
  if (!bg || !fg || !accent) return null;
  return (
    <svg class="theme-swatch" viewBox="0 0 80 40" width="80" height="40" aria-hidden="true">
      {([0, 1] as const).map((side) => (
        <g transform={`translate(${side * 40} 0)`}>
          <rect width="40" height="40" fill={bg[side]} />
          <text x="7" y="24" fill={fg[side]} font-family="Georgia, serif" font-size="15">
            Aa
          </text>
          <rect x="7" y="30" width="18" height="3" fill={accent[side]} />
        </g>
      ))}
    </svg>
  );
};

export const ThemePage = ({ site }: { site: SiteView }) => {
  const tokens = site.manifest.files[TOKENS];
  if (!tokens) throw new Error("The bundle has no tokens.");
  const presets = site.manifest.themes;
  return (
    <Layout
      site={site}
      title="Theme · Kurobako"
      scripts={["theme"]}
      data={{ id: "theme-presets", value: presets }}
      noIndex
      back="previous"
    >
      <Heading level={1} id="page-title" jp="テーマ">
        Theme
      </Heading>
      <p class="intro">
        Your own colors, spacing, type and corners for this site, kept on this device.
      </p>
      <p id="status" class="status" role="status" aria-live="polite" />
      <section class="stack" aria-labelledby="theme-presets-title">
        <Heading id="theme-presets-title" jp="既製のテーマ">
          Ready-made themes
        </Heading>
        {/* Try puts one in the editor below, previewed on this page; nothing is saved. */}
        <ul id="theme-preset-list" class="theme-presets">
          {Object.entries(presets).map(([name, css]) => (
            <li class="ruled-row">
              <Swatch css={css} />
              <span class="theme-name">{name.replace(/\.css$/, "")}</span>
              <span class="theme-actions">
                <button type="button" class="tertiary" data-preset={name}>
                  try
                </button>
                <button type="button" class="tertiary" data-copy-preset={name}>
                  copy
                </button>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section class="page-section stack" aria-labelledby="theme-own-title">
        <Heading id="theme-own-title" jp="あなたのテーマ">
          Your theme
        </Heading>
        <form
          id="theme-form"
          data-tokens={`${site.basePath}${ASSETS_PATH}/${tokens.file}`}
          novalidate
          hidden
        >
          <fieldset>
            <textarea
              id="theme-css"
              rows={24}
              aria-label="Theme (CSS)"
              aria-describedby="theme-hint"
              spellcheck={false}
            />
            <div class="editor-toolbar">
              <label class="checkbox-label">
                <input id="theme-preview" type="checkbox" /> preview on this page
              </label>
              <span id="theme-state" class="hint" />
            </div>
            <p id="theme-hint" class="hint">
              Any CSS, within the site's rules: no @import, only fonts installed on the device, and
              images as data: URLs. Start from the tokens: every color, line and size is one.
            </p>
            <div class="form-footer">
              <button id="theme-reset" type="button" class="tertiary destructive">
                reset to the site's
              </button>
              <button id="theme-copy" type="button">
                Copy
              </button>
              <button type="submit" class="primary">
                Save
              </button>
            </div>
          </fieldset>
        </form>
      </section>
    </Layout>
  );
};
