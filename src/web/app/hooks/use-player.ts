// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { createContext } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { createSkipper } from "../lib/damaged";
import type { Item } from "../sources/source";

/** A sound and what plays it: an element with the browser's own controls, moved from place to place. */
export type Track = { item: Item; audio: HTMLAudioElement };

const discard = ({ audio }: Track) => {
  audio.pause();
  audio.remove();
  audio.removeAttribute("src");
  audio.load();
};

/**
 * What plays on while its item is closed: one at a time. An element keeps playing when it is moved
 * within the page, so an item's sheet has it while it is open (`take`), and gives it back
 * (`leave`) to a hidden place, with the bar (components/player.tsx) to say so.
 */
export const usePlayer = (
  /** Another one: what played here stops. */
  box: string | null,
  /** Said on a locked screen; null keeps the page's title from it, which may be a secret name. */
  titleOf: (item: Item) => string | null,
) => {
  const place = useRef<HTMLDivElement>(null);
  const playing = useRef<Track | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [paused, setPaused] = useState(true);
  /** The ID of the sound whose sheet is open. */
  const [open, setOpen] = useState<string | null>(null);

  const player = useMemo(() => {
    const change = (next: Track | null) => {
      if (playing.current && playing.current !== next) discard(playing.current);
      playing.current = next;
      setTrack(next);
      if (!next && navigator.mediaSession) navigator.mediaSession.metadata = null;
    };
    const tell = ({ item, audio }: Track) => {
      const { mediaSession } = navigator;
      if (!mediaSession || typeof MediaMetadata === "undefined") return;
      mediaSession.metadata = new MediaMetadata({
        title: titleOf(item) ?? "Audio",
        artist: "Kurobako",
      });
      mediaSession.setActionHandler("seekto", ({ seekTime }) => {
        if (seekTime !== undefined) audio.currentTime = seekTime;
      });
    };
    const make = (item: Item, src: string, onBroken: () => void): Track => {
      const audio = document.createElement("audio");
      const made = { item, audio };
      const skip = createSkipper();
      audio.controls = true;
      audio.preload = "metadata";
      audio.onplay = () => {
        change(made);
        setPaused(false);
        tell(made);
      };
      audio.onpause = () => playing.current === made && setPaused(true);
      audio.onended = () => {
        // With its sheet open, it can be played again there.
        if (playing.current === made && audio.parentNode === place.current) change(null);
      };
      audio.onerror = () => {
        if (skip(audio)) return;
        if (audio.parentNode === place.current) change(null);
        else onBroken();
      };
      audio.src = src;
      return made;
    };
    return {
      take: (item: Item, src: string, onBroken: () => void) => {
        const known = playing.current;
        const same = known?.item.id === item.id && known.item.updatedAt === item.updatedAt;
        setOpen(item.id);
        return known && same ? known : make(item, src, onBroken);
      },
      leave: (left: Track) => {
        setOpen(null);
        if (playing.current !== left) return discard(left);
        if (left.audio.paused) return change(null);
        place.current?.append(left.audio);
      },
      toggle: () => {
        const audio = playing.current?.audio;
        if (audio?.paused) audio.play().catch(() => {});
        else audio?.pause();
      },
      stop: () => change(null),
    };
  }, [titleOf]);

  useEffect(() => {
    // Any other sound of the page, as a video's, takes its place.
    const other = ({ target }: Event) => {
      if (target instanceof HTMLVideoElement && !target.muted) player.stop();
    };
    document.addEventListener("play", other, true);
    return () => document.removeEventListener("play", other, true);
  }, [player]);
  useEffect(() => () => player.stop(), [box, player]);

  return { ...player, place, track: track?.item.id === open ? null : track, paused };
};
export type Player = Pick<ReturnType<typeof usePlayer>, "take" | "leave">;

/** null where a sound only plays in its place, as on a shared item's page. */
export const PlayerContext = createContext<Player | null>(null);
