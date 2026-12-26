// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { useTask } from "../hooks/use-task";
import type { Abilities, Listing } from "../sources/source";
import css from "./box-settings.module.css";
import { Button } from "./button";
import { Panel } from "./panel";
import { FileRow, LinkRow, Rows } from "./row";

/** The box as files: out, and back in. */
export const Backup = ({
  listing: { links, readOnly },
  restore,
  onBack,
}: {
  listing: Listing;
  restore: Abilities["restore"];
  onBack: () => void;
}) => {
  const { busy, error, run } = useTask();
  const [said, setSaid] = useState<string | null>(null);
  return (
    <Panel
      label="Backup, JSON"
      onClose={onBack}
      foot={
        <Button wide onClick={onBack}>
          Back
        </Button>
      }
    >
      <p class={css.about}>Items that are deleted when opened are left out of a backup.</p>
      <Rows>
        <LinkRow icon="down" note="zip" href={links.backup}>
          Save a backup
        </LinkRow>
        {restore && !readOnly && (
          <FileRow
            icon="refresh"
            note={busy ? "Restoring" : "zip or tar"}
            accept=".zip,.tar"
            disabled={busy}
            onFiles={([file]) => {
              if (file) run(async () => setSaid(await restore(file)));
            }}
          >
            Restore a backup
          </FileRow>
        )}
        <LinkRow icon="out" href={links.json}>
          Items as JSON
        </LinkRow>
      </Rows>
      {(error ?? said) && <p role={error ? "alert" : "status"}>{error ?? said}</p>}
    </Panel>
  );
};
