// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { plainName, SEALED_NAME_MAX_LENGTH } from "../../../domain/model";
// Boxes by name: "casa" for /casa, ".e#a secret" for an encrypted one, whose name is its key.
import { normalizeSecretName, secretNameProblem } from "../../../sdk/k.mjs";
import { recall, remember } from "./stored";

const ENCRYPTED = ".e#";
export const isEncrypted = (box: string) => box.startsWith(ENCRYPTED);
/** The secret name of an encrypted box. */
export const secretOf = (box: string) => box.slice(ENCRYPTED.length);
export const encryptedBox = (secret: string) => ENCRYPTED + secret;
export const boxTitle = (box: string) => `/${box}`;

/** The box of a typed name, or what is wrong with it. */
export const boxFrom = (typed: string, encrypted: boolean): { box: string } | { wrong: string } => {
  const name = typed.trim().replace(/^\/+/, "");
  if (encrypted || isEncrypted(name)) {
    const secret = normalizeSecretName(isEncrypted(name) ? secretOf(name) : name);
    const wrong = secretNameProblem(secret, SEALED_NAME_MAX_LENGTH);
    return wrong ? { wrong } : { box: encryptedBox(secret) };
  }
  const box = plainName(name.toLowerCase());
  return box ? { box } : { wrong: "Use letters without accents, numbers, - and _." };
};

/** Where the app runs: the boxes this device knows, the last one first, and the way to them. */
export type Places = {
  known(): string[];
  /** An encrypted one only if it is kept: its name is its key, written down. */
  remember(box: string): void;
  /** Encrypted boxes a person asked to remember here; null where that is not offered. */
  kept: { has(box: string): boolean; add(box: string): void } | null;
  forget(box: string): string[];
  /** Goes to the box's own page. null: the app changes boxes in place. */
  go: ((box: string) => void) | null;
  /** The site's first page. */
  home: string | null;
};

const KEY = "kurobako-boxes";
const MAX = 12;
const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((name) => typeof name === "string");
const known = () => recall(KEY, isNames, []);

export const devicePlaces: Places = {
  known,
  remember(box) {
    if (isEncrypted(box)) return;
    remember(KEY, [box, ...known().filter((other) => other !== box)].slice(0, MAX));
  },
  forget: (box) =>
    remember(
      KEY,
      known().filter((other) => other !== box),
    ),
  kept: null,
  go: null,
  home: null,
};
