// @ts-check
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

/**
 * Where a page is for a program, beside its title: what its address ends with, and what that is. For
 * the server's pages (server/components/formats.tsx) and a box's (app/components/title.tsx).
 */
/** @type {readonly (readonly ["json" | "md", string])[]} */
export const FORMATS = [
  ["json", "This page as JSON"],
  ["md", "This page as Markdown"],
];
