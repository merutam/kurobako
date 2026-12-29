// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { dropShare, readShare } from "../../client/lib/shares.js";
import { formatBytes } from "../../client/shared/format.js";
import { useLoaded } from "../hooks/use-loaded";
import { pathOf, sitePlaces } from "../lib/site-places";
import { BoxForm } from "./box-form";
import { Button } from "./button";
import { KnownBoxes } from "./known-boxes";
import { Problem } from "./problem";
import css from "./share.module.css";

type Shared = { title: string; text: string; url: string; files: File[] };

/** What another app shared, waiting on this device for a box: that one opens with it to send. */
export const Share = () => {
  const [params] = useState(() => new URLSearchParams(window.location.search));
  const id = params.get("id");
  const lost = params.has("lost");
  const { value: shared, error } = useLoaded<Shared | null>(async () =>
    lost ? null : readShare(id),
  );
  const [discarded, setDiscarded] = useState(false);
  const open = (box: string) => {
    const address = new URL(pathOf(box), window.location.origin);
    address.search = new URLSearchParams({ share: id ?? "" }).toString();
    window.location.assign(address.href);
  };
  if (discarded) return <p role="status">Discarded.</p>;
  if (error) return <Problem>{error}</Problem>;
  if (shared === undefined) return null;
  if (!shared) {
    return (
      <p role="alert">
        {lost
          ? "Kurobako was not set up in this browser yet, so that was lost: share it again."
          : "Nothing to share here: it was opened already, or is gone. Share it again."}
      </p>
    );
  }
  const { title, text, url, files } = shared;
  const words = [title, text, text.includes(url) ? "" : url].filter(Boolean).join("\n\n");
  return (
    <div class={css.share}>
      {words && <p class={css.words}>{words}</p>}
      {files.length > 0 && (
        <ul aria-label="Shared files">
          {files.map((file) => (
            <li key={file.name}>
              {file.name}, {formatBytes(file.size)}
            </li>
          ))}
        </ul>
      )}
      <KnownBoxes places={sitePlaces} onOpen={open} />
      <BoxForm encrypted onOpen={open} />
      <Button
        wide
        onClick={async () => {
          await dropShare(id);
          setDiscarded(true);
        }}
      >
        Discard
      </Button>
    </div>
  );
};
