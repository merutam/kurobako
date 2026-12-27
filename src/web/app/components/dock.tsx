// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { FileButton } from "./button";
import css from "./dock.module.css";
import { Icon } from "./icon";

/** By hand and not by width: a phone on its side is as wide as a small desktop. */
const touch = window.matchMedia("(pointer: coarse)").matches;

/** What one does with a box all the time: at the foot of a phone, atop a desktop's side column. */
export const Dock = ({
  writes,
  disabled,
  files,
  sending,
  onMenu,
  onFiles,
  onPaste,
  onWrite,
}: {
  /** false: there is only the menu. */
  writes: boolean;
  disabled: boolean;
  /** Whether the server takes files. */
  files: boolean;
  sending: boolean;
  /** null: the menu is on screen already. */
  onMenu: (() => void) | null;
  onFiles: (files: File[]) => void;
  onPaste: () => void;
  onWrite: () => void;
}) => {
  const photos = touch || Boolean(onMenu);
  // The one used most is nearest to the thumb: last at a phone's foot, first in a desktop's column.
  const actions = [
    <FileButton
      key="files"
      className={css.action}
      // A phone has a picker of its own for photos; Write takes any file there.
      accept={photos ? "image/*" : undefined}
      disabled={disabled || !files}
      onFiles={onFiles}
    >
      <Icon name={photos ? "photo" : "file"} />
      {photos ? "Photo" : "Files"}
    </FileButton>,
    <button key="write" type="button" class={css.action} disabled={disabled} onClick={onWrite}>
      <Icon name="edit" />
      Write
    </button>,
    <button
      key="paste"
      type="button"
      class={`${css.action} ${css.main}`}
      disabled={disabled || sending}
      onClick={onPaste}
    >
      <Icon name="paste" />
      {sending ? "Sending" : "Paste"}
    </button>,
  ];
  return (
    <nav class={css.dock} aria-label="Actions">
      {onMenu && (
        <button type="button" class={css.action} onClick={onMenu}>
          <Icon name="box" />
          Box
        </button>
      )}
      {writes && (onMenu ? actions : actions.reverse())}
    </nav>
  );
};
