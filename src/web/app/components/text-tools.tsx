// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import type { Format } from "../lib/markdown-editor";
import { Icon } from "./icon";
import css from "./text-tools.module.css";

export type Editor = typeof import("../lib/markdown-editor");

const FORMATS: readonly (readonly [Format, string])[] = [
  ["bold", "Bold"],
  ["italic", "Italic"],
  ["strike", "Strikethrough"],
  ["heading", "Heading (again for a smaller one)"],
  ["link", "Link"],
  ["list", "List"],
  ["ordered", "Numbered list"],
  ["task", "Checklist"],
  ["quote", "Quote"],
  ["code", "Code"],
  ["block", "Code block"],
];

/** The marks of Markdown, for who does not know them: each goes around what is selected. */
export const TextTools = ({
  editor,
  field,
}: {
  /** null until it is here. */
  editor: Editor | null;
  field: () => HTMLTextAreaElement | null;
}) => {
  const [source, setSource] = useState(() => editor?.showsSource() ?? false);
  return (
    // The field keeps the focus, and a phone its keyboard.
    <div
      class={css.tools}
      role="toolbar"
      aria-label="Text styles"
      onPointerDown={(event) => event.preventDefault()}
    >
      {FORMATS.map(([format, name]) => (
        <button
          key={format}
          type="button"
          aria-label={name}
          title={name}
          onClick={() => {
            const area = field();
            if (area) editor?.applyFormat(area, format);
          }}
        >
          <Icon name={format} size={20} />
        </button>
      ))}
      <button
        type="button"
        class={css.source}
        aria-label="Show the marks"
        title="Show the marks"
        aria-pressed={source}
        onClick={() => {
          editor?.setSource(!source);
          setSource(!source);
        }}
      >
        M↓
      </button>
    </div>
  );
};
