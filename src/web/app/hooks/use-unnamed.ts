// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useMemo, useState } from "preact/hooks";
import { readConfig, SITE } from "../../client/lib/common.js";
import type { Start } from "../app";
import { limitsOf, type SiteConfig } from "../lib/site-config";
import type { Contents } from "./use-sending";

type Asking = { pick: (box: string) => void; cancel: () => void };
/** The page becomes the box chosen (here.tsx). */
export type Turn = (chosen: { box: string; config: SiteConfig; start: Start }) => Promise<void>;

/**
 * A box without a name yet: what is sent waits until one is chosen, and goes from there.
 */
export const useUnnamed = (locked: boolean, becomes: Turn) => {
  const [config, setConfig] = useState<SiteConfig | null>(() =>
    document.getElementById("config") ? readConfig() : null,
  );
  // The documents are the same for every server: what this one says of itself is asked for.
  useEffect(() => {
    if (config || locked) return;
    fetch(`${SITE}/.well-known/kurobako`)
      .then((response) => response.json())
      .then(setConfig, () => {});
  }, [config, locked]);
  const limits = useMemo(() => config && limitsOf(config), [config]);
  /** While a send waits for its box. */
  const [asking, setAsking] = useState<Asking | null>(null);

  const leave = useMemo(() => {
    if (!config) return null;
    return async (contents: Contents) => {
      // While one chooses.
      const ready = import("../here").catch(() => null);
      const box = await new Promise<string>((resolve, reject) => {
        setAsking({
          pick: resolve,
          // Nothing went wrong: there is nothing to say.
          cancel: () => reject(new Error("")),
        });
      }).finally(() => setAsking(null));
      try {
        await ready;
        await becomes({ box, config, start: { ...contents, goes: true } });
      } catch {
        throw new Error("The box could not be opened. Check the connection.");
      }
    };
  }, [config, becomes]);

  return { limits, asking, leave };
};
