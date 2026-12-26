// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { formatAge } from "../../client/shared/format.js";
import type { Actions } from "../hooks/use-box";
import { useLoaded } from "../hooks/use-loaded";
import { Button, LinkButton } from "./button";
import { Panel } from "./panel";
import css from "./visitors.module.css";

/** The access log. */
export const Visitors = ({
  log,
  load,
  onBack,
}: {
  /** The whole of it, as a page. */
  log: string;
  load: Actions["visitors"];
  onBack: () => void;
}) => {
  const { value, error } = useLoaded(load);
  return (
    <Panel
      label="Access log"
      onClose={onBack}
      foot={
        <>
          <Button wide onClick={onBack}>
            Back
          </Button>
          <LinkButton href={log}>Full log</LinkButton>
        </>
      }
    >
      {error && <p role="alert">{error}</p>}
      {!value && !error && <p>Opening the log</p>}
      {value?.length === 0 && <p>Nobody yet.</p>}
      <ul class={css.list}>
        {value?.map((visitor) => (
          <li key={visitor.ip}>
            <span class={css.where}>{visitor.place || "Unknown place"}</span>
            <span class={css.when}>{formatAge(visitor.lastSeenAt)}</span>
            <span class={css.what}>{visitor.device || "Unknown device"}</span>
            <span class={css.when}>
              {visitor.hits} {visitor.hits === 1 ? "request" : "requests"}
            </span>
            <span class={css.ip}>{visitor.ip}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
};
