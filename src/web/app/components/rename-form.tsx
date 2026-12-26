// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import form from "./box-form.module.css";
import { Button } from "./button";

export const RenameForm = ({
  name,
  busy,
  onRename,
}: {
  name: string;
  busy: boolean;
  onRename: (name: string) => void;
}) => {
  const [typed, setTyped] = useState(name);
  return (
    <form
      class={form.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (typed.trim()) onRename(typed.trim());
      }}
    >
      <label class={form.name}>
        <input
          aria-label="New name"
          autocomplete="off"
          spellcheck={false}
          value={typed}
          onInput={(event) => setTyped(event.currentTarget.value)}
        />
      </label>
      <div class={form.buttons}>
        <Button type="submit" main wide disabled={busy || !typed.trim()}>
          {busy ? "Renaming" : "Rename"}
        </Button>
      </div>
    </form>
  );
};
