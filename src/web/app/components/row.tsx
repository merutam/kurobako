// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren } from "preact";
import { FileButton } from "./button";
import { Icon, type IconName } from "./icon";
import css from "./row.module.css";

type Look = {
  icon: IconName;
  danger?: boolean;
  note?: ComponentChildren;
  children: ComponentChildren;
};

const Inside = ({ icon, note, children }: Look) => (
  <>
    <Icon name={icon} />
    <span class={css.name}>{children}</span>
    {note && <span class={css.note}>{note}</span>}
  </>
);
const classOf = ({ danger }: Look) => (danger ? `${css.row} ${css.danger}` : css.row);

/** One thing to do, in a sheet's list. */
export const Row = ({
  onClick,
  disabled,
  ...look
}: Look & { onClick: () => void; disabled?: boolean }) => (
  <button type="button" class={classOf(look)} disabled={disabled} onClick={onClick}>
    <Inside {...look} />
  </button>
);
/** `here`: in the place of this page, for the site's own. */
export const LinkRow = ({ href, here, ...look }: Look & { href: string; here?: boolean }) => (
  <a
    class={classOf(look)}
    href={href}
    {...(here ? {} : { target: "_blank", rel: "noopener noreferrer" })}
  >
    <Inside {...look} />
  </a>
);
export const FileRow = ({
  accept,
  disabled,
  onFiles,
  ...look
}: Look & { accept?: string; disabled?: boolean; onFiles: (files: File[]) => void }) => (
  <FileButton className={classOf(look)} accept={accept} disabled={disabled} onFiles={onFiles}>
    <Inside {...look} />
  </FileButton>
);
export const Rows = ({ children }: { children: ComponentChildren }) => (
  <div class={css.rows}>{children}</div>
);
