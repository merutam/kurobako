import { expect, test } from "@playwright/test";

const production = "http://127.0.0.1:33110";

test("production SSR respects CSP and live updates do not consume limited reads", async ({
  page,
  request,
}) => {
  const ns = `live${Date.now()}`;
  await request.post(`${production}/${ns}/new`, {
    headers: { "Content-Type": "text/plain", Reads: "2" },
    data: "hidden payload",
  });
  const violations: string[] = [];
  await page.addInitScript(() => {
    (window as unknown as { violations: string[] }).violations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { violations: string[] }).violations.push(event.violatedDirective);
    });
  });
  await page.goto(`${production}/${ns}`);
  await expect(page.locator("#items > li")).toHaveCount(1);
  await expect(page.locator("#items")).not.toContainText("hidden payload");
  await expect(page.locator("#live-status")).toContainText("live");
  await request.post(`${production}/${ns}/new`, {
    headers: { "Content-Type": "text/plain" },
    data: "live arrival",
  });
  await expect(page.locator("#items > li")).toHaveCount(2);
  const listing = await (await request.get(`${production}/${ns}/ls`)).json();
  expect(
    listing.find((item: { readsLeft?: number }) => item.readsLeft !== undefined).readsLeft,
  ).toBe(2);
  violations.push(
    ...(await page.evaluate(() => (window as unknown as { violations: string[] }).violations)),
  );
  expect(violations).toEqual([]);
  // The home page's mark takes its faces from the stylesheet, under the CSP:
  // the plate's own color, not the black of an unstyled SVG.
  await page.goto(`${production}/`);
  const [fill, plate] = await page.evaluate(() => [
    getComputedStyle(document.querySelector(".logo-front") as Element).fill,
    getComputedStyle(document.querySelector(".plate") as Element).backgroundColor,
  ]);
  expect(fill).not.toBe("rgb(0, 0, 0)");
  expect(fill).toBe(plate);
});

test("confirming a dialog with the keyboard confirms", async ({ page, request }) => {
  const ns = `dialog${Date.now()}`;
  await request.post(`${production}/${ns}/new`, {
    headers: { "Content-Type": "text/plain" },
    data: "to delete",
  });
  await page.goto(`${production}/${ns}`);
  await expect(page.locator("#items > li")).toHaveCount(1);
  await page.locator('[data-action="delete"]').click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  // Destructive: Cancel has the focus, so move to the delete button and press Enter.
  await dialog.getByRole("button").last().focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.locator("#items > li")).toHaveCount(0);
});

test("a double click on open once spends one read", async ({ page, request }) => {
  const ns = `once${Date.now()}`;
  await request.post(`${production}/${ns}/new`, {
    headers: { "Content-Type": "text/plain", Reads: "3" },
    data: "read me",
  });
  await page.goto(`${production}/${ns}`);
  await page.locator('[data-action="open-once"]').dblclick();
  await expect(page.locator("#items")).toContainText("read me");
  const listing = await (await request.get(`${production}/${ns}/ls`)).json();
  expect(listing[0].readsLeft).toBe(2);
});

test("leaving the media feed goes back instead of adding history", async ({ page, request }) => {
  const ns = `media${Date.now()}`;
  // A 1×1 PNG.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await request.put(`${production}/${ns}/dot.png`, {
    headers: { "Content-Type": "image/png" },
    data: png,
  });
  await page.goto(`${production}/${ns}`);
  const before = await page.evaluate(() => history.length);
  await page.locator('[data-action="media"]').click();
  await expect(page).toHaveURL(/media=/);
  await page.locator("#media-feed-back").click();
  await expect(page).not.toHaveURL(/media=/);
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
});

test("highlight.js loads only once there is code to color", async ({ page }) => {
  const highlighters: string[] = [];
  page.on("response", async (response) => {
    if (!/\/k\/assets\/chunk-[a-z0-9]+\.js$/.test(response.url())) return;
    if ((await response.text()).includes("registerLanguage")) highlighters.push(response.url());
  });
  await page.goto(`${production}/hl${Date.now()}`);
  await expect(page.locator("#qr")).toHaveAttribute("src", /^data:/);
  await page.waitForTimeout(1500);
  expect(highlighters).toEqual([]);
  await page.locator("#text").fill("# A heading");
  await expect.poll(() => highlighters.length).toBe(1);
});
