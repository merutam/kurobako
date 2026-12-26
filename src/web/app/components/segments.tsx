// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import css from "./segments.module.css";

/** One of a few. */
export const Segments = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) => (
  // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be a grid everywhere.
  <div class={css.segments} role="group" aria-label={label}>
    {options.map(([id, name]) => (
      <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
        {name}
      </button>
    ))}
  </div>
);
