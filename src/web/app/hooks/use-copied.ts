// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useCallback, useRef, useState } from "preact/hooks";
import { copyText } from "../lib/clipboard";
import type { Item } from "../sources/source";

const COPIED_MS = 1_500;

/** Copies an item's text and says so for a moment; false when the browser refused. */
export const useCopied = () => {
  /** The ID of the item just copied. */
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const copy = useCallback(async (item: Item, text: string | Promise<string>) => {
    if (!(await copyText(text))) return false;
    clearTimeout(timer.current);
    setCopied(item.id);
    timer.current = setTimeout(() => setCopied(null), COPIED_MS);
    return true;
  }, []);
  return { copied, copy };
};
