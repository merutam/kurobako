// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import packageJson from "../../package.json";
import { versionOf } from "../../src/web/client/version";

test("a build is its git tag, with a + for what came after it", () => {
  const cwd = mkdtempSync(join(tmpdir(), "kurobako-version-"));
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      ["-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "commit.gpgsign=false", ...args],
      { cwd, stdio: "ignore" },
    );
  const commit = () => git("commit", "--allow-empty", "--no-verify", "-m", "x");
  const id = () => versionOf(cwd, "abc").id;
  try {
    const packaged = { id: `v${packageJson.version}`, title: `v${packageJson.version}, build abc` };
    expect(versionOf(cwd, "abc")).toEqual(packaged);
    git("init");
    commit();
    expect(versionOf(cwd, "abc")).toEqual(packaged);
    git("-c", "tag.gpgsign=false", "tag", "v1.2.0");
    expect(versionOf(cwd, "abc")).toEqual({
      id: "v1.2.0",
      title: expect.stringMatching(/^v1\.2\.0, \d{4}-\d\d-\d\d$/),
    });
    writeFileSync(join(cwd, "new"), "");
    expect(id()).toBe("v1.2.0+");
    rmSync(join(cwd, "new"));
    commit();
    expect(versionOf(cwd, "abc")).toEqual({
      id: "v1.2.0+",
      title: expect.stringMatching(/^v1\.2\.0-1-g[0-9a-f]+, \d{4}-\d\d-\d\d$/),
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
