// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// For the share page and the home page to offer. Kept on this device only, and
// each can be forgotten. An encrypted one's address carries its secret name, the
// key to its items, after the #: it is written down only once a person asks for
// that box to be remembered, which its entry says (`kept`).

import { storage } from "./common.js";

const RECENT_KEY = "kurobako-recent";
const MAX_RECENT = 8;

const isPlain = (url) => !new URL(url).hash;
const isOurs = (url) => {
  try {
    return new URL(url).origin === window.location.origin;
  } catch {
    return false;
  }
};

const save = (list) => storage.set(RECENT_KEY, JSON.stringify(list));

export const recentNamespaces = () => {
  let list;
  try {
    list = JSON.parse(storage.get(RECENT_KEY) ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const valid = list.filter(
    (entry) => typeof entry?.url === "string" && typeof entry?.title === "string",
  );
  // Older versions kept encrypted ones unasked: they are dropped the first time the list is read.
  const known = valid.filter(({ url, kept }) => isOurs(url) && (isPlain(url) || kept === true));
  if (known.length < valid.length) save(known);
  return known;
};

export const isRemembered = (url) => recentNamespaces().some((entry) => entry.url === url);

/** `asked`: by a person, for this one. Without it, an encrypted one is only moved to the front. */
export const rememberNamespace = ({ url, title }, asked = false) => {
  const plain = isPlain(url);
  if (!plain && !asked && !isRemembered(url)) return;
  const entry = { url, title, at: Date.now(), ...(plain ? {} : { kept: true }) };
  let room = MAX_RECENT;
  save(
    // What was asked for is not pushed out by what was only opened.
    [entry, ...recentNamespaces().filter((other) => other.url !== url)].filter(({ kept }) => {
      if (kept) return true;
      room -= 1;
      return room >= 0;
    }),
  );
};

export const forgetNamespace = (url) =>
  save(recentNamespaces().filter((entry) => entry.url !== url));
