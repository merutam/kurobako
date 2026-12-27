// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Everything there is to check, in one go: `bun run check`. What does not get in each other's way
// runs side by side; what is timed runs alone, at the end. Only what failed is shown whole.
//
//   bun run check             everything
//   bun run check --quick     without the browsers
import { existsSync } from "node:fs";
import { join } from "node:path";

type Step = { name: string; command: string[] };
const run = (name: string, ...command: string[]): Step => ({ name, command });
const script = (name: string) => run(name, "bun", "run", name);
const browsers = (name: string, ...projects: string[]) =>
  run(
    name,
    "node_modules/.bin/playwright",
    "test",
    "--reporter=line",
    ...projects.map((project) => `--project=${project}`),
  );

const quick = process.argv.includes("--quick");
/** NixOS cannot run the one Playwright downloads: ops/webkit.sh brings another, once. */
const needsWebkit =
  existsSync("/etc/NIXOS") &&
  !process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE &&
  !existsSync(join(import.meta.dir, "../.checks/webkit"));
const STAGES: Step[][] = [
  // The other checks read what these write.
  [
    script("build"),
    script("build:mcp"),
    ...(needsWebkit && !quick ? [run("get WebKit", "ops/webkit.sh")] : []),
  ],
  [
    script("typecheck"),
    script("lint"),
    run("test on Workers", "node_modules/.bin/vitest", "run"),
    run("test on Bun", "bun", "test", "test/bun", "test/regressions.test.ts"),
  ],
  ...(quick
    ? []
    : [
        [browsers("browsers and screens", "chrome", "firefox", "webkit", "screens")],
        [browsers("speed", "speed")],
      ]),
];

const began = performance.now();
const seconds = (since: number) => `${((performance.now() - since) / 1000).toFixed(0)}s`;
const failed: string[] = [];
for (const stage of STAGES) {
  await Promise.all(
    stage.map(async ({ name, command }) => {
      const start = performance.now();
      const { exitCode, stdout, stderr } = await Bun.$`${command}`
        .cwd(join(import.meta.dir, ".."))
        .quiet()
        .nothrow();
      console.log(`${exitCode ? "✗" : "✓"} ${name.padEnd(22)}${seconds(start).padStart(5)}`);
      if (!exitCode) return;
      failed.push(name);
      console.log(`\n${stdout}${stderr}\n`);
    }),
  );
  // Without a build, the rest would only say so again.
  if (failed.length && stage === STAGES[0]) break;
}
console.log(
  failed.length ? `\nFailed: ${failed.join(", ")}.` : `\nAll is well, in ${seconds(began)}.`,
);
process.exit(failed.length ? 1 : 0);
