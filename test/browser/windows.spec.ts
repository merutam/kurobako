// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// How what opens over a box comes and goes: smoothly, by Back too, and a picture under two fingers.
import { deflateSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import { SITE } from "./shared";

const PHONE = { width: 390, height: 780 };
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const fresh = () => `w${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
const put = (box: string, body: BodyInit, headers: Record<string, string> = {}) =>
  fetch(`${SITE}/${box}/new`, {
    method: "POST",
    headers: { "Content-Type": "text/plain", ...headers },
    body,
  });

/** A plain picture. */
const photo = (width: number, height: number, shade: number) => {
  const crcOf = (bytes: Uint8Array) => {
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ -1) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crcOf(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 0, 0, 0, 0], 8);
  const rows = Buffer.alloc((width + 1) * height, shade);
  for (let y = 0; y < height; y += 1) rows[y * (width + 1)] = 0;
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

/** A touch screen, for a page that asks; Firefox has no other way to be one here. */
const asTouch = (page: Page) =>
  page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => real(query === "(pointer: coarse)" ? "all" : query);
  });

/** Every frame of the next moment: how many windows are drawn, and how dark what is behind is. */
const frames = (page: Page) =>
  page.evaluate(() => {
    const seen: { windows: number; leaving: number; dark: number; height: number }[] = [];
    const until = performance.now() + 450;
    const look = () => {
      const veil = document.querySelector(".veil");
      const modal = document.querySelector("dialog:modal");
      const dark = modal
        ? Number(getComputedStyle(modal, "::backdrop").opacity)
        : veil
          ? Number(getComputedStyle(veil).opacity)
          : 0;
      const windows = document.querySelectorAll("dialog[open]");
      seen.push({
        windows: windows.length,
        leaving: document.querySelectorAll(".leaving").length,
        dark,
        height: Math.round(windows[0]?.getBoundingClientRect().height ?? 0),
      });
      if (performance.now() < until) requestAnimationFrame(look);
    };
    look();
    Object.assign(window, { seen });
  });
const seen = async (page: Page) => {
  await page.waitForTimeout(600);
  return page.evaluate(
    () =>
      (
        window as unknown as {
          seen: { windows: number; leaving: number; dark: number; height: number }[];
        }
      ).seen,
  );
};

test("a window leaves as it came, and one in another's place does not flash", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  await put(box, "um");
  await page.goto(`${SITE}/${box}`);
  await button(page, "Box").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(300);

  await frames(page);
  await button(page, "Theme").click();
  const swap = await seen(page);
  // Always one, always as dark, growing or shrinking into the other.
  expect(new Set(swap.map(({ windows }) => windows))).toEqual(new Set([1]));
  expect(Math.min(...swap.map(({ dark }) => dark))).toBe(1);
  expect(new Set(swap.map(({ height }) => height)).size).toBeGreaterThan(3);

  // Out of it to the menu it came from, and out of that one.
  await page.mouse.click(195, 20);
  await expect(button(page, "Theme")).toBeVisible();
  await page.waitForTimeout(300);
  await frames(page);
  await page.mouse.click(195, 20);
  const out = await seen(page);
  const fading = out.filter(({ leaving }) => leaving);
  expect(fading.length).toBeGreaterThan(3);
  expect(fading.some(({ dark }) => dark > 0 && dark < 1)).toBe(true);
  expect(out.at(-1)).toMatchObject({ windows: 0, leaving: 0, dark: 0 });
});

test("who asked for less motion gets none", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const asked = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  test.skip(!asked, "This browser cannot be told so here.");
  await page.setViewportSize(PHONE);
  const box = fresh();
  await put(box, "um");
  await page.goto(`${SITE}/${box}`);
  await button(page, "Box").click();
  await frames(page);
  await page.keyboard.press("Escape");
  expect((await seen(page)).some(({ leaving }) => leaving)).toBe(false);
  await expect(page.locator("dialog")).toHaveCount(0);
});

test("on a touch screen, Back closes what is open and stays in the box", async ({ page }) => {
  await asTouch(page);
  await page.setViewportSize(PHONE);
  const [first, box] = [fresh(), fresh()];
  await put(first, "antes");
  await put(box, "um");
  await page.goto(`${SITE}/${first}`);
  await page.goto(`${SITE}/${box}`);
  const over = () => page.evaluate(() => history.state?.over ?? 0);
  const dialog = page.getByRole("dialog");

  await button(page, "Box").click();
  await expect.poll(over).toBe(1);
  // From one to another, still one thing open.
  await button(page, "Theme").click();
  await expect(button(page, "Dark")).toBeVisible();
  await page.goBack();
  // It came from the menu, so it goes back to it.
  await expect(button(page, "Theme")).toBeVisible();
  await expect.poll(over).toBe(1);
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(button(page, "Copy um")).toBeVisible();

  // Closed by itself, its entry goes too: the next Back is about pages.
  await button(page, "More about um").click();
  await expect.poll(over).toBe(1);
  await button(page, "Close").click();
  await expect.poll(over).toBe(0);

  // What was changed asks first, and Back asks again.
  await button(page, "More about um").click();
  await button(page, "Edit").click();
  await page.keyboard.type(" mais");
  await expect.poll(over).toBe(1);
  await page.goBack();
  await expect(button(page, "Discard changes")).toBeVisible();
  await expect.poll(over).toBe(1);
  await button(page, "Discard changes").click();
  await expect.poll(over).toBe(0);
  await page.goBack();
  await expect(button(page, "Copy antes")).toBeVisible();
});

test("a picture zooms where it is touched twice, moves, and goes to the next one", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  for (const shade of [80, 160]) {
    await put(box, new Uint8Array(photo(1200, 900, shade)), {
      "Content-Type": "application/octet-stream",
      "X-Filename": `foto${shade}.png`,
    });
  }
  await page.goto(`${SITE}/${box}`);
  await button(page, "Open foto80.png").click();
  const view = page.getByRole("dialog");
  // The one on its way out is there for a moment too.
  const image = view.locator("img:not([aria-hidden])");
  await expect(image).toHaveAttribute("alt", "foto80.png");
  await expect.poll(() => image.evaluate((it: HTMLImageElement) => it.naturalWidth)).toBe(1200);
  // What hears the fingers comes a moment after the first picture.
  await page.waitForLoadState("networkidle");
  const zoom = () =>
    image.evaluate((it) => {
      const { a, e, f } = new DOMMatrix((it as HTMLElement).style.transform);
      return { scale: a, x: Math.round(e), y: Math.round(f) };
    });
  await page.mouse.dblclick(195, 390);
  expect(await zoom()).toEqual({ scale: 2.5, x: 0, y: 0 });
  // Its edge stops at the screen's.
  await page.mouse.move(195, 390);
  await page.mouse.down();
  await page.mouse.move(385, 390, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(10, 390);
  await page.mouse.down();
  await page.mouse.move(385, 390, { steps: 5 });
  await page.mouse.up();
  expect(await zoom()).toEqual({ scale: 2.5, x: Math.round((390 * 2.5 - 390) / 2), y: 0 });
  await page.keyboard.press("-");
  await page.keyboard.press("-");
  await page.keyboard.press("-");
  expect(await zoom()).toEqual({ scale: 1, x: 0, y: 0 });

  /** Fingers, as the browser tells of them. */
  const touch = (type: string, pointerId: number, x: number, y = 390) =>
    view
      .locator("img")
      .first()
      .dispatchEvent(type, {
        pointerId,
        clientX: x,
        clientY: y,
        pointerType: "touch",
        isPrimary: pointerId === 1,
        bubbles: true,
        button: type === "pointermove" ? -1 : 0,
      });
  await touch("pointerdown", 1, 145);
  await touch("pointerdown", 2, 245);
  await touch("pointermove", 1, 95);
  await touch("pointermove", 2, 295);
  await touch("pointerup", 2, 295);
  await touch("pointerup", 1, 95);
  expect(await zoom()).toEqual({ scale: 2, x: 0, y: 0 });
  await page.keyboard.press("-");
  await page.keyboard.press("-");

  // On a phone the newest is last: the next one is to the right.
  await touch("pointerdown", 1, 300);
  await touch("pointermove", 1, 200);
  await touch("pointermove", 1, 150);
  await touch("pointerup", 1, 150);
  await expect(view).toHaveAttribute("aria-label", "foto160.png");
  await expect(image).toHaveCount(1);
  await expect(image).toHaveAttribute("alt", "foto160.png");
  expect(await zoom()).toEqual({ scale: 1, x: 0, y: 0 });
});

test("a tall picture gets smaller in its window, which does not scroll", async ({ page }) => {
  await page.goto(SITE);
  const drawn = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 2400 });
    canvas.getContext("2d")?.fillRect(0, 0, 1080, 2400);
    return canvas.toDataURL().split(",")[1] ?? "";
  });
  const box = `tall-${Date.now().toString(36)}`;
  await fetch(`${SITE}/${box}/tall.png`, { method: "PUT", body: Buffer.from(drawn, "base64") });
  for (const [width, height] of [
    [1280, 962],
    [1280, 700],
    [390, 780],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`${SITE}/${box}`);
    await page.getByRole("button", { name: "More about tall.png" }).click();
    const picture = page.getByRole("dialog").locator("img");
    await expect(picture).toBeVisible();
    const { scrolls, ratio } = await picture.evaluate((img: HTMLImageElement) => {
      const scrolls = [];
      for (let up = img.parentElement; up && up.tagName !== "DIALOG"; up = up.parentElement) {
        scrolls.push(up.scrollHeight - up.clientHeight);
      }
      return { scrolls, ratio: img.clientWidth / img.clientHeight };
    });
    expect(Math.max(...scrolls), `${width} × ${height}`).toBe(0);
    expect(ratio).toBeCloseTo(1080 / 2400, 1);
  }
});

test("a phone on its side still asks for photos; a desktop, for any file", async ({
  page,
  context,
}) => {
  const wide = { width: 780, height: 330 };
  await page.setViewportSize(wide);
  await page.goto(`${SITE}/${fresh()}`);
  await expect(page.getByLabel("Files", { exact: true })).not.toHaveAttribute("accept");
  // Down a desktop's column as from the thumb outwards on a phone.
  const actions = page.getByRole("navigation", { name: "Actions" });
  await expect(actions).toHaveText("PasteWriteFiles");
  const phone = await context.newPage();
  await asTouch(phone);
  await phone.setViewportSize(wide);
  await phone.goto(`${SITE}/${fresh()}`);
  await expect(phone.getByLabel("Photo", { exact: true })).toHaveAttribute("accept", "image/*");
});
