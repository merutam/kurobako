// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import type { Places } from "../lib/places";
import css from "./box-tools.module.css";
import { Row } from "./row";

/** For an encrypted box, whose name is its key: among "Your boxes" only if asked for. */
export const RememberRow = ({
  box,
  kept,
  forget,
}: {
  box: string;
  kept: NonNullable<Places["kept"]>;
  forget: Places["forget"];
}) => {
  const [on, setOn] = useState(() => kept.has(box));
  return (
    <>
      <Row
        icon="bookmark"
        note={on ? "on" : "off"}
        onClick={() => {
          if (on) forget(box);
          else kept.add(box);
          // As it is: a browser may refuse to store it.
          setOn(kept.has(box));
        }}
      >
        Remember on this device
      </Row>
      {on && (
        <p class={css.old} role="status">
          Its secret name is stored here: anyone who uses this browser can open this box.
        </p>
      )}
    </>
  );
};
