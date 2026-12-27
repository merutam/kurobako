// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren } from "preact";
import { BoxForm } from "./box-form";
import { Panel, type Way, WayOut } from "./panel";

/** A panel with the way to a box, by its name, always at its foot: under the thumb. */
export const BoxPanel = ({
  label,
  action,
  encrypted,
  way,
  onOpen,
  onClose,
  children,
}: {
  label: string;
  action?: string;
  encrypted?: boolean;
  way?: Way;
  onOpen: (box: string) => void;
  onClose: () => void;
  children?: ComponentChildren;
}) => (
  <Panel
    label={label}
    typing
    onClose={onClose}
    wholeFoot={
      <BoxForm
        action={action}
        encrypted={encrypted}
        wayOut={<WayOut way={way} onClick={onClose} />}
        onOpen={onOpen}
      />
    }
  >
    {children}
  </Panel>
);
