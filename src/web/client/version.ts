// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { execFileSync } from "node:child_process";
import packageJson from "../../../package.json";
import type { AppVersion } from "../../assets";

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();

/**
 * Which version a build is, said as mado and yami do: the last git tag ("v1.2.0"), with a "+" when
 * commits came after it or files had changed since. `title` says it in full, with the date:
 * "v1.2.0-3-g0288bcb, 2026-12-29". The container and the Nix package are built without git: there
 * it is package.json's, and `build` tells two of the same version apart.
 */
export const versionOf = (cwd: string, build: string): AppVersion => {
  try {
    const mark = git(cwd, "status", "--porcelain") ? "+" : "";
    const full = git(cwd, "describe", "--tags");
    const id = full.replace(/-\d+-g[0-9a-f]+$/, "");
    const date = git(cwd, "log", "-1", "--format=%cs");
    return { id: id === full ? id + mark : `${id}+`, title: `${full}${mark}, ${date}` };
  } catch {
    const id = `v${packageJson.version}`;
    return { id, title: `${id}, build ${build}` };
  }
};
