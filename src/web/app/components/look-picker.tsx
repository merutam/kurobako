// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { applyLook, currentLook, LOOKS, type Look, MODES } from "../lib/look";
import { Button } from "./button";
import css from "./look-picker.module.css";
import { Panel } from "./panel";
import { Segments } from "./segments";

/** On this device only. */
export const LookPicker = ({ onBack }: { onBack: () => void }) => {
  const [look, setLook] = useState(currentLook);
  const change = (part: Partial<Look>) => setLook(applyLook({ ...look, ...part }));
  return (
    <Panel
      label="Theme"
      onClose={onBack}
      foot={
        <Button wide onClick={onBack}>
          Back
        </Button>
      }
    >
      <div class={css.themes}>
        {LOOKS.map(([id, name]) => (
          <button
            key={id}
            type="button"
            class={css.theme}
            aria-pressed={look.theme === id}
            onClick={() => change({ theme: id })}
          >
            <i data-swatch={id} />
            {name}
          </button>
        ))}
      </div>
      <Segments
        label="Day or night"
        options={MODES}
        value={look.mode}
        onChange={(mode) => change({ mode })}
      />
    </Panel>
  );
};
