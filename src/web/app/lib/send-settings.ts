// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// How things are sent to a box from this device, unless a send says otherwise.
import type { SendOptions } from "../sources/source";
import { isEncrypted } from "./places";
import { recall, remember } from "./stored";

export type SendSettings = SendOptions & {
  /** A text's file extension, which says how to color it; "" for plain text. */
  format: string;
};

const PLAIN: SendSettings = { format: "", burn: false, expiresInSeconds: null };
const keyOf = (box: string) => `kurobako-send:${box}`;
const isSettings = (value: unknown): value is SendSettings => {
  const { format, burn, expiresInSeconds } = (value ?? {}) as Partial<SendSettings>;
  return (
    typeof format === "string" &&
    typeof burn === "boolean" &&
    (expiresInSeconds === null || typeof expiresInSeconds === "number")
  );
};

/** An encrypted box's, until the page closes: its name must not be written down. */
const passing = new Map<string, SendSettings>();

export const sendSettings = (box: string) =>
  isEncrypted(box) ? (passing.get(box) ?? PLAIN) : recall(keyOf(box), isSettings, PLAIN);
export const keepSendSettings = (box: string, settings: SendSettings) => {
  if (!isEncrypted(box)) return remember(keyOf(box), settings);
  passing.set(box, settings);
  return settings;
};

/** The site's own convention: a text of a format is a file of it. */
export const textName = ({ format, burn }: SendSettings) =>
  format && !burn ? `text.${format}` : null;
