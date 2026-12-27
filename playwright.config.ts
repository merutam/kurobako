import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import { defineConfig } from "@playwright/test";
import { STILL_LINKS } from "./test/browser/shared";

/** The first of these programs that is installed. */
const installed = (...names: string[]) =>
  (process.env.PATH ?? "")
    .split(delimiter)
    .flatMap((folder) => names.map((name) => join(folder, name)))
    .find(existsSync);

/** NixOS does not run the browser that Playwright downloads: there, the system's. */
const chrome =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
  (existsSync("/etc/NIXOS")
    ? installed("google-chrome-stable", "google-chrome", "chromium")
    : undefined);
/** Playwright's own build, the only one it drives: ops/webkit.sh brings it to NixOS. */
const nixWebkit = join(import.meta.dirname, ".checks/webkit/pw_run.sh");
const webkit =
  process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE || (existsSync(nixWebkit) ? nixWebkit : undefined);
const use = { headless: true, launchOptions: { executablePath: chrome } };
/** Not what the pages do: how they look, and how fast (their own commands in package.json). */
const APART = /(screens|speed)\.spec\.ts/;

export default defineConfig({
  testDir: "test/browser",
  // Each test has boxes of its own on the one server.
  fullyParallel: true,
  workers: 8,
  // Pictures are of this machine's fonts and browser: each keeps its own, out of git.
  snapshotPathTemplate: ".checks/screens/{arg}{ext}",
  expect: {
    // A curve's edge may come out a shade off, here and there; the thinnest line is more than this.
    // The threshold tells apart two colors 3 steps of 255 away.
    toHaveScreenshot: { threshold: 0.01, maxDiffPixels: 20 },
  },
  projects: [
    { name: "chrome", testIgnore: APART, use },
    {
      name: "firefox",
      // Heavier: each worker is a whole browser.
      workers: 4,
      testIgnore: APART,
      use: {
        ...use,
        browserName: "firefox",
        // The installed one, as people have it, and not Playwright's own.
        channel: "moz-firefox",
        launchOptions: {
          executablePath: process.env.PLAYWRIGHT_FIREFOX_EXECUTABLE || installed("firefox"),
          firefoxUserPrefs: { "dom.events.testing.asyncClipboard": true },
        },
      },
    },
    {
      name: "webkit",
      workers: 4,
      testIgnore: APART,
      use: {
        ...use,
        browserName: "webkit",
        launchOptions: { executablePath: webkit },
        // What goes through one is out of the reach of page.route there. A test that needs it asks.
        serviceWorkers: "block",
      },
    },
    {
      name: "screens",
      testMatch: /screens\.spec\.ts/,
      use: {
        ...use,
        launchOptions: {
          ...use.launchOptions,
          // The same page drawn twice comes out the same to the pixel.
          args: ["--font-render-hinting=none", "--disable-lcd-text", "--force-color-profile=srgb"],
        },
      },
    },
    // Alone: what runs beside it would be measured too.
    { name: "speed", testMatch: /speed\.spec\.ts/, workers: 1, use },
  ],
  webServer: [
    {
      command: "bun --no-env-file test/browser/server.ts",
      url: "http://127.0.0.1:33110/.protocol",
      reuseExistingServer: false,
      // Asked to end, each takes its data with it.
      gracefulShutdown: { signal: "SIGTERM", timeout: 2_000 },
    },
    {
      command: "bun --no-env-file test/browser/still-server.ts",
      url: STILL_LINKS,
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGTERM", timeout: 2_000 },
    },
  ],
});
