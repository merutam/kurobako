import { expect, test } from "@playwright/test";

const production = "http://127.0.0.1:33110";

for (const width of [320, 360, 412]) {
  test(`nothing scrolls sideways at ${width}px, and a row takes two lines`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width, height: 740 });
    const ns = `narrow${width}${Date.now()}`;
    await request.put(`${production}/${ns}/a-rather-long-file-name-for-a-phone.txt`, { data: "x" });
    await request.post(`${production}/${ns}/new`, { data: "a text" });
    const paths = [
      "/",
      `/${ns}`,
      `/${ns}/log`,
      "/k/clients",
      "/k/protocol",
      "/k/theme",
      "/a/b/c/d",
    ];
    for (const path of paths) {
      await page.goto(`${production}${path}`);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, path).toBe(0);
    }
    if (width < 360) return;
    await page.goto(`${production}/${ns}`);
    for (const row of await page.locator(".item-row").all()) {
      expect((await row.boundingBox())?.height).toBeLessThan(96);
    }
  });
}

test("the syntax list is the site's own: by keyboard, whole, and remembered", async ({ page }) => {
  // Whole at the first click, without waiting for highlight.js.
  await page.route(/\/assets\/lazy-/, (route) => route.abort());
  await page.goto(`${production}/pick${Date.now()}`);
  const picker = page.getByRole("button", { name: "Syntax highlighting" });
  await expect(picker).toHaveText("Markdown");
  await picker.press("ArrowDown");
  expect(await page.getByRole("option").count()).toBeGreaterThan(30);
  await page.keyboard.type("pyt");
  await expect(page.getByRole("option", { name: "Python", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(picker).toHaveText("Python");
  await expect(picker).toBeFocused();
  await expect(page.locator("#text-tabs [role=tab]")).toHaveText("text.py");
  await expect(page.locator("#preview-toggle")).toBeHidden();
  await page.reload();
  await expect(picker).toHaveText(/python|\.py/i);
});

test("the expiry list opens over the settings and says what was picked", async ({ page }) => {
  await page.goto(`${production}/expiry${Date.now()}`);
  await expect(page.locator("#send-button")).toBeEnabled();
  await page.locator("#send-settings").click();
  await page.getByRole("button", { name: "Expires after" }).click();
  await page.getByRole("option", { name: "5 minutes", exact: true }).click();
  await expect(page.locator("#settings-popup")).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator("#send-settings")).toContainText("5 minutes");
  await page.locator("#text").fill("soon gone");
  await page.locator("#send-button").click();
  await page.locator("#items > li .item-toggle").first().click();
  await expect(page.locator("#items .item-meta")).toContainText(/expires in [45] minutes/);
});

test("the media view opens from its address, by its link, and closes with Back", async ({
  page,
  request,
}) => {
  const ns = `feed${Date.now()}`;
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await request.put(`${production}/${ns}/dot.png`, {
    headers: { "Content-Type": "image/png" },
    data: png,
  });
  await page.goto(`${production}/${ns}?media`);
  await expect(page.locator(".media-feed-item img")).toBeVisible();
  await page.goto(`${production}/${ns}`);
  await page.locator("#open-media").click();
  await expect(page.locator(".media-feed-item img")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#media-feed")).toBeHidden();
  await page.goForward();
  await expect(page.locator(".media-feed-item img")).toBeVisible();
});

test("the media view opens in a page left open through a deployment", async ({ page, request }) => {
  const ns = `deployed${Date.now()}`;
  await request.put(`${production}/${ns}/tone.mp3`, { data: Buffer.from("ID3\u0004\0\0\0\0\0\0") });
  await page.goto(`${production}/${ns}`);
  await expect(page.locator("#open-media")).toBeVisible();
  await page.waitForLoadState("networkidle");
  // The deployment took this version's files away.
  await page.route(/\.js$/, (route) => route.fulfill({ status: 404 }));
  await page.locator("#open-media").click();
  await expect(page.locator(".media-feed-item")).toBeVisible();
  await expect(page.locator("#status")).not.toHaveClass(/error/);
});

test("on a phone, a song's name keeps its line in the details view", async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const ns = `song${Date.now()}`;
  await request.put(`${production}/${ns}/a-song-with-a-name.mp3`, {
    data: Buffer.from("ID3\u0004\0\0\0\0\0\0"),
  });
  await page.goto(`${production}/${ns}?media`);
  await page.locator('#media-view [data-choice="details"]').click();
  await expect(page.locator(".media-feed-item audio")).toBeVisible();
  expect((await page.locator(".media-feed-title").boundingBox())?.height).toBeLessThan(30);
});

test("the footer's pages lead back to the page before them, past their own sections", async ({
  page,
}) => {
  const namespace = `${production}/back${Date.now()}`;
  await page.goto(namespace);
  await page.locator(".footer-links").getByRole("link", { name: "protocol" }).click();
  await page.locator(".page-parts a").first().click();
  await expect(page).toHaveURL(/protocol#/);
  await page.locator(".back-link a").click();
  await expect(page).toHaveURL(namespace);
  await page.locator(".back-link a").first().click();
  await expect(page).toHaveURL(`${production}/`);
});

test("opened from outside, a footer's page leads home", async ({ page }) => {
  await page.goto(`${production}/k/licenses`);
  await page.locator(".back-link a").click();
  await expect(page).toHaveURL(`${production}/`);
});
