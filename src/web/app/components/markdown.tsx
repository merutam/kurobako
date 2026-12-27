// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useMemo } from "preact/hooks";
import { markdownHtml } from "../lib/markdown";
import css from "./markdown.module.css";

/** A text of Markdown as it is meant to be read. */
export const Markdown = ({
  text,
  links = false,
  className = "",
}: {
  text: string;
  /** Whether its links open: not where a tap does something else. */
  links?: boolean;
  className?: string;
}) => {
  const html = useMemo(() => markdownHtml(text, links), [text, links]);
  return <span class={`${css.text} ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
};
