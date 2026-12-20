// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// For the share page and the home page to offer. Kept on this device only, and
// each can be forgotten. Plain namespaces only: an encrypted one's address
// carries its secret name, the key to its items, after the #, and that key is
// never written to storage.

import { storage } from "./common.js";

const RECENT_KEY = "kurobako-recent";
const MAX_RECENT = 8;

const isPlain = (url) => {
  try {
    const address = new URL(url);
    return address.origin === window.location.origin && !address.hash;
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
  const plain = valid.filter(({ url }) => isPlain(url));
  // Older versions kept encrypted ones too: they are dropped the first time the list is read.
  if (plain.length < valid.length) save(plain);
  return plain;
};

export const rememberNamespace = ({ url, title }) => {
  if (!isPlain(url)) return;
  save(
    [
      { url, title, at: Date.now() },
      ...recentNamespaces().filter((entry) => entry.url !== url),
    ].slice(0, MAX_RECENT),
  );
};

export const forgetNamespace = (url) =>
  save(recentNamespaces().filter((entry) => entry.url !== url));
