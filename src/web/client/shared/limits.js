// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Server and browser use the same numbers and words, so they never disagree.
import { formatDuration } from "./format.js";

const EXPIRY_PRESETS = [
  60, 300, 900, 1800, 3600, 10_800, 21_600, 43_200, 86_400, 259_200, 604_800, 2_592_000,
];
const LONGEST_EXPIRY = 30 * 24 * 60 * 60;

export const expiryOptions = (ttlSeconds) => [
  [
    ttlSeconds
      ? `Instance default (${formatDuration(ttlSeconds)})`
      : "Instance default (no expiration)",
    "",
  ],
  ...EXPIRY_PRESETS.filter((seconds) => seconds <= (ttlSeconds || LONGEST_EXPIRY)).map(
    (seconds) => [formatDuration(seconds), String(seconds)],
  ),
];
