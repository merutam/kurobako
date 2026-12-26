// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Names nobody guesses, and how far a typed one is from that.
const RANDOM_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

const RANDOM_NAME_CHARACTERS = 16;
/** 80 bits: far beyond guessing. */
export const randomName = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(RANDOM_NAME_CHARACTERS));
  const characters = [...bytes].map((byte) => RANDOM_ALPHABET[byte % RANDOM_ALPHABET.length]);
  return [0, 4, 8, 12].map((start) => characters.slice(start, start + 4).join("")).join("-");
};
const RANDOM_NAME_PATTERN = new RegExp(`^[${RANDOM_ALPHABET}]{4}(?:-[${RANDOM_ALPHABET}]{4}){3}$`);

/**
 * Estimated on the safe side: typed names are far less random than they look,
 * and whoever holds the server's data can test guesses offline against the ID.
 */
const HUMAN_BITS_PER_CHARACTER = 2.5;
const STRENGTH = [
  {
    level: "weak",
    below: 45,
    text: "Weak name: easy to guess. Use Random name for anything private.",
  },
  { level: "fair", below: 80, text: "Fair name: hard to guess, though Random name is safer." },
  { level: "strong", below: Number.POSITIVE_INFINITY, text: "Strong name." },
];
const estimateBits = (name) => {
  if (RANDOM_NAME_PATTERN.test(name) && new Set(name.replaceAll("-", "")).size >= 8) {
    return RANDOM_NAME_CHARACTERS * Math.log2(RANDOM_ALPHABET.length);
  }
  const characters = [...name];
  const varied = characters.filter(
    (character, index) => character !== characters[index - 1],
  ).length;
  return varied * HUMAN_BITS_PER_CHARACTER;
};

export const strengthOf = (name) => {
  const bits = estimateBits(name);
  return STRENGTH.find((step) => bits < step.below);
};
