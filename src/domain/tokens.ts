// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What a share link carries, written to be typed by hand: k7m2p-x9qr4-tn3wd.
// Its first 12 bits are the namespace's slot, which takes a link to its server
// (routing.ts); a slot is shared by thousands of namespaces, so it reveals none.
// The other 63 are random, and whoever guesses is slowed down (http/misses.ts).

/** Crockford's base32: no i, l, o or u, which read as something else. */
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
const LENGTH = 15;
const RANDOM_BITS = 63n;
const TOKEN = new RegExp(`^[${ALPHABET}]{${LENGTH}}$`);

/** Links made before: the slot in two base64url characters, then 72 random bits. */
const FORMER = /^[A-Za-z0-9_-]{14}$/;
const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const grouped = (symbols: string) =>
  `${symbols.slice(0, 5)}-${symbols.slice(5, 10)}-${symbols.slice(10)}`;

export const newShareToken = (slot: number): string => {
  const [random = 0n] = crypto.getRandomValues(new BigUint64Array(1));
  const value = (BigInt(slot) << RANDOM_BITS) | (random >> 1n);
  let symbols = "";
  for (let at = LENGTH - 1; at >= 0; at -= 1) {
    symbols += ALPHABET[Number((value >> BigInt(at * 5)) & 31n)];
  }
  return grouped(symbols);
};

/** 75 random bits in the same form: a name for a box (client/lib/names.js). */
export const randomCode = (): string => {
  const [slot = 0] = crypto.getRandomValues(new Uint16Array(1));
  return newShareToken(slot & 0xfff);
};
export const CODE_PATTERN = new RegExp(`^[${ALPHABET}]{5}(?:-[${ALPHABET}]{5}){2}$`);

/** As it is kept, from what someone may have typed; null when it is no token. */
export const readShareToken = (text: string): string | null => {
  // Case matters in the former ones, whose length no new one has.
  if (FORMER.test(text)) return text;
  const symbols = text.toLowerCase().replaceAll("-", "").replace(/[il]/g, "1").replaceAll("o", "0");
  return TOKEN.test(symbols) ? grouped(symbols) : null;
};

/** Of a token as readShareToken gives it. */
export const tokenSlot = (token: string): number => {
  const [first = "", second = "", third = ""] = token;
  if (FORMER.test(token)) return BASE64URL.indexOf(first) * 64 + BASE64URL.indexOf(second);
  const start = [first, second, third].reduce((sum, one) => sum * 32 + ALPHABET.indexOf(one), 0);
  return start >> 3;
};
