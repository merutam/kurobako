// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

/** What this device remembers. Only conveniences: storage may be missing. */
export const recall = <T>(key: string, valid: (value: unknown) => value is T, otherwise: T): T => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return valid(value) ? value : otherwise;
  } catch {
    return otherwise;
  }
};

export const remember = <T>(key: string, value: T): T => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
  return value;
};
