// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { FileButton } from "./button";
import css from "./dock.module.css";
import { Icon } from "./icon";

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
}) => (
  <nav class={css.dock} aria-label="Actions">
    {onMenu && (
      <button type="button" class={css.action} onClick={onMenu}>
        <Icon name="box" />
        Box
      </button>
    )}
    {writes && (
      <>
        <FileButton
          className={css.action}
          // A phone asks for its photos; Write takes any file there.
          accept={onMenu ? "image/*" : undefined}
          disabled={disabled || !files}
          onFiles={onFiles}
        >
          <Icon name={onMenu ? "photo" : "file"} />
          {onMenu ? "Photo" : "Files"}
        </FileButton>
        <button type="button" class={css.action} disabled={disabled} onClick={onWrite}>
          <Icon name="edit" />
          Write
        </button>
        <button
          type="button"
          class={`${css.action} ${css.main}`}
          disabled={disabled || sending}
          onClick={onPaste}
        >
          <Icon name="paste" />
          {sending ? "Sending" : "Paste"}
        </button>
      </>
    )}
  </nav>
);
