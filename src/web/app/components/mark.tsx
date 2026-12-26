// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { mark } from "../../client/shared/mark.js";

export const Mark = ({ size }: { size: number }) => (
  <span style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: mark(size) }} />
);
