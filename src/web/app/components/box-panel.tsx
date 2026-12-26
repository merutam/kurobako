// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren } from "preact";
import { BoxForm } from "./box-form";
import css from "./box-panel.module.css";
import { Button } from "./button";
import { Panel } from "./panel";

/** A panel with the way to a box, by its name, always at its foot: under the thumb. */
export const BoxPanel = ({
  label,
  action,
  encrypted,
  way = "Close",
  onOpen,
  onClose,
  children,
}: {
  label: string;
  action?: string;
  encrypted?: boolean;
  /** What the way out says. */
  way?: string;
  onOpen: (box: string) => void;
  onClose: () => void;
  children?: ComponentChildren;
}) => (
  <Panel
    label={label}
    typing
    onClose={onClose}
    foot={
      <div class={css.foot}>
        <BoxForm action={action} encrypted={encrypted} onOpen={onOpen} />
        <Button onClick={onClose}>{way}</Button>
      </div>
    }
  >
    {children}
  </Panel>
);
