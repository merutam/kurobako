// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { useTask } from "../hooks/use-task";
import { boxTitle } from "../lib/places";
import type { Abilities, Cloned } from "../sources/source";
import { BoxPanel } from "./box-panel";
import css from "./box-settings.module.css";
import { Button } from "./button";
import { Problem } from "./problem";

const told = ({ copied, skipped }: Cloned) => `${copied} copied, ${skipped} skipped`;

/** A view's items, copied to a box of one's own. */
export const Clone = ({
  clone,
  limited,
  onOpen,
  onBack,
}: {
  clone: NonNullable<Abilities["clone"]>;
  /** Whether some items open a limited number of times. */
  limited: boolean;
  onOpen: (box: string) => void;
  onBack: () => void;
}) => {
  const { busy, error, run } = useTask();
  const [spends, setSpends] = useState(false);
  const [done, setDone] = useState<Cloned>({ copied: 0, skipped: 0 });
  /** The box that has them all. */
  const [into, setInto] = useState<string | null>(null);
  return (
    <BoxPanel
      label="Copy to a new box"
      action="Copy"
      way="menu"
      onOpen={(box) => {
        if (busy) return;
        setDone({ copied: 0, skipped: 0 });
        setInto(null);
        run(async () => {
          setDone(await clone(box, spends, setDone));
          setInto(box);
        });
      }}
      onClose={onBack}
    >
      <p class={css.about}>Copies what is here now. What changes later does not follow.</p>
      {limited && (
        <label class="check">
          <input
            type="checkbox"
            checked={spends}
            onChange={(event) => setSpends(event.currentTarget.checked)}
          />
          Also what opens a limited number of times: a copy is one of them
        </label>
      )}
      {busy && <p role="status">Copying: {told(done)}</p>}
      {error && (
        <Problem>
          Stopped: {told(done)}. {error}
        </Problem>
      )}
      {into && (
        <>
          <p role="status">Done: {told(done)}</p>
          <Button main onClick={() => onOpen(into)}>
            Open {boxTitle(into)}
          </Button>
        </>
      )}
    </BoxPanel>
  );
};
