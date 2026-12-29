// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What a person does that Playwright has no word for, in every browser.
import type { Page } from "@playwright/test";

/** As pasting does, without a clipboard. Firefox leaves out the data given to a new event. */
export const paste = (page: Page, text: string) =>
  page.evaluate((contents) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", contents);
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: clipboardData });
    (document.activeElement ?? document.body).dispatchEvent(event);
  }, text);

/** A touch screen, for a page that asks; Firefox has no other way to be one here. */
export const asTouch = (page: Page) =>
  page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => real(query === "(pointer: coarse)" ? "all" : query);
  });

type Point = { x: number; y: number };
/** A finger from one point to another. Only Chrome can be sent real touches: Firefox gets their events. */
export const swipe = async (page: Page, from: Point, to: Point) => {
  const steps = Array.from({ length: 5 }, (_, at) => ({
    x: from.x + ((to.x - from.x) * (at + 1)) / 5,
    y: from.y + ((to.y - from.y) * (at + 1)) / 5,
  }));
  if (page.context().browser()?.browserType().name() !== "chromium") {
    return page.evaluate(
      ([from, steps]) => {
        const target = document.elementFromPoint(from.x, from.y);
        const last = steps.at(-1) ?? from;
        for (const [type, { x, y }] of [
          ["pointerdown", from] as const,
          ...steps.map((point) => ["pointermove", point] as const),
          ["pointerup", last] as const,
        ]) {
          target?.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              isPrimary: true,
              pointerId: 9,
              pointerType: "touch",
              clientX: x,
              clientY: y,
            }),
          );
        }
      },
      [from, steps] as const,
    );
  }
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: Point[]) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [from]);
  for (const point of steps) await send("touchMove", [point]);
  await send("touchEnd", []);
  await touch.detach();
};
