// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren } from "preact";
import { useDialog } from "../hooks/use-dialog";
import { useNarrow } from "../hooks/use-narrow";
import { Button } from "./button";
import { Icon } from "./icon";
import css from "./panel.module.css";

/** "menu": back to a phone's menu; on a desktop there is none, and it closes. */
export type Way = "close" | "back" | "menu";

/** The way out of a window: always the same, in the same corner, where a thumb is. */
export const WayOut = ({ way = "close", onClick }: { way?: Way; onClick: () => void }) => {
  const narrow = useNarrow();
  const back = way === "back" || (way === "menu" && narrow);
  return (
    <Button round aria-label={back ? "Back" : "Close"} onClick={onClick}>
      <Icon name={back ? "back" : "x"} />
    </Button>
  );
};

/**
 * Over the page: a sheet that comes up from the foot of a phone, a window on a desktop. Its foot is
 * always in sight, over a keyboard too: the way out at its left, what it is for at its right.
 */
export const Panel = ({
  label,
  title = label,
  tall,
  typing = tall,
  fits,
  way,
  foot,
  wholeFoot,
  onClose,
  children,
}: {
  label: string;
  /** null: what it shows is its own title. */
  title?: string | null;
  /** The whole screen of a phone, to write in. */
  tall?: boolean;
  /**
   * One types in it: a phone on its side shows only a strip of it over its keyboard, so it starts
   * at the top, with what is typed first.
   */
  typing?: boolean;
  /** One of its children gives up height, so that the rest shows without scrolling. */
  fits?: boolean;
  way?: Way;
  /** Beside the way out; the last one is the main one. */
  foot?: ComponentChildren;
  /** In place of all of the foot: it has the way out (WayOut) in it. */
  wholeFoot?: ComponentChildren;
  onClose: () => void;
  children: ComponentChildren;
}) => {
  const dialog = useDialog(onClose);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself.
    <dialog
      {...dialog}
      class={["window", css.panel, tall && css.tall, typing && css.typing, fits && css.fits]
        .filter(Boolean)
        .join(" ")}
      aria-label={label}
      onClick={(event) => {
        // Only the backdrop: everything inside is a child.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div class={css.body}>
        {title && <h2 class={css.title}>{title}</h2>}
        <div class={css.contents}>{children}</div>
        <div class={css.foot}>
          {wholeFoot ?? (
            <>
              <WayOut way={way} onClick={onClose} />
              <div class={css.actions}>{foot}</div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
};
