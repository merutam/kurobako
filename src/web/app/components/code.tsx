// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useMemo } from "preact/hooks";
import { useColors } from "../hooks/use-colors";
import css from "./code.module.css";

/** A text of a format, plain until the colors arrive. */
export const Code = ({
  text,
  extension,
  className = "",
}: {
  text: string;
  extension: string;
  className?: string;
}) => {
  const colors = useColors(extension);
  const html = useMemo(() => colors?.(text) ?? null, [text, extension, Boolean(colors)]);
  return (
    <pre class={`${css.code} ${css.colors} ${className}`}>
      {html === null ? <code>{text}</code> : <code dangerouslySetInnerHTML={{ __html: html }} />}
    </pre>
  );
};
