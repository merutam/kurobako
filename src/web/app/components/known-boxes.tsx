// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { boxTitle, type Places } from "../lib/places";
import { Icon } from "./icon";
import css from "./known-boxes.module.css";

/** Boxes opened on this device before: each can be opened, or taken off the list. */
export const KnownBoxes = ({
  box,
  places,
  onOpen,
}: {
  /** The one on screen, left out. */
  box?: string;
  places: Places;
  onOpen: (box: string) => void;
}) => {
  const [boxes, setBoxes] = useState(places.known);
  const others = boxes.filter((name) => name !== box);
  return others.length ? (
    <>
      <h3 class={css.heading}>Your boxes</h3>
      <ul class={css.boxes}>
        {others.map((name) => (
          <li key={name}>
            <button type="button" class={css.box} onClick={() => onOpen(name)}>
              {boxTitle(name)}
            </button>
            <button
              type="button"
              class={css.forget}
              aria-label={`Remove /${name} from this list`}
              onClick={() => setBoxes(places.forget(name))}
            >
              <Icon name="x" size={16} />
            </button>
          </li>
        ))}
      </ul>
    </>
  ) : null;
};
