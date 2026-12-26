// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useMemo, useRef, useState } from "preact/hooks";
import type { Reader } from "../hooks/use-box";
import { useLoaded } from "../hooks/use-loaded";
import { useSeen } from "../hooks/use-seen";
import { blurOf } from "../lib/thumbhash";
import type { Item } from "../sources/source";
import css from "./tile.module.css";

type State = "coming" | "shown" | "broken";

const Whole = ({
  item,
  read,
  onState,
}: {
  item: Item;
  read: Reader;
  onState: (state: State) => void;
}) => {
  const { value } = useLoaded(() =>
    read(item).then(
      (contents) => {
        if (!contents.image) onState("broken");
        return contents;
      },
      (problem) => {
        onState("broken");
        throw problem;
      },
    ),
  );
  return value?.image ? (
    <img
      src={value.image}
      alt=""
      onLoad={() => onState("shown")}
      // Some kinds, as a phone's HEIC, no other browser draws: the tile then keeps its name.
      onError={() => onState("broken")}
    />
  ) : null;
};

/**
 * A tile's photo, fetched once it comes near the screen; until then its blur, if it was sent with
 * one. Where there is only the blur, the tile's name goes over it.
 */
export const Photo = ({
  item,
  read,
}: {
  item: Item;
  /** null: it is too large to show here. */
  read: Reader | null;
}) => {
  const place = useRef<HTMLSpanElement>(null);
  const seen = useSeen(place);
  const [state, setState] = useState<State>("coming");
  const blur = useMemo(() => blurOf(item.thumbhash), [item.thumbhash]);
  const covers = state === "shown" || (blur && read && state === "coming");
  return (
    <span
      ref={place}
      class={`${css.photo} ${covers ? css.covers : blur ? css.behind : ""}`}
      style={blur && state !== "shown" ? { backgroundImage: `url(${blur})` } : undefined}
    >
      {seen && read && state !== "broken" && <Whole item={item} read={read} onState={setState} />}
    </span>
  );
};
