// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useLayoutEffect, useMemo, useRef } from "preact/hooks";
import type { Reader } from "../hooks/use-box";
import { useNarrow } from "../hooks/use-narrow";
import { moves } from "../lib/windows";
import type { Item } from "../sources/source";
import { Tile } from "./tile";
import css from "./wall.module.css";

/** The newest first; on a phone last, by the bar and the thumb. */
export const inWallOrder = (items: Item[], narrow: boolean) =>
  narrow ? [...items].reverse() : items;

const TIME = { duration: 250, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" };

/** A touch's click comes a little after the finger is gone. */
const CLICK_MS = 50;

/** Where it is now: a pause alone comes a frame later, and at first a frame is some 30 px. */
const hold = (move: Animation) => {
  const now = move.currentTime;
  move.pause();
  move.currentTime = now ?? 0;
};

/**
 * When one comes or goes, the others move to their new places instead of being there at once. Not
 * while something is pressed: a button that slides from under the finger gets no click.
 */
const useMoves = (items: Item[]) => {
  const list = useRef<HTMLUListElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    let timer = 0;
    const each = (act: (move: Animation) => void) => {
      for (const tile of list.current?.children ?? []) tile.getAnimations().forEach(act);
    };
    const press = () => {
      clearTimeout(timer);
      pressed.current = true;
      each(hold);
    };
    const release = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        pressed.current = false;
        each((move) => move.play());
      }, CLICK_MS);
    };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("pointerup", release, true);
    document.addEventListener("pointercancel", release, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("pointerup", release, true);
      document.removeEventListener("pointercancel", release, true);
    };
  }, []);
  const order = items.map(({ id }) => id).join();
  // While it is drawn again, they are still where they were.
  const before = useMemo(
    () =>
      new Map(Array.from(list.current?.children ?? [], (it) => [it, it.getBoundingClientRect()])),
    [order],
  );
  useLayoutEffect(() => {
    if (!before.size || !list.current || !moves()) return;
    const move = (tile: Element, frames: Keyframe[]) => {
      const moving = tile.animate(frames, TIME);
      if (pressed.current) hold(moving);
    };
    for (const tile of list.current.children) {
      const from = before.get(tile);
      const to = tile.getBoundingClientRect();
      if (!from) move(tile, [{ opacity: 0, transform: "scale(0.94)" }, {}]);
      else if (from.x !== to.x || from.y !== to.y) {
        const transform = `translate(${from.x - to.x}px, ${from.y - to.y}px)`;
        move(tile, [{ transform }, { transform: "none" }]);
      }
    }
  }, [order]);
  return list;
};

export const Wall = ({
  items,
  copied,
  read,
  near,
  chosen,
  onChoose,
  onCopy,
  onOpen,
  onMore,
}: {
  items: Item[];
  /** The ID of the item just copied. */
  copied: string | null;
  /** null from a server that cannot show images. */
  read: Reader | null;
  near: boolean;
  /** The IDs of those chosen, while some are being; null otherwise. */
  chosen: ReadonlySet<string> | null;
  /** By holding one, then by a tap; null where nothing can be done with several. */
  onChoose: ((item: Item) => void) | null;
  onCopy: (item: Item, text: string | null) => void;
  onOpen: (item: Item) => void;
  /** What can be done with it. */
  onMore: (item: Item) => void;
}) => {
  const narrow = useNarrow();
  const shown = inWallOrder(items, narrow);
  const list = useMoves(shown);
  return items.length ? (
    <ul class="wall" ref={list}>
      {shown.map((item) => (
        <Tile
          key={item.id}
          item={item}
          said={copied === item.id ? "Copied" : null}
          read={read}
          near={near}
          chosen={chosen ? chosen.has(item.id) : null}
          onChoose={onChoose}
          onCopy={onCopy}
          onOpen={onOpen}
          onMore={onMore}
        />
      ))}
    </ul>
  ) : (
    <p class={css.empty}>
      An empty box. What you put here shows up on every device that has it open.
    </p>
  );
};
