// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren, RefObject } from "preact";
import { useState } from "preact/hooks";
import { SEALED_PATH } from "../../../domain/routing";
import { randomName, strengthOf } from "../../client/lib/names.js";
import { boxFrom, isEncrypted } from "../lib/places";
import { recall, remember } from "../lib/stored";
import css from "./box-form.module.css";
import { Button } from "./button";
import { Icon } from "./icon";

/** Whether the last box opened by its name was encrypted. Only that, and never which. */
const KEY = "kurobako-encrypted";
const isChoice = (value: unknown): value is boolean => typeof value === "boolean";

/** A box by its name, which is all it takes to open it: so also a name nobody guesses. */
export const BoxForm = ({
  action = "Open",
  encrypted: first = true,
  only = false,
  wayOut,
  field,
  onOpen,
}: {
  /** What its button says. */
  action?: string;
  /** Until a person chooses: from then on, as the last time. */
  encrypted?: boolean;
  /** Asked for by the address of encrypted ones: on, whatever the last was. */
  only?: boolean;
  /** Of the window it is the foot of: its button goes beside it. */
  wayOut?: ComponentChildren;
  field?: RefObject<HTMLInputElement | null>;
  onOpen: (box: string) => void;
}) => {
  const [typed, setTyped] = useState("");
  const canEncrypt = Boolean(globalThis.crypto?.subtle);
  const [encrypted, setEncrypted] = useState(
    () => canEncrypt && (only || recall(KEY, isChoice, first)),
  );
  const [wrong, setWrong] = useState<string | null>(null);
  const sealed = encrypted || isEncrypted(typed.trim().replace(/^\//, ""));
  const about = () => {
    if (sealed && typed.trim()) return strengthOf(typed.trim())?.text;
    if (sealed) return "Only who has the name can read it. A lost name is lost for good.";
    return canEncrypt ? "A new name makes a new box." : "Encryption needs HTTPS.";
  };
  const open = (
    <Button type="submit" main>
      {action}
    </Button>
  );
  return (
    <form
      class={wayOut ? `${css.form} ${css.foot}` : css.form}
      onSubmit={(event) => {
        event.preventDefault();
        const found = boxFrom(typed, encrypted);
        if ("wrong" in found) return setWrong(found.wrong);
        if (canEncrypt) remember(KEY, isEncrypted(found.box));
        onOpen(found.box);
      }}
    >
      <div class={css.line}>
        <label class={css.name}>
          <span aria-hidden="true">{encrypted ? `${SEALED_PATH}#` : "/"}</span>
          <input
            ref={field}
            aria-label="Box name"
            placeholder={encrypted ? "secret name" : "another box"}
            autocapitalize="none"
            autocomplete="off"
            spellcheck={false}
            value={typed}
            onInput={(event) => {
              setTyped(event.currentTarget.value);
              setWrong(null);
            }}
          />
        </label>
        {!wayOut && open}
      </div>
      <div class={css.line}>
        <label class={`check ${css.encrypted}`}>
          <input
            type="checkbox"
            checked={encrypted}
            disabled={!canEncrypt}
            onChange={(event) => {
              setEncrypted(event.currentTarget.checked);
              setWrong(null);
            }}
          />
          Encrypted
        </label>
        <Button
          onClick={() => {
            setTyped(randomName());
            setWrong(null);
          }}
        >
          <Icon name="dice" />
          Random name
        </Button>
      </div>
      {/* Always there and always as tall, so that nothing moves while one types. */}
      <p class={wrong ? `${css.about} ${css.wrong}` : css.about} role={wrong ? "alert" : undefined}>
        {wrong ?? about()}
      </p>
      {wayOut && (
        <div class={css.line}>
          {wayOut}
          {open}
        </div>
      )}
    </form>
  );
};
