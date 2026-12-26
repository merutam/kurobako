// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { Shown } from "../lib/item";
import type { Item, Contents as Loaded } from "../sources/source";
import { Bundle } from "./bundle";
import { Code } from "./code";
import css from "./contents.module.css";
import { InPlace, Sound } from "./player";

/** An item's contents, as far as they are known: a name or a beginning until the rest comes. */
export const Contents = ({
  shown: { kind, label, extension },
  value = {},
  item,
}: {
  shown: Shown;
  value?: Loaded;
  /** Given when its sound may play on once this closes. */
  item?: Item;
}) => {
  const { text = label, image, video, audio, bundle, note } = value;
  return (
    <div class={`${css.contents} ${css[kind]}`}>
      {image ? (
        <img class={css.media} src={image} alt={label} />
      ) : audio && item ? (
        <Sound item={item} label={label} audio={audio} />
      ) : video || audio ? (
        <InPlace label={label} video={video} audio={audio} />
      ) : bundle ? (
        <Bundle entries={bundle} />
      ) : extension && kind === "text" ? (
        <Code text={text} extension={extension} />
      ) : (
        <p class={css.text}>{note ?? text}</p>
      )}
    </div>
  );
};
