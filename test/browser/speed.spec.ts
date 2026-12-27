// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// How long what a person does takes to show, with the processor made four times slower, as on a
// modest phone. Compared with what this machine kept (.checks/speed.json), so only against itself:
//
//   bun run test:speed                      fails when something got clearly slower
//   bun run test:speed --update-snapshots   keeps the times of now
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { swipe } from "./hands";
import { STILL } from "./shared";

const KEPT = join(process.cwd(), ".checks/speed.json");
const TIMES = 9;
/** One frame more is not slower, nor is what varies from run to run. */
const slowest = (kept: number) => kept * 1.35 + 17;
const median = (all: number[]) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;

test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

type Watched = { took: number[]; shown: number; gap: number };
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).last();
/** From the press or the key to the frame that shows what it did; the slowest since the last time. */
const took = async (page: Page) => {
  await page.waitForTimeout(150);
  return page.evaluate(() => {
    const { watched } = window as unknown as { watched: Watched };
    return Math.max(0, ...watched.took.splice(0));
  });
};

const WAYS: Record<string, (page: Page) => Promise<number>> = {
  "a box opens": async (page) => {
    await page.goto(`${STILL}/casa`);
    await expect(button(page, "Copy wifi")).toBeVisible();
    return page.evaluate(() => (window as unknown as { watched: Watched }).watched.shown);
  },
  "an item opens": async (page) => {
    await took(page);
    await button(page, "More about wifi").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    return took(page);
  },
  "and closes": async (page) => {
    await button(page, "Close").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    return took(page);
  },
  "the menu opens": async (page) => {
    await button(page, /^Box$/).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    const time = await took(page);
    await button(page, "Close").click();
    return time;
  },
  "a letter in a long code": async (page) => {
    await button(page, "Write").click();
    const field = page.getByLabel("Text to send");
    await field.fill("select nome, idade from pessoas where idade > 30 -- nota\n".repeat(60));
    await page.getByLabel("Format").selectOption("sql");
    await expect(page.locator("dialog [class*=hljs]").first()).toBeAttached();
    await field.focus();
    await took(page);
    await page.keyboard.type("select", { delay: 60 });
    const time = await took(page);
    await button(page, "Discard").click();
    return time;
  },
  "a photo under the finger": async (page) => {
    await button(page, "Open praia").click();
    await expect(page.getByRole("img", { name: "praia.png" })).toBeVisible();
    await page.waitForTimeout(150);
    await page.evaluate(() => {
      (window as unknown as { watched: Watched }).watched.gap = 0;
    });
    await swipe(page, { x: 320, y: 300 }, { x: 90, y: 300 });
    await page.waitForTimeout(150);
    const gap = await page.evaluate(() => (window as unknown as { watched: Watched }).watched.gap);
    await button(page, "Close").click();
    return gap;
  },
};

test("nothing got slower", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    const watched: Watched = { took: [], shown: 0, gap: 0 };
    Object.assign(window, { watched });
    new PerformanceObserver((list) => {
      for (const { duration } of list.getEntries()) watched.took.push(duration);
    }).observe({ type: "event", durationThreshold: 16 } as PerformanceObserverInit);
    let last = performance.now();
    const frame = (now: number) => {
      watched.gap = Math.max(watched.gap, now - last);
      last = now;
      if (!watched.shown && document.querySelector(".wall li")) watched.shown = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  const chrome = await page.context().newCDPSession(page);
  await chrome.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const all: Record<string, number[]> = {};
  // The first round only warms up.
  for (let round = 0; round <= TIMES; round += 1) {
    for (const [name, way] of Object.entries(WAYS)) {
      const time = await way(page);
      if (round) {
        all[name] ??= [];
        all[name].push(time);
      }
    }
  }
  const now = Object.fromEntries(
    Object.entries(all).map(([name, times]) => [name, Math.round(median(times))]),
  );
  let kept: Record<string, number> = {};
  try {
    kept = JSON.parse(readFileSync(KEPT, "utf8"));
  } catch {}
  const lines = Object.entries(now).map(
    ([name, time]) =>
      `  ${name.padEnd(28)}${`${time} ms`.padStart(8)}${kept[name] === undefined ? "" : `   kept ${kept[name]} ms`}`,
  );
  console.log(`\nIn the middle of ${TIMES} times:\n${lines.join("\n")}`);
  if (info.config.updateSnapshots === "all" || info.config.updateSnapshots === "changed") {
    mkdirSync(dirname(KEPT), { recursive: true });
    writeFileSync(KEPT, `${JSON.stringify(now, null, 2)}\n`);
    return;
  }
  expect(Object.keys(kept), "No times were kept: run it once with --update-snapshots").toEqual(
    Object.keys(now),
  );
  for (const [name, time] of Object.entries(now)) {
    expect.soft(time, name).toBeLessThanOrEqual(slowest(kept[name] ?? 0));
  }
});
