import { expect, type Page, test } from "@playwright/test";
import { allowClipboard, encryptedLinks, SITE, shot } from "./shared";

const shared = async (page: Page, text: string, headers: Record<string, string> = {}) => {
  const ns = `sitem${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const sent = (await (
    await page.request.post(`${SITE}/${ns}/new`, {
      headers: { "Content-Type": "text/plain", ...headers },
      data: text,
    })
  ).json()) as { id: string };
  const link = (await (await page.request.post(`${SITE}/${ns}/${sent.id}/s`)).text()).trim();
  return { ns, path: new URL(link).pathname };
};
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
};

test("a shared text is copied from its page", async ({ page, context }) => {
  await allowClipboard(context);
  const { path } = await shared(page, "line one\r\nline two");
  const errors = errorsOf(page);
  await page.goto(`${SITE}${path}`);
  await page.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  // The original bytes, not the HTML's normalized line endings.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("line one\r\nline two");
  await shot(page, "item-desktop");
  await page.setViewportSize({ width: 390, height: 780 });
  await shot(page, "item-phone");
  // It is not the box: nothing here changes it.
  await expect(page.getByRole("button", { name: /Delete|Rename|Edit|Share/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a shared item read once opens on its button, once", async ({ page }) => {
  const { ns, path } = await shared(page, "burnt", { Burn: "1" });
  const errors = errorsOf(page);
  await page.goto(`${SITE}${path}`);
  const main = page.locator("main");
  await expect(main).not.toContainText("burnt");
  await page.getByRole("button", { name: "Open it" }).dblclick();
  await expect(main).toContainText("burnt");
  await expect(main).toContainText("only here until you close");
  expect(await (await page.request.get(`${SITE}/${ns}/ls`)).json()).toEqual([]);
  expect(errors).toEqual([]);
});

test("a shared image shows on its page, and saves", async ({ page }) => {
  const ns = `simg${Date.now()}`;
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const sent = (await (
    await page.request.put(`${SITE}/${ns}/dot.png`, {
      headers: { "Content-Type": "image/png" },
      data: png,
    })
  ).json()) as { id: string };
  const link = (await (await page.request.post(`${SITE}/${ns}/${sent.id}/s`)).text()).trim();
  const errors = errorsOf(page);
  await page.goto(`${SITE}${new URL(link).pathname}`);
  const image = page.getByRole("img", { name: "dot.png" });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(1);
  const save = await page.getByRole("link", { name: "Download" }).getAttribute("href");
  const saved = await page.request.get(save ?? "");
  expect(saved.headers()["content-disposition"]).toContain("attachment");
  expect(await saved.body()).toEqual(png);
  expect(errors).toEqual([]);
});

test("a shared item reads without JavaScript", async ({ browser, browserName }) => {
  test.skip(browserName === "firefox", "Playwright cannot turn it off there.");
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const { path } = await shared(page, "plain words");
  await page.goto(`${SITE}${path}`);
  await expect(page.locator("main pre")).toHaveText("plain words");
  await context.close();
});

test("an encrypted item opens by its whole link, and says so without its key", async ({ page }) => {
  const { item } = await encryptedLinks(page, "sealed words");
  await page.goto(item);
  await expect(page.locator("main")).toContainText("sealed words");
  await page.goto("about:blank");
  await page.goto(item.replace(/#.*/, ""));
  await expect(page.getByRole("alert")).toContainText("the part after # is missing");
});
