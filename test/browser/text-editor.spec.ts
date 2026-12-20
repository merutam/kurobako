import { expect, test } from "@playwright/test";

const production = "http://127.0.0.1:33110";

for (const language of ["md", ""]) {
  test(`large ${language || "plain"} texts keep only visible line numbers`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${production}/editor${Date.now()}`);
    await expect(page.locator("#send-button")).toBeEnabled();
    await page.locator("#text-language").selectOption(language);
    const text = `${"a long wrapped line ".repeat(12)}\n\n`.repeat(1000);
    const input = page.locator("#text");
    await input.fill(text);
    const rows = page.locator(".text-editor-line");
    await input.evaluate((textarea: HTMLTextAreaElement) => {
      textarea.scrollTop = 0;
    });
    await expect(rows.first()).toHaveText("1");
    expect(await rows.count()).toBeLessThan(100);
    const color = await input.evaluate((textarea) => getComputedStyle(textarea).color);
    expect(color).not.toBe("rgba(0, 0, 0, 0)");

    // Resizing must remeasure wrapped rows, including blank and trailing lines.
    await page.setViewportSize({ width: 640, height: 720 });
    await input.evaluate((textarea: HTMLTextAreaElement) => {
      textarea.scrollTop = textarea.scrollHeight;
      textarea.setSelectionRange(0, textarea.value.length);
    });
    await expect(rows.last()).toHaveText("2001");
    expect(await rows.count()).toBeLessThan(100);
    await expect(page.locator(".text-editor-position")).toHaveText(`2001:1 (${text.length})`);
    if (language === "md") {
      const heights = await input.evaluate((textarea: HTMLTextAreaElement) => {
        const code = document.querySelector(".text-editor-highlight code") as HTMLElement;
        const style = getComputedStyle(textarea);
        const padding =
          Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom);
        return { textarea: textarea.scrollHeight, mirror: code.offsetHeight + padding };
      });
      expect(Math.abs(heights.textarea - heights.mirror)).toBeLessThan(2);
    }

    // Going back below the limit restores colors and the full small gutter.
    await input.fill("# Small again\n");
    await expect(rows).toHaveCount(2);
    await expect(rows.first().locator("span").first()).toHaveText("1");
    await expect(page.locator(".text-editor-highlight code")).toHaveText("# Small again\n ");
    expect(errors).toEqual([]);
  });
}

test("copying a text starts the clipboard write before its download finishes", async ({
  page,
  request,
}) => {
  const ns = `copyasync${Date.now()}`;
  const text = "a text that needs downloading ".repeat(5000);
  await request.post(`${production}/${ns}/new`, {
    headers: { "Content-Type": "text/plain" },
    data: text,
  });
  const [item] = await (await request.get(`${production}/${ns}/ls`)).json();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${production}/${ns}`);
  await page.evaluate(() => {
    const write = navigator.clipboard.write.bind(navigator.clipboard);
    navigator.clipboard.write = (items) => {
      document.documentElement.dataset.clipboardStarted = "true";
      return write(items);
    };
  });
  await page.route(`${production}/${ns}/${item.id}`, async (route) => {
    await expect(page.locator("html")).toHaveAttribute("data-clipboard-started", "true");
    await route.continue();
  });
  await page.locator('[data-action="copy"]').click();
  await expect(page.locator("#status")).toContainText("Copied.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
});

test("copying falls back when an installed browser rejects clipboard writes", async ({
  page,
  request,
}) => {
  const ns = `copydenied${Date.now()}`;
  const text = "copy even when the async API is denied";
  await request.post(`${production}/${ns}/new`, {
    headers: { "Content-Type": "text/plain" },
    data: text,
  });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${production}/${ns}`);
  await page.evaluate(() => {
    const denied = () => Promise.reject(new DOMException("Write denied", "NotAllowedError"));
    navigator.clipboard.write = denied;
    navigator.clipboard.writeText = denied;
  });
  const copy = page.locator('[data-action="copy"]');
  await copy.click();
  await expect(page.locator("#status")).toContainText("Copied.");
  await expect(copy).toBeFocused();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  await expect(page.locator(".clipboard-fallback")).toHaveCount(0);
});
