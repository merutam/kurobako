// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// How long what a person does takes to show, with the processor made four times slower, as on a
// modest phone. Compared with what this machine kept (.checks/speed.json), so only against itself:
//
//   bun run test:speed                      fails when something got clearly slower
//   bun run test:speed --update-snapshots   keeps the times of now
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, type Page, type TestInfo, test } from "@playwright/test";
import { farFrom } from "./far";
import { swipe } from "./hands";
import { allowClipboard, SITE, STILL } from "./shared";

const KEPT = join(process.cwd(), ".checks/speed.json");
const keptFar = (kind: string) => join(process.cwd(), `.checks/speed-far-${kind}.json`);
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

/** The middle of each one's times, against those kept in `file`, or kept there now. */
const compare = (all: Record<string, number[]>, file: string, info: TestInfo) => {
  const now = Object.fromEntries(
    Object.entries(all).map(([name, times]) => [name, Math.round(median(times))]),
  );
  let kept: Record<string, number> = {};
  try {
    kept = JSON.parse(readFileSync(file, "utf8"));
  } catch {}
  const lines = Object.entries(now).map(
    ([name, time]) =>
      `  ${name.padEnd(36)}${`${time} ms`.padStart(8)}${kept[name] === undefined ? "" : `   kept ${kept[name]} ms`}`,
  );
  console.log(`\nIn the middle of ${Object.values(all)[0]?.length} times:\n${lines.join("\n")}`);
  if (info.config.updateSnapshots === "all" || info.config.updateSnapshots === "changed") {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`);
    return now;
  }
  expect(Object.keys(kept), "No times were kept: run it once with --update-snapshots").toEqual(
    Object.keys(now),
  );
  for (const [name, time] of Object.entries(now)) {
    expect.soft(time, name).toBeLessThanOrEqual(slowest(kept[name] ?? 0));
  }
  return now;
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
  compare(all, KEPT, info);
});

/** As far as a server on the internet is from a phone. */
const ROUND_TRIP = 100;
const FAR_TIMES = 5;

for (const kind of ["plain", "encrypted"]) {
  test(`pasting from home to a box, ${kind} and far`, async ({ browser }, info) => {
    test.setTimeout(90_000);
    const { site, stop } = await farFrom(Number(new URL(SITE).port), ROUND_TRIP);
    const all: Record<string, number[]> = {};
    try {
      // The first round only warms up.
      for (let round = 0; round <= FAR_TIMES; round += 1) {
        const context = await browser.newContext(info.project.use);
        await allowClipboard(context, site);
        const page = await context.newPage();
        const chrome = await context.newCDPSession(page);
        await chrome.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        const name = `far-${Date.now().toString(36)}`;
        const title = kind === "plain" ? `/${name}` : `/.e#${name}`;
        const address = `${site}${title}`;
        // Exact: beside a box's button is the one that forgets it.
        const tap = (name: string) => page.getByRole("button", { name, exact: true });
        const copy = (text: string) =>
          page.evaluate((text) => navigator.clipboard.writeText(text), text);
        /** From the tap until each of these is there. */
        const time = async (name: string, until: Record<string, () => Promise<unknown>>) => {
          const began = performance.now();
          await tap(name).click();
          for (const [what, there] of Object.entries(until)) {
            await there();
            if (!round) continue;
            all[what] ??= [];
            all[what].push(performance.now() - began);
          }
        };
        const arrives = () => page.waitForURL(address, { waitUntil: "commit" });
        const shows = (name: string) => () => expect(tap(name)).toBeVisible();

        // Seen before, so that neither way is the one that fetches its scripts.
        await page.goto(address);
        await shows("Paste")();
        await page.goto(`${site}/.licenses`);
        await page.evaluate(
          ([url, title]) =>
            localStorage.setItem("kurobako-recent", JSON.stringify([{ url, title, kept: true }])),
          [address, title],
        );
        await page.goto(`${site}/#about`);
        await shows("Paste")();
        await copy("da home");
        await tap("Paste").click();
        await time(title, {
          "from home, the page changes": arrives,
          "from home, the item is there": shows("Copy da home"),
        });

        await page.goto(`${site}/.licenses`);
        await page.goto(`${site}/#about`);
        await tap("Box").click();
        await time(title, { "the box opens": shows("Copy da home") });
        await copy("da box");
        await time("Paste", { "pasted in it, the item is there": shows("Copy da box") });
        await context.close();
      }
    } finally {
      stop();
    }
    compare(all, keptFar(kind), info);
  });
}
