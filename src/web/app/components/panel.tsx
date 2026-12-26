// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren } from "preact";
import { useDialog } from "../hooks/use-dialog";
import css from "./panel.module.css";

/**
 * Over the page: a sheet that comes up from the foot of a phone, a window on a desktop. Its
 * `foot`, with the way out, is always at the bottom, where the thumb is.
 */
export const Panel = ({
  label,
  title = label,
  tall,
  typing = tall,
  foot,
  onClose,
  children,
}: {
  label: string;
  /** null: what it shows is its own title. */
  title?: string | null;
  /** The whole screen of a phone, from the top: a keyboard comes up under it. */
  tall?: boolean;
  /**
   * One types in it: a phone on its side shows only a strip of it over its keyboard, so it starts
   * at the top, with what is typed first.
   */
  typing?: boolean;
  foot?: ComponentChildren;
  onClose: () => void;
  children: ComponentChildren;
}) => {
  const dialog = useDialog(onClose);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself.
    <dialog
      {...dialog}
      class={[css.panel, tall && css.tall, typing && css.typing].filter(Boolean).join(" ")}
      aria-label={label}
      onClick={(event) => {
        // Only the backdrop: everything inside is a child.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div class={css.body}>
        {title && <h2 class={css.title}>{title}</h2>}
        <div class={css.contents}>{children}</div>
        {foot && <div class={css.foot}>{foot}</div>}
      </div>
    </dialog>
  );
};
