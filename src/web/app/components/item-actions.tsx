// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import type { Actions } from "../hooks/use-box";
import { useTask } from "../hooks/use-task";
import { show } from "../lib/item";
import type { Abilities, Item } from "../sources/source";
import css from "./item-actions.module.css";
import { LinkCard } from "./link-card";
import { RenameForm } from "./rename-form";
import { LinkRow, Row, Rows } from "./row";

/** What can be done with an item, besides copying or downloading it. */
export const ItemActions = ({
  item,
  current,
  writes,
  abilities: { copyImage, shares },
  actions,
  onEdit,
  onRenamed,
  onRemoved,
}: {
  item: Item;
  /** Whether the server can read, share and delete through here. */
  current: boolean;
  /** false when the box was opened for reading only. */
  writes: boolean;
  abilities: Abilities;
  actions: Actions;
  /** For a text; null until all of it is here. */
  onEdit?: (() => void) | null;
  onRenamed: () => void;
  onRemoved: () => void;
}) => {
  const { kind, label } = show(item);
  const file = kind === "file" || kind === "image";
  const [link, setLink] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [sure, setSure] = useState(false);
  const { busy, error, run } = useTask();
  return (
    <>
      {link && <LinkCard url={link} />}
      {renaming && (
        <div class={css.rename}>
          <RenameForm
            name={label}
            busy={busy}
            onRename={(name) =>
              run(async () => {
                await actions.edit(item, { name });
                onRenamed();
              })
            }
          />
        </div>
      )}
      <Rows>
        {kind === "link" && (
          <LinkRow icon="out" href={label.trim()}>
            Open the link
          </LinkRow>
        )}
        {kind === "image" && copyImage && (
          <Row icon="copy" disabled={busy} onClick={() => run(() => copyImage(item))}>
            Copy the image
          </Row>
        )}
        {writes && onEdit !== undefined && (
          <Row icon="edit" disabled={!current || !onEdit} onClick={() => onEdit?.()}>
            Edit
          </Row>
        )}
        {(writes || shares) && !link && (
          <Row
            icon="share"
            note="link, QR code"
            disabled={!current || busy}
            onClick={() => run(async () => setLink(await actions.shareItem(item)))}
          >
            Share only this
          </Row>
        )}
        {writes && file && !renaming && (
          <Row icon="edit" disabled={!current || busy} onClick={() => setRenaming(true)}>
            Rename
          </Row>
        )}
        {writes && (
          <Row
            icon="trash"
            danger
            disabled={!current || busy}
            onClick={() =>
              sure
                ? run(async () => {
                    await actions.remove(item);
                    onRemoved();
                  })
                : setSure(true)
            }
          >
            {sure ? "Tap again to delete it for everyone" : "Delete"}
          </Row>
        )}
      </Rows>
      {error && (
        <p class={css.error} role="alert">
          {error}
        </p>
      )}
    </>
  );
};
