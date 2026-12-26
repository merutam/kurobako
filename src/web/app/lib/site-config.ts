// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { LiveConfig } from "../sources/live";
import type { Limits } from "../sources/source";

/** What the server says of itself in its pages. */
export type SiteConfig = {
  maxItems: number;
  maxTextBytes: number;
  maxFileBytes: number;
  itemTtlSeconds: number;
  push: { publicKey: string } | null;
  live: LiveConfig;
};

export const limitsOf = (config: SiteConfig): Limits => ({
  items: config.maxItems,
  textBytes: config.maxTextBytes,
  fileBytes: config.maxFileBytes,
  ttlSeconds: config.itemTtlSeconds,
});
