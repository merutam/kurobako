// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { LANGUAGES } from "../../client/lib/languages.js";
import { expiryOptions } from "../../client/shared/limits.js";
import type { SendSettings } from "../lib/send-settings";
import type { Limits } from "../sources/source";
import css from "./send-options.module.css";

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
        value={String(value.expiresInSeconds ?? "")}
        onChange={(event) =>
          onChange({ ...value, expiresInSeconds: Number(event.currentTarget.value) || null })
        }
      >
        {(expiryOptions(limits.ttlSeconds) as [string, string][]).map(([name, seconds]) => (
          <option key={seconds} value={seconds}>
            {seconds ? name : name.replace("Instance default", "Default")}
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
