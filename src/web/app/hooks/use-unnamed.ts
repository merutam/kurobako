// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { readConfig, SITE } from "../../client/lib/common.js";
import { fitting } from "../lib/files";
import { type SendSettings, textName } from "../lib/send-settings";
import { limitsOf, type SiteConfig } from "../lib/site-config";
import { siteSource } from "../sources/site";
import type { Source } from "../sources/source";

type Chosen = { box: string; source: Source };
type Asking = { pick: (box: string) => void; cancel: () => void };

/**
 * A box without a name yet: the first thing sent waits until one is chosen.
 */
export const useUnnamed = (locked: boolean) => {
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
  const chosen = useRef<Promise<Chosen> | null>(null);

  const actions = useMemo(() => {
    if (!config || !limits) return null;
    const ask = () =>
      new Promise<string>((resolve, reject) => {
        setAsking({
          pick: resolve,
          // Nothing went wrong: there is nothing to say.
          cancel: () => reject(new Error("")),
        });
      }).finally(() => setAsking(null));
    const open = async (): Promise<Chosen> => {
      const box = await ask();
      return { box, source: await siteSource(box, config, null) };
    };
    /** Several files ask once; a send that failed asks again. */
    const send = async (work: (to: Chosen) => Promise<unknown>) => {
      chosen.current ??= open();
      try {
        await work(await chosen.current);
      } catch (error) {
        chosen.current = null;
        throw error;
      }
    };
    return {
      sendText: (text: string, settings: SendSettings) =>
        send(({ box, source }) => source.sendText(box, text, textName(settings), settings)),
      sendFile: (file: File, settings: SendSettings) =>
        send(async ({ box, source }) =>
          source.sendFile(box, await fitting(file, limits.fileBytes, false), settings),
        ),
    };
  }, [config, limits]);

  /** The box that took what was sent. */
  const sentTo = async () => (await chosen.current)?.box;
  return { limits, asking, actions, sentTo };
};
