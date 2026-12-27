// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The fragment never reaches the server, which knows an encrypted box only by its ID.
import { splitFragment } from "../../../sdk/k.mjs";
import { SITE } from "../lib/common.js";

const link = document.querySelector("#log-box");
const { hash } = window.location;
if (link && hash) {
  link.href = `${SITE}/.e${hash}`;
  try {
    const { name } = splitFragment(hash.slice(1));
    if (name) {
      link.textContent = `/.e#${name}`;
      document.title = `/.e#${name} access log · Kurobako`;
    }
  } catch {}
}
