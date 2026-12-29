// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// How the app looks on this device: a theme, by day or by night.
import { recall, remember } from "./stored";

export const LOOKS = [
  ["washi", "Washi"],
  ["sakura", "Sakura"],
  ["momiji", "Momiji"],
] as const;
export const MODES = [
  ["auto", "Auto"],
  ["light", "Light"],
  ["dark", "Dark"],
] as const;
export type Look = {
  theme: (typeof LOOKS)[number][0];
  mode: (typeof MODES)[number][0];
};

const KEY = "kurobako-look";
/** The site's own, which its other pages follow too; "auto" is none. */
const MODE_KEY = "kurobako-theme";
const isTheme = (value: unknown): value is Look["theme"] => LOOKS.some(([id]) => id === value);

export const currentLook = (): Look => {
  let mode: string | null = null;
  try {
    mode = localStorage.getItem(MODE_KEY);
  } catch {}
  return {
    theme: recall(KEY, isTheme, "washi"),
    mode: MODES.find(([id]) => id === mode)?.[0] ?? "auto",
  };
};

/** For the page's first moment, before its styles (client/head/parts/theme.js). */
const GROUND_KEY = "kurobako-ground";
/** Android paints its status bar, and Chrome its own, in the color of the page's ground. */
const paintBars = () => {
  const ground = getComputedStyle(document.body).backgroundColor;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
  }
  meta.content = remember(GROUND_KEY, ground);
};
/** With "auto", day and night come by themselves. */
export const followDay = () => {
  paintBars();
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paintBars);
};

export const applyLook = (look: Look) => {
  const { dataset } = document.documentElement;
  dataset.look = remember(KEY, look.theme);
  dataset.mode = look.mode;
  try {
    if (look.mode === "auto") localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, look.mode);
  } catch {}
  paintBars();
  return look;
};
