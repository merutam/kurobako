import { expect, test } from "@playwright/test";

const production = "http://127.0.0.1:33110";

for (const language of ["md", ""]) {
  test(`${language || "plain"} texts wrap, grow with the text and show no line numbers`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${production}/editor${Date.now()}`);
    await expect(page.locator("#send-button")).toBeEnabled();
    await page.getByRole("button", { name: "Syntax highlighting" }).click();
    await page
      .getByRole("option", { name: language ? "Markdown" : "Plain text", exact: true })
      .click();
    const input = page.locator("#text");
    const editor = page.locator(".text-editor");
    const height = () => editor.evaluate((element) => element.getBoundingClientRect().height);

    const empty = await height();
    await input.fill("a line\n".repeat(12));
    await expect.poll(height).toBeGreaterThan(empty);
    await input.fill("a line\n".repeat(400));
    const tallest = await height();
    expect(tallest).toBeLessThanOrEqual((page.viewportSize()?.height ?? 0) * 0.6 + 1);
    await input.fill("short");
    await expect.poll(height).toBe(empty);

    // Every line wraps: nothing scrolls sideways.
    await input.fill("a long wrapped line ".repeat(60));
    expect(await input.evaluate((textarea) => textarea.scrollWidth <= textarea.clientWidth)).toBe(
      true,
    );
    await expect(page.locator(".text-editor-line")).toHaveCount(0);

    // Past the coloring limit the textarea shows its own letters.
    await input.fill(`${"a long wrapped line ".repeat(12)}\n\n`.repeat(1000));
    const color = await input.evaluate((textarea) => getComputedStyle(textarea).color);
    expect(color).not.toBe("rgba(0, 0, 0, 0)");
    await input.evaluate((textarea: HTMLTextAreaElement) => {
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      textarea.focus();
    });
    await expect(page.locator(".text-editor-position")).toHaveText("Ln 2001, Col 1");

    // Below it, colors come back.
    await input.fill("# Small again\n");
    await expect(page.locator(".text-editor-highlight code")).toHaveText("# Small again\n ");
    expect(errors).toEqual([]);
  });
}

test("a selected empty line is marked where it is", async ({ page }) => {
  await page.goto(`${production}/emptyline${Date.now()}`);
  await expect(page.locator("#send-button")).toBeEnabled();
  const input = page.locator("#text");
  await input.fill("first\n\nthird");
  await input.evaluate((textarea: HTMLTextAreaElement) => {
    textarea.focus();
    textarea.setSelectionRange(0, textarea.value.length);
  });
  const marker = page.locator(".text-editor-selected-empty-line");
  await expect(marker).toHaveCount(1);
  const [line, top] = await marker.evaluate((element) => {
    const style = getComputedStyle(document.querySelector("#text") as HTMLElement);
    return [
      Number.parseFloat(style.lineHeight),
      Number.parseFloat((element as HTMLElement).style.top),
    ];
  });
  const padding = await input.evaluate((textarea) =>
    Number.parseFloat(getComputedStyle(textarea).paddingTop),
  );
  // The second line: one line below the first.
  expect(Math.abs(top - (padding + line))).toBeLessThan(2);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("touching the text opens it over the screen, and Back closes it", async ({ page }) => {
    await page.goto(`${production}/writing${Date.now()}`);
    await expect(page.locator("#send-button")).toBeEnabled();
    const form = page.locator("#send-form");
    const top = await page.evaluate(() => window.scrollY);
    await expect(page.locator("#expand-toggle")).toBeHidden();
    await page.locator("#text").tap();
    await expect(form).toHaveClass(/writing/);
    await expect(page.locator("#text")).toBeFocused();
    // Not scrolled to the form's top: it covers what is visible instead.
    expect(await page.evaluate(() => window.scrollY)).toBe(top);
    const box = await page.locator("#send-form > fieldset").boundingBox();
    expect(box?.y).toBe(0);
    expect(box?.height).toBe(844);
    await expect(page.locator("#writing-close")).toBeVisible();
    await page.locator("#send-settings").tap();
    await expect(page.locator("#settings-popup")).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "Done", exact: true }).tap();
    await expect(page.locator("#send-button")).toBeInViewport();

    await page.goBack();
    await expect(form).not.toHaveClass(/writing/);
    expect(page.url()).toContain("/writing");

    await page.locator("#text").tap();
    await expect(form).toHaveClass(/writing/);
    await page.locator("#writing-close").tap();
    await expect(form).not.toHaveClass(/writing/);
    await expect(page.locator("#text")).not.toBeFocused();
  });

  test("sending closes it", async ({ page }) => {
    const ns = `writingsend${Date.now()}`;
    await page.goto(`${production}/${ns}`);
    await expect(page.locator("#send-button")).toBeEnabled();
    await page.locator("#text").tap();
    await page.locator("#text").fill("from the phone");
    await page.locator("#send-button").tap();
    await expect(page.locator("#send-form")).not.toHaveClass(/writing/);
    await expect(page.locator("#status")).toContainText("Sent");
  });
});

test("on a desktop, expand opens it and Escape closes it", async ({ page }) => {
  await page.goto(`${production}/expand${Date.now()}`);
  await expect(page.locator("#send-button")).toBeEnabled();
  const form = page.locator("#send-form");
  await page.locator("#text").click();
  await expect(form).not.toHaveClass(/writing/);
  await page.locator("#expand-toggle").click();
  await expect(form).toHaveClass(/writing/);
  await expect(page.locator("#text")).toBeFocused();
  const box = await page.locator(".text-editor").boundingBox();
  expect(box?.height).toBeGreaterThan((page.viewportSize()?.height ?? 0) / 2);
  await page.keyboard.press("Escape");
  await expect(form).not.toHaveClass(/writing/);
  await expect(page.locator("#text")).toBeFocused();
});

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
