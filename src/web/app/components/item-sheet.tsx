// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { BUNDLE_MIME } from "../../../protocol/bundle.js";
import { formatBytes, formatExpiry } from "../../client/shared/format.js";
import type { Actions } from "../hooks/use-box";
import { useLoaded } from "../hooks/use-loaded";
import { useTask } from "../hooks/use-task";
import { downloadOf, readerOf } from "../lib/download";
import { isFile, show } from "../lib/item";
import type { Abilities, Item, Contents as Loaded } from "../sources/source";
import { Button, LinkButton } from "./button";
import { Contents } from "./contents";
import { ItemActions } from "./item-actions";
import css from "./item-sheet.module.css";
import { Panel } from "./panel";

const plays = ({ mime = "" }: Item) => /^(video|audio)\//.test(mime) || mime === BUNDLE_MIME;

/**
 * An item, and what can be done with it. A picture or a video opens on the whole screen
 * (media-view.tsx), and comes here by its menu.
 */
export const ItemSheet = ({
  item,
  copied,
  current,
  writes,
  abilities,
  siteUrl,
  actions,
  onCopy,
  onEdit,
  onClose,
  page = false,
}: {
  item: Item;
  copied: boolean;
  /** Whether the server can read, share and delete through here. */
  current: boolean;
  /** false when the box was opened for reading only. */
  writes: boolean;
  abilities: Abilities;
  /** The box's address, for what only the site can do. */
  siteUrl: string;
  actions: Actions;
  onCopy: (item: Item, text: string) => void;
  onEdit: (item: Item, text: string) => void;
  onClose: () => void;
  /** All there is on its page (shared-item.tsx), instead of over the wall. */
  page?: boolean;
}) => {
  const shown = show(item);
  const { kind, label, copy: listed } = shown;
  const { opens } = abilities;
  const file = isFile(kind);
  const once = kind === "once";
  const partial = !file && !once && listed === null;
  const loaded = useLoaded(
    current && (partial || kind === "image" || (opens && file && plays(item)))
      ? () => actions.read(item)
      : null,
  );
  /** What a limited read brought: it may be gone from the server, and stays until this closes. */
  const [spent, setSpent] = useState<Loaded | null>(null);
  const { busy, error, run } = useTask();
  const value = spent ?? loaded.value;
  const copy = listed ?? value?.text ?? null;
  // Another kind of address would run in this page.
  const address = /^https?:\/\//.test(item.url) ? item.url : null;
  const facts = [
    file && formatBytes(item.size),
    partial &&
      copy === null &&
      (current && !loaded.error ? "Opening the rest" : "Only the beginning"),
    once && !spent && "Opening it uses it up, for everyone.",
    spent && `Opened. It is only here until you close this${page ? " page" : ""}.`,
    !spent && item.expiresAt && formatExpiry(item.expiresAt),
  ].filter(Boolean);

  const main = () => {
    if (copy !== null) {
      return (
        <Button main wide onClick={() => onCopy(item, copy)}>
          {copied ? "Copied" : "Copy"}
        </Button>
      );
    }
    if (spent) return null;
    if (once && opens) {
      return (
        <Button
          main
          wide
          disabled={busy}
          onClick={() => run(async () => setSpent(await actions.read(item)))}
        >
          {busy ? "Opening" : "Open it"}
        </Button>
      );
    }
    if (!file) {
      return (
        address && (
          <LinkButton main wide href={address}>
            {once ? "Open once" : "Open it whole"}
          </LinkButton>
        )
      );
    }
    const download = downloadOf(item, abilities, siteUrl);
    if (download?.save) {
      return (
        <Button main wide disabled={busy} onClick={() => run(download.save)}>
          Download
        </Button>
      );
    }
    const reader = readerOf(item, abilities);
    return (
      download && (
        <>
          <LinkButton main={!reader} wide href={download.href}>
            {download.label}
          </LinkButton>
          {reader && (
            <LinkButton main wide href={reader}>
              Open
            </LinkButton>
          )}
        </>
      )
    );
  };

  const inside = (
    <>
      {/* What opened once is only here until this closes. */}
      <Contents shown={shown} value={value} item={once ? undefined : item} />
      {facts.length > 0 && <p class={css.facts}>{facts.join(" · ")}</p>}
      {!spent && (
        <ItemActions
          item={item}
          current={current}
          writes={writes}
          abilities={abilities}
          actions={actions}
          onEdit={file || once ? undefined : copy === null ? null : () => onEdit(item, copy)}
          onRenamed={onClose}
          onRemoved={onClose}
        />
      )}
      {(error ?? loaded.error) && (
        <p class={css.error} role="alert">
          {error ?? loaded.error}
        </p>
      )}
    </>
  );
  if (page) {
    return (
      <div class={css.page}>
        {inside}
        <div class={css.foot}>{main()}</div>
      </div>
    );
  }
  return (
    <Panel
      label={label.slice(0, 80)}
      title={null}
      onClose={onClose}
      foot={
        <>
          <Button wide={Boolean(spent) && copy === null} onClick={onClose}>
            Close
          </Button>
          {main()}
        </>
      }
    >
      {inside}
    </Panel>
  );
};
