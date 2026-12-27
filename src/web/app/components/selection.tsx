// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useState } from "preact/hooks";
import type { Actions } from "../hooks/use-box";
import { useTask } from "../hooks/use-task";
import type { Item } from "../sources/source";
import { Button } from "./button";
import { Icon } from "./icon";
import css from "./selection.module.css";

/** In the place of the actions while items are being chosen: what can be done with all of them. */
export const Selection = ({
  items,
  chosen,
  remove,
  onChoose,
  onClose,
}: {
  items: Item[];
  /** Only of items that are still there. */
  chosen: Item[];
  remove: Actions["remove"];
  onChoose: (items: Item[]) => void;
  onClose: () => void;
}) => {
  /** Asked once more, about these: choosing others asks again. */
  const [sure, setSure] = useState<string | null>(null);
  const { busy, error, run } = useTask();
  const ids = chosen.map(({ id }) => id).join();
  const all = items.length > 0 && chosen.length === items.length;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const removeAll = async () => {
    // One by one: through a connector each is a call, and one that fails leaves the rest chosen.
    for (const item of chosen) await remove(item);
    onClose();
  };
  return (
    <section class={css.selection} aria-label="Selection">
      <p role={error ? "alert" : "status"} class={error ? css.error : undefined}>
        {error ?? `${chosen.length} selected`}
      </p>
      <div>
        <Button round aria-label="Cancel selection" disabled={busy} onClick={onClose}>
          <Icon name="x" />
        </Button>
        <Button disabled={busy} onClick={() => onChoose(all ? [] : items)}>
          {all ? "Select none" : "Select all"}
        </Button>
        <Button
          main
          disabled={busy || !chosen.length}
          onClick={() => (sure === ids ? run(removeAll) : setSure(ids))}
        >
          <Icon name="trash" />
          {busy ? "Deleting" : sure === ids && ids ? `Delete ${chosen.length}?` : "Delete"}
        </Button>
      </div>
    </section>
  );
};
