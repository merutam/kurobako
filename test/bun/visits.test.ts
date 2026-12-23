// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { expect, test } from "bun:test";
import { deviceOf } from "../../src/domain/visits";

test("a browser is named with its system, the rest is shown as sent", () => {
  const blink = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0";
  const names: [string, string][] = [
    ["Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0", "Firefox on Android"],
    [`Mozilla/5.0 (Linux; Android 10; K) ${blink} Mobile Safari/537.36`, "Chrome on Android"],
    [`Mozilla/5.0 (Windows NT 10.0) ${blink} Safari/537.36 Edg/143.0`, "Edge on Windows"],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      "Safari on iPhone",
    ],
  ];
  for (const [sent, shown] of names) expect(deviceOf(sent)).toBe(shown);
  const bot = `Mozilla/5.0 (Linux; Android 6.0) ${blink} Mobile Safari/537.36 (compatible; Googlebot/2.1)`;
  for (const other of ["curl/8.17.0", bot, ""]) expect(deviceOf(other)).toBe(other);
});
