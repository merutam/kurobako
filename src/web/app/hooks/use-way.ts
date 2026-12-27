// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useState } from "preact/hooks";
import { onTheWay } from "../lib/leaving";

/** The box this page is leaving for, once that takes a while; null while it is not. */
export const useWay = () => {
  const [box, setBox] = useState<string | null>(null);
  useEffect(() => onTheWay((way) => setBox(way?.box ?? null)), []);
  return box;
};
