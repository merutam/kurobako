// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { downloadBlob } from "../../client/lib/items.js";
import type { Contents } from "../sources/source";
import { Button } from "./button";
import css from "./once-file.module.css";

/** A file that opened once and is gone from the server: only from here can it still be saved. */
export const OnceFile = ({ name, blob }: NonNullable<Contents["file"]>) => (
  <div class={css.file}>
    <span>{name}</span>
    <Button onClick={() => downloadBlob(blob, name)}>Save</Button>
  </div>
);
