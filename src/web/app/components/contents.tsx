// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { Shown } from "../lib/item";
import { isMarkdown } from "../lib/markdown";
import type { Item, Contents as Loaded } from "../sources/source";
import { Code } from "./code";
import css from "./contents.module.css";
import { Linked } from "./linked";
import { Markdown } from "./markdown";
import { OnceFile } from "./once-file";
import { InPlace, Sound } from "./player";

/** A longer one is shown as it was written. */
const MAX_FORMATTED = 60_000;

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
  const { text = label, image, video, audio, file, note } = value;
  return (
    <div
      class={["kind", css.contents, kind === "text" && css.text, (image || video) && css.whole]
        .filter(Boolean)
        .join(" ")}
      data-kind={kind}
    >
      {image ? (
        <img class={css.media} src={image} alt={label} />
      ) : audio && item ? (
        <Sound item={item} label={label} audio={audio} />
      ) : video || audio ? (
        <InPlace label={label} video={video} audio={audio} />
      ) : file ? (
        <OnceFile {...file} />
      ) : kind === "text" && isMarkdown(extension) && text.length <= MAX_FORMATTED ? (
        <Markdown text={text} links />
      ) : extension && kind === "text" ? (
        <Code text={text} extension={extension} />
      ) : (
        <p class={css.text}>
          {note ?? (kind === "text" || kind === "link" ? <Linked text={text} links /> : text)}
        </p>
      )}
    </div>
  );
};
