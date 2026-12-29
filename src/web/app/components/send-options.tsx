// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { LANGUAGES } from "../../client/lib/languages.js";
import { formatDuration } from "../../client/shared/format.js";
import type { SendSettings } from "../lib/send-settings";
import type { Limits } from "../sources/source";
import css from "./send-options.module.css";

const EXPIRY_PRESETS = [
  60, 300, 900, 1800, 3600, 10_800, 21_600, 43_200, 86_400, 259_200, 604_800, 2_592_000,
];
const LONGEST_EXPIRY = 30 * 24 * 60 * 60;

/** How long an item can be asked to last, each with its seconds; "" leaves it to the server. */
const expiryOptions = (ttlSeconds: number): [string, string][] => [
  [ttlSeconds ? `Default (${formatDuration(ttlSeconds)})` : "Default (no expiration)", ""],
  ...EXPIRY_PRESETS.filter((seconds) => seconds <= (ttlSeconds || LONGEST_EXPIRY)).map(
    (seconds): [string, string] => [formatDuration(seconds), String(seconds)],
  ),
];

export const Format = ({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (format: string) => void;
}) => (
  <label>
    <span>Format</span>
    <select
      class="select"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.currentTarget.value)}
    >
      <option value="">Plain text</option>
      {/* A name may have an extension that is not in the list. */}
      {value && !LANGUAGES.some(([extension]) => extension === value) && (
        <option value={value}>{value}</option>
      )}
      {LANGUAGES.map(([extension, name]) => (
        <option key={extension} value={extension}>
          {name}
        </option>
      ))}
    </select>
  </label>
);

/** How something is sent: the same in the writer, for one send, and in the box's settings. */
export const SendOptions = ({
  value,
  limits,
  text = true,
  onChange,
}: {
  value: SendSettings;
  limits: Limits;
  /** false: there is no text to have a format. */
  text?: boolean;
  onChange: (value: SendSettings) => void;
}) => (
  <div class={css.options}>
    {text && (
      <Format
        value={value.format}
        disabled={value.burn}
        onChange={(format) => onChange({ ...value, format })}
      />
    )}
    <label>
      <span>Expires after</span>
      <select
        class="select"
        value={String(value.expiresInSeconds ?? "")}
        onChange={(event) =>
          onChange({ ...value, expiresInSeconds: Number(event.currentTarget.value) || null })
        }
      >
        {expiryOptions(limits.ttlSeconds).map(([name, seconds]) => (
          <option key={seconds} value={seconds}>
            {name}
          </option>
        ))}
      </select>
    </label>
    <label>
      <span>Delete after first open</span>
      <input
        type="checkbox"
        checked={value.burn}
        onChange={(event) => onChange({ ...value, burn: event.currentTarget.checked })}
      />
    </label>
  </div>
);
