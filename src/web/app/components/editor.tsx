// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Actions } from "../hooks/use-box";
import { useTask } from "../hooks/use-task";
import { show } from "../lib/item";
import type { Item } from "../sources/source";
import { Button } from "./button";
import { Keys } from "./keys";
import { Panel } from "./panel";
import { Format } from "./send-options";
import options from "./send-options.module.css";
import { TextField } from "./text-field";
import css from "./writer.module.css";

/** A text's name in another format; "" for the name it has by itself. */
const nameIn = (format: string, item: Item, before: string) => {
  if (!format) return "";
  const name = item.name ?? "";
  return before ? name.slice(0, -before.length) + format : `text.${format}`;
};

/** A text changed in its place, for everyone. Leaving asks first if something would be lost. */
export const Editor = ({
  item,
  text: before,
  edit,
  onClose,
}: {
  item: Item;
  text: string;
  edit: Actions["edit"];
  onClose: () => void;
}) => {
  const { extension } = show(item);
  const [text, setText] = useState(before);
  const [format, setFormat] = useState(extension);
  const [leaving, setLeaving] = useState(false);
  const { busy, error, run } = useTask();
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    field.current?.focus();
    field.current?.setSelectionRange(before.length, before.length);
  }, []);
  const changed = text !== before || format !== extension;
  const leave = () => {
    if (changed && !leaving) setLeaving(true);
    else onClose();
  };
  const save = () => {
    if (busy || !text.trim()) return;
    if (!changed) return onClose();
    void run(async () => {
      await edit(item, {
        ...(text === before ? {} : { text }),
        ...(format === extension ? {} : { name: nameIn(format, item, extension) }),
      });
      onClose();
    });
  };
  return (
    <Panel
      label="Edit"
      tall
      onClose={leave}
      foot={
        <>
          {leaving && (
            <Button danger onClick={onClose}>
              Discard changes
            </Button>
          )}
          <Button main disabled={busy || !text.trim()} onClick={save}>
            {busy ? "Saving" : "Save"}
            {!busy && <Keys mod>↵</Keys>}
          </Button>
        </>
      }
    >
      <div class={css.writer}>
        <TextField
          field={field}
          className={css.field}
          extension={format}
          aria-label="Text"
          value={text}
          onInput={(event) => {
            setText(event.currentTarget.value);
            setLeaving(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) save();
          }}
        />
        {error && (
          <p class={css.error} role="alert">
            {error}
          </p>
        )}
        <div class={options.options}>
          <Format value={format} onChange={setFormat} />
        </div>
      </div>
    </Panel>
  );
};
