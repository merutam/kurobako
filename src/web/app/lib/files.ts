// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { formatBytes } from "../../client/shared/format.js";
import { Problem } from "../sources/source";

/** The file as it is, when it fits. Throws a Problem. */
export const fitting = (file: File, limit: number) => {
  if (file.size <= limit) return file;
  throw new Problem(
    `${file.name} is larger than ${formatBytes(limit)}, the most this box takes.`,
    true,
  );
};
