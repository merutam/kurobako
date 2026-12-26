// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { Shown } from "../lib/item";
import type { Contents as Loaded } from "../sources/source";
import { Bundle } from "./bundle";
import { Code } from "./code";
import css from "./contents.module.css";

/** An item's contents, as far as they are known: a name or a beginning until the rest comes. */
export const Contents = ({
  shown: { kind, label, extension },
  value = {},
}: {
  shown: Shown;
  value?: Loaded;
}) => {
  const { text = label, image, video, audio, bundle, note } = value;
  return (
    <div class={`${css.contents} ${css[kind]}`}>
      {image ? (
        <img class={css.media} src={image} alt={label} />
      ) : video ? (
        // biome-ignore lint/a11y/useMediaCaption: whoever sent it sent no captions.
        <video class={css.media} src={video} controls playsInline preload="metadata" />
      ) : audio ? (
        <>
          <p class={css.text}>{label}</p>
          {/* biome-ignore lint/a11y/useMediaCaption: whoever sent it sent no captions. */}
          <audio class={css.media} src={audio} controls preload="metadata" />
        </>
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
