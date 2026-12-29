// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { BoxForm } from "./box-form";
import { Panel, type Way, WayOut } from "./panel";

/** Not on a phone, where the focus would bring up its keyboard unasked. */
const typesAtOnce = () => window.matchMedia("(min-width: 700px) and (pointer: fine)").matches;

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
  /** As BoxForm's. */
  encrypted?: boolean;
  way?: Way;
  onOpen: (box: string) => void;
  onClose: () => void;
  children?: ComponentChildren;
}) => {
  const name = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (typesAtOnce()) name.current?.focus();
  }, []);
  return (
    <Panel
      label={label}
      typing
      onClose={onClose}
      wholeFoot={
        <BoxForm
          field={name}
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
};
