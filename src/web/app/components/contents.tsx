// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { createSkipper } from "../lib/damaged";
import type { Shown } from "../lib/item";
import type { Contents as Loaded } from "../sources/source";
import { Bundle } from "./bundle";
import { Code } from "./code";
import css from "./contents.module.css";

const Player = ({ label, video, audio }: { label: string; video?: string; audio?: string }) => {
  // Whether a browser plays it only shows when it tries.
  const [broken, setBroken] = useState(false);
  const [skip] = useState(createSkipper);
  const player = {
    controls: true,
    preload: "metadata",
    onError: ({ currentTarget }: { currentTarget: HTMLMediaElement }) => {
      if (!skip(currentTarget)) setBroken(true);
    },
  } as const;
  return (
    <>
      {(audio || broken) && <p class={css.text}>{label}</p>}
      {broken ? (
        <p role="alert">This browser cannot play it. Download it to open it in another app.</p>
      ) : video ? (
        <video {...player} class={css.media} src={video} playsInline />
      ) : (
        <audio {...player} class={css.player} src={audio} />
      )}
    </>
  );
};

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
      ) : video || audio ? (
        <Player label={label} video={video} audio={audio} />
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
