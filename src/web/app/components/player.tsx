// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useContext, useLayoutEffect, useRef, useState } from "preact/hooks";
import { PlayerContext, type usePlayer } from "../hooks/use-player";
import { createSkipper } from "../lib/damaged";
import type { Item } from "../sources/source";
import { Icon } from "./icon";
import css from "./player.module.css";

const Broken = () => (
  <p role="alert">This browser cannot play it. Download it to open it in another app.</p>
);

/** A video, or a sound that stops with its page. */
export const InPlace = ({
  label,
  video,
  audio,
}: {
  label: string;
  video?: string;
  audio?: string;
}) => {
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
      {(audio || broken) && <p class={css.label}>{label}</p>}
      {broken ? (
        <Broken />
      ) : video ? (
        <video {...player} class={css.video} src={video} playsInline />
      ) : (
        <audio {...player} class={css.audio} src={audio} />
      )}
    </>
  );
};

/** A sound that plays on once its sheet is closed (hooks/use-player.ts). */
export const Sound = ({ item, label, audio }: { item: Item; label: string; audio: string }) => {
  const player = useContext(PlayerContext);
  const place = useRef<HTMLDivElement>(null);
  const [broken, setBroken] = useState(false);
  // Moved before the sheet goes: out of the page, it would stop.
  useLayoutEffect(() => {
    if (!player) return;
    const track = player.take(item, audio, () => setBroken(true));
    place.current?.append(track.audio);
    return () => player.leave(track);
  }, []);
  if (!player) return <InPlace label={label} audio={audio} />;
  return (
    <>
      <p class={css.label}>{label}</p>
      {broken && <Broken />}
      <div class={css.audio} hidden={broken} ref={place} />
    </>
  );
};

/** What plays while its item is closed. */
export const PlayerBar = ({
  player: { track, paused, toggle, stop },
  onOpen,
}: {
  player: ReturnType<typeof usePlayer>;
  onOpen: (item: Item) => void;
}) => {
  if (!track) return null;
  const name = track.item.filename ?? "Audio";
  return (
    <section class={css.bar} aria-label="Playing">
      <button type="button" aria-label={paused ? "Play" : "Pause"} onClick={toggle}>
        <Icon name={paused ? "play" : "pause"} />
      </button>
      <button type="button" class={css.name} title={name} onClick={() => onOpen(track.item)}>
        {name}
      </button>
      <button type="button" aria-label="Stop" onClick={stop}>
        <Icon name="x" size={20} />
      </button>
    </section>
  );
};
