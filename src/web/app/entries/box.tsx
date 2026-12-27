// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The app as the site's page of a box: /<name>, or /.e with the secret name after the #; and of a
// view of one, /.v/<token> (src/web/server/box.tsx). src/web/client/build.ts builds it with the site's other pages.
import { render } from "preact";
import "../fonts.css";
import "../tokens.css";
import "../layout.css";
import { SEALED_PATH, VIEW_PATH } from "../../../domain/routing";
import { readConfig, SITE } from "../../client/lib/common.js";
import { dropShare, readShare } from "../../client/lib/shares.js";
import { App, type Start } from "../app";
import { backCloses } from "../lib/back";
import { followLeaving } from "../lib/leaving";
import { applyLook, currentLook, followDay } from "../lib/look";
import { boxFrom, encryptedBox, isEncrypted } from "../lib/places";
import { sitePlaces as places } from "../lib/site-places";
import { showWayLine } from "../lib/way-line";
import type { Raw } from "../sources/mode-source";
import { sharedSource } from "../sources/shared";
import { siteSource } from "../sources/site";
import type { Source } from "../sources/source";

/** null: an encrypted page without a name. */
const boxOfPage = () => {
  const path = window.location.pathname.slice(SITE.length);
  if (path !== SEALED_PATH) return { box: decodeURIComponent(path.split("/")[1] ?? "") };
  const { hash } = window.location;
  if (hash.length < 2) return { wrong: "" };
  if (hash.startsWith("#/")) {
    return { wrong: "This kind of view-only link no longer opens. Ask for a new one." };
  }
  return boxFrom(encryptedBox(decodeURIComponent(hash.slice(1))), true);
};

/** Taken off the address, so that a reload does not bring it back. */
const take = (name: string) => {
  const address = new URL(window.location.href);
  const value = address.searchParams.get(name);
  if (value) {
    address.searchParams.delete(name);
    window.history.replaceState(null, "", address.href);
  }
  return value;
};

/** What another app shared to this one, waiting on this device (public/sw.js). */
const sharedOf = async (id: string): Promise<Start> => {
  const shared = await readShare(id).catch(() => null);
  if (!shared) return {};
  await dropShare(id);
  const { title, text, url, files } = shared;
  const parts = [text || title, text?.includes(url) ? "" : url];
  return { text: parts.filter(Boolean).join("\n\n"), files };
};

const embedded = (): { items: Raw[]; revision: number } | null =>
  JSON.parse(document.getElementById("queue-data")?.textContent ?? "null");

const root = document.getElementById("app") as HTMLElement;
const draw = (source: Source | null | undefined, box: string | null, absent = "", start?: Start) =>
  render(<App source={source} absent={absent} places={places} start={{ ...start, box }} />, root);

applyLook(currentLook());
followDay();
backCloses();
followLeaving();
showWayLine();
window.addEventListener("hashchange", () => window.location.reload());

const open = async (box: string) => {
  const shareId = take("share");
  const start = { item: take("copy"), ...(shareId ? await sharedOf(shareId) : {}) };
  if (isEncrypted(box)) document.title = `/${box} · Kurobako`;
  // Its key takes a while to make, and its items to come: the box shows meanwhile.
  if (isEncrypted(box)) draw(undefined, box, "", start);
  const source = await siteSource(box, readConfig(), embedded());
  places.remember(box);
  draw(source, box, "", start);
};

const path = window.location.pathname.slice(SITE.length);
if (path.startsWith(`${VIEW_PATH}/`)) {
  const items = embedded()?.items ?? [];
  sharedSource({ path: `${SITE}${path}`, items, config: readConfig() }).then((source) =>
    render(
      // No box has a name with a slash.
      <App source={source} absent="" places={places} title="Shared view" start={{ box: path }} />,
      root,
    ),
  );
} else {
  const found = boxOfPage();
  if ("box" in found && found.box) {
    const { box } = found;
    open(box).catch((error: Error) => draw(null, box, error.message));
  } else draw(null, null, "wrong" in found ? found.wrong : "");
}
