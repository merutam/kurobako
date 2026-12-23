// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { expect, test } from "bun:test";
import { loadHighlighter } from "../../src/web/client/lib/highlight.js";
import { LANGUAGES } from "../../src/web/client/lib/languages.js";

test("the language list has every language highlight.js colors, once", async () => {
  const hljs = await loadHighlighter();
  const known = LANGUAGES.map(([extension = ""]) => hljs.getLanguage(extension)?.name);
  const colored = hljs
    .listLanguages()
    .filter((language: string) => language !== "plaintext")
    .map((language: string) => hljs.getLanguage(language)?.name);
  expect(known.sort()).toEqual(colored.sort());
});
