// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { plainName, SEALED_NAME_MAX_LENGTH } from "../../../domain/model";
// Boxes by name: "casa" for /casa, ".e#a secret" for an encrypted one, whose name is its key.
import { normalizeSecretName, secretNameProblem } from "../../../sdk/k.mjs";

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

/** The boxes this device knows, the last one first, and the way to them. */
export type Places = {
  known(): string[];
  /** An encrypted one only if it is kept: its name is its key, written down. */
  remember(box: string): void;
  /** Encrypted boxes a person asked to remember here. */
  kept: { has(box: string): boolean; add(box: string): void };
  forget(box: string): string[];
  /** Goes to the box's own page. */
  go(box: string): void;
  /** The site's first page. */
  home: string;
};
