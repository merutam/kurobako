// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { normalizeSecretName, secretNameProblem } from "../../../sdk/k.mjs";
import { element, readConfig, SITE, setupNamespaceField } from "../lib/common.js";
import { forgetNamespace, recentNamespaces } from "../lib/recent.js";
import { createStatus } from "../lib/status.js";
import { h } from "../shared/dom.js";
import { formatAge } from "../shared/format.js";

const form = element("#namespace-form");
const input = element("#namespace");
const hint = element("#namespace-hint");
const strength = element("#name-strength");
const encrypted = element("#encrypted");
const randomButton = element("#random-name");
const status = createStatus(element("#home-status"));
const RANDOM_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

const RANDOM_NAME_CHARACTERS = 16;
/** 80 bits: far beyond guessing. */
const randomName = () => {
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

const showStrength = () => {
  const name = input.value.trim();
  strength.hidden = !encrypted.checked || !name;
  if (strength.hidden) return;
  const bits = estimateBits(name);
  const { level, text } = STRENGTH.find((step) => bits < step.below);
  strength.dataset.level = level;
  strength.textContent = text;
};

let config = null;
let rules = null;

const modeChanged = () => {
  status.clear();
  showStrength();
};

input.addEventListener("input", showStrength);
randomButton.addEventListener("click", () => {
  input.value = randomName();
  showStrength();
  input.focus();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!rules) return;

  if (encrypted.checked) {
    const name = normalizeSecretName(input.value);
    const problem = secretNameProblem(name, config.sealed.maxNameLength);
    if (problem) {
      status.error(problem);
      input.focus();
      return;
    }
    window.location.assign(`${SITE}/e#${encodeURIComponent(name)}`);
    return;
  }

  const namespace = input.value.trim().toLowerCase();
  if (!rules.pattern.test(namespace)) {
    status.error(`Invalid name. ${hint.textContent}`);
    input.focus();
    return;
  }
  if (rules.reserved.has(namespace)) {
    status.error("Reserved name.");
    input.focus();
    return;
  }
  window.location.assign(`${SITE}/${encodeURIComponent(namespace)}`);
});

try {
  config = readConfig();
  rules = {
    pattern: new RegExp(config.namespace.pattern),
    reserved: new Set(config.namespace.reserved),
  };
  setupNamespaceField(element("#namespace-field"), hint, config, modeChanged);
  form.querySelector("button[type=submit]").disabled = false;
} catch (error) {
  form.querySelector("button[type=submit]").disabled = true;
  status.error(`Could not load settings: ${error.message}`);
}

/** Plain namespaces opened here before; this device only, each can be forgotten. */
const showRecent = () => {
  const recent = recentNamespaces();
  element("#recent-section").hidden = recent.length === 0;
  element("#recent").replaceChildren(
    ...recent.map(({ url, title, at }) => {
      const forget = h(
        "button",
        { type: "button", class: "tertiary", "aria-label": `Forget ${title}` },
        "forget",
      );
      forget.addEventListener("click", () => {
        forgetNamespace(url);
        showRecent();
      });
      return h(
        "li",
        {},
        h("a", { href: url }, title),
        h("span", { class: "recent-age" }, at ? formatAge(new Date(at).toISOString()) : ""),
        forget,
      );
    }),
  );
};
showRecent();
