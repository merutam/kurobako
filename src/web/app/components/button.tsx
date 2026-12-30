// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren, JSX } from "preact";
import { newTab } from "../lib/new-tab";
import css from "./button.module.css";

type Look = {
  main?: boolean;
  wide?: boolean;
  danger?: boolean;
  round?: boolean;
  children: ComponentChildren;
};

const classOf = ({ main, wide, danger, round }: Look) =>
  ["button", main && "primary", wide && css.wide, danger && css.danger, round && css.round]
    .filter(Boolean)
    .join(" ");

/** `main` is the one thing a screen is for; `wide` takes the room left in its row; `round` has an icon alone. */
export const Button = ({
  main,
  wide,
  danger,
  round,
  children,
  ...rest
}: Look & JSX.IntrinsicElements["button"]) => (
  <button type="button" {...rest} class={classOf({ main, wide, danger, round, children })}>
    {children}
  </button>
);

/** Opens outside the page (lib/new-tab.ts), or with `download` saves what is there and stays. */
export const LinkButton = ({
  href,
  download,
  children,
  ...look
}: Look & { href: string; download?: boolean }) => (
  <a
    class={classOf({ ...look, children })}
    href={href}
    {...(download ? { download: true } : newTab(href))}
  >
    {children}
  </a>
);

/** Looks like a button, and asks the device for files. */
export const FileButton = ({
  accept,
  className,
  disabled,
  onFiles,
  children,
}: {
  accept?: string;
  /** In place of a button's own look. */
  className?: string;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  children: ComponentChildren;
}) => (
  <label class={className ?? "button"} data-disabled={disabled ? "" : undefined}>
    {children}
    <input
      class={css.input}
      type="file"
      multiple
      accept={accept}
      disabled={disabled}
      onChange={(event) => {
        const field = event.currentTarget;
        const files = [...(field.files ?? [])];
        // So the same file can be chosen again.
        field.value = "";
        if (files.length) onFiles(files);
      }}
    />
  </label>
);
