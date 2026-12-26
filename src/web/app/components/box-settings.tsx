// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { boxTitle } from "../lib/places";
import { keepSendSettings, sendSettings } from "../lib/send-settings";
import type { Limits } from "../sources/source";
import css from "./box-settings.module.css";
import { Button } from "./button";
import { Panel } from "./panel";
import { SendOptions } from "./send-options";

export const BoxSettings = ({
  box,
  limits,
  onBack,
}: {
  box: string;
  limits: Limits;
  onBack: () => void;
}) => {
  const [settings, setSettings] = useState(() => sendSettings(box));
  return (
    <Panel
      label="Send settings"
      onClose={onBack}
      foot={
        <Button wide onClick={onBack}>
          Back
        </Button>
      }
    >
      <p class={css.about}>
        How everything you send to {boxTitle(box)} from this device goes, Paste included. Write lets
        you change it for one send.
      </p>
      <SendOptions
        value={settings}
        limits={limits}
        onChange={(next) => setSettings(keepSendSettings(box, next))}
      />
    </Panel>
  );
};
