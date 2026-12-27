// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The one box of a page of the site, over its own API.
import { splitFragment } from "../../../sdk/k.mjs";
import { request, restoredMessage } from "../../client/lib/common.js";
import { copyImage, downloadBlob, streamAddress } from "../../client/lib/items.js";
import { plainMode, sealedMode } from "../../client/lib/modes.js";
import { follow, following, pushAvailable, unfollow } from "../../client/lib/push.js";
import { isEncrypted, secretOf } from "../lib/places";
import { limitsOf, type SiteConfig } from "../lib/site-config";
import { watchLive } from "./live";
import { type Mode, modeSource, type Raw } from "./mode-source";
import type { Item } from "./source";

export const siteMode = async (box: string): Promise<Mode> => {
  let key: string | null | undefined;
  const writeHeaders = () => (key ? { "Write-Key": key } : {});
  if (!isEncrypted(box)) return plainMode(box, writeHeaders) as Mode;
  const { name: secretName } = splitFragment(secretOf(box));
  const mode = (await sealedMode({ secretName }, writeHeaders)) as Mode;
  key = mode.writeKey;
  return mode;
};

export const save = async (mode: Mode, raw: Raw, filename?: string) => {
  // In parts through the Service Worker, never whole in this page's memory.
  const address = mode.streamOf && (await streamAddress(await mode.streamOf(raw)));
  if (address) window.location.assign(`${address}?download`);
  else downloadBlob(await mode.loadBlob(raw), filename);
};

export const siteSource = async (
  box: string,
  config: SiteConfig,
  embedded: { items: Raw[]; revision: number } | null,
) => {
  const mode = await siteMode(box);
  let pushSkip: string | null = null;
  const target = {
    key: mode.pushKey,
    basePath: mode.basePath,
    url: mode.shareUrl,
    // Shown on the lock screen: an encrypted box's title is its secret name.
    title: mode.encrypted ? "Encrypted box" : mode.title,
    publicKey: config.push?.publicKey,
  };
  const notifications = pushAvailable(config) && {
    async on() {
      const { on, skipId } = await following(mode.pushKey);
      pushSkip = skipId;
      return on;
    },
    async set(on: boolean) {
      pushSkip = on ? await follow(target) : await unfollow(target);
    },
  };
  // So that this device is not told of its own sends.
  if (notifications) void notifications.on().catch(() => {});

  return modeSource({
    mode,
    request,
    watch: watchLive({ path: mode.basePath, request, live: config.live, embedded }),
    limits: limitsOf(config),
    origin: window.location.origin,
    logHash: mode.encrypted ? window.location.hash : "",
    pushSkip: () => pushSkip,
    play: streamAddress,
    embedded: embedded?.items,
    abilities: (rawOf) => ({
      near: true,
      opens: true,
      copyImage: async (item) => copyImage(await mode.loadBlob(rawOf(item))),
      restore: async (file) => {
        const headers: Record<string, string> = mode.writeKey ? { "Write-Key": mode.writeKey } : {};
        const options = { method: "POST", headers, body: file };
        return restoredMessage(await (await request(`${mode.basePath}.import`, options)).json());
      },
      ...(notifications ? { follow: notifications } : {}),
      ...(mode.encrypted
        ? {
            save: (item: Item) => save(mode, rawOf(item), item.filename),
          }
        : {}),
    }),
  });
};
