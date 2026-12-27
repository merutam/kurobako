// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Names nobody guesses, and how far a typed one is from that.
import { CODE_PATTERN, randomCode } from "../../../domain/tokens";

/** As a share link's: 75 bits, far beyond guessing. */
export const randomName = randomCode;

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
  if (CODE_PATTERN.test(name) && new Set(name.replaceAll("-", "")).size >= 8) {
    return Number.POSITIVE_INFINITY;
  }
  const characters = [...name];
  const varied = characters.filter(
    (character, index) => character !== characters[index - 1],
  ).length;
  return varied * HUMAN_BITS_PER_CHARACTER;
};

export const strengthOf = (name) => {
  const bits = estimateBits(name);
  return STRENGTH.find((step) => bits < step.below) ?? STRENGTH.at(-1);
};
