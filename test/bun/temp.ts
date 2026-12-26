// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Before any of Bun's tests (bunfig.toml): what they keep for a moment is all in one folder, which
// goes with them.
import { afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const all = mkdtempSync(join(tmpdir(), "kurobako-all-tests-"));
process.env.TMPDIR = all;
afterAll(() => rmSync(all, { recursive: true, force: true }));
