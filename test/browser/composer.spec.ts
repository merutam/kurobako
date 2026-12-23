import { expect, type Page, test } from "@playwright/test";

const production = "http://127.0.0.1:33110";

const plain = { "Content-Type": "text/plain" };
const items = (page: Page) => page.locator("#items > li");
const listing = async (page: Page, ns: string) =>
  (await (await page.request.get(`${production}/${ns}/ls`)).json()) as {
    id: string;
    kind: string;
    name?: string;
    filename?: string;
    mime?: string;
    text?: string;
  }[];

const open = async (page: Page, ns: string) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${production}/${ns}`);
  await expect(page.locator("#send-button")).toBeEnabled();
  return errors;
};

test("a text is sent, named by its start", async ({ page }) => {
  const ns = `ctext${Date.now()}`;
  const errors = await open(page, ns);
  await page.locator("#text").fill("# Shopping list\n\n- eggs");
  await page.locator("#send-button").click();
  await expect(items(page)).toHaveCount(1);
  await expect(page.locator("#status")).toContainText("Sent.");
  const [item] = await listing(page, ns);
  expect(item?.kind).toBe("text");
  expect(item?.name).toBe("Shopping list eggs.md");
  // The composer starts over.
  await expect(page.locator("#text")).toHaveValue("");
  expect(errors).toEqual([]);
});

test("files are listed, removable and sent one item each", async ({ page }) => {
  const ns = `cfiles${Date.now()}`;
  const errors = await open(page, ns);
  await page.locator("#files-tab").click();
  await page.locator("#file").setInputFiles([
    { name: "my notes.txt", mimeType: "text/plain", buffer: Buffer.from("one") },
    { name: "two.bin", mimeType: "application/octet-stream", buffer: Buffer.from("two") },
    { name: "three.bin", mimeType: "application/octet-stream", buffer: Buffer.from("three") },
  ]);
  await expect(page.locator("#files-tab")).toHaveText("files (3)");
  // Renamed without spaces, so a text can refer to it as it is.
  await expect(page.locator("#file-list")).toContainText("my-notes.txt");
  await page.getByRole("button", { name: "Remove three.bin" }).click();
  await expect(page.locator("#files-tab")).toHaveText("files (2)");
  await expect(page.locator("#send-summary")).toHaveText("2 files, one item each.");
  await page.locator("#send-button").click();
  await expect(items(page)).toHaveCount(2);
  const names = (await listing(page, ns)).map((item) => item.filename);
  expect(names).toEqual(["my-notes.txt", "two.bin"]);
  await expect(page.locator("#files-tab")).toHaveText("files");
  expect(errors).toEqual([]);
});

test("two texts and a file go as one bundle", async ({ page }) => {
  const ns = `cbundle${Date.now()}`;
  const errors = await open(page, ns);
  await page.locator("#text").fill("first text");
  await page.locator("#add-tab").click();
  await page.locator("#text").fill("second text");
  await page.locator("#files-tab").click();
  await page.locator("#file").setInputFiles({
    name: "a.bin",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("x"),
  });
  await expect(page.locator("#send-summary")).toHaveText("Bundle: 2 texts, 1 file.");
  await page.locator("#send-button").click();
  await expect(items(page)).toHaveCount(1);
  const [item] = await listing(page, ns);
  expect(item?.mime).toBe("application/vnd.kurobako.bundle+tar");
  expect(errors).toEqual([]);
});

test("a text is edited in its place, and what the composer holds stays", async ({
  page,
  request,
}) => {
  const ns = `cedit${Date.now()}`;
  await request.post(`${production}/${ns}/new`, {
    headers: { "Content-Type": "text/plain" },
    data: "before",
  });
  const errors = await open(page, ns);
  await page.locator("#text").fill("a draft");
  const edit = page.locator('[data-action="edit"]');
  await edit.click();
  await expect(page.locator("#edit-text")).toHaveValue("before");
  await expect(page.locator("#edit-text")).toBeFocused();
  await expect(page.locator("#edit-add-tab")).toBeHidden();
  await expect(items(page).locator(".item-row")).toBeHidden();
  await page.locator("#edit-text").fill("after");
  // Someone else's item arrives: the editor keeps its focus and its text.
  await request.post(`${production}/${ns}/new`, { headers: plain, data: "another" });
  await expect(items(page)).toHaveCount(2);
  await expect(page.locator("#edit-text")).toBeFocused();
  await expect(page.locator("#edit-text")).toHaveValue("after");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#status")).toContainText("Saved.");
  await expect(page.locator("#edit-text")).toHaveCount(0);
  await expect(page.locator(".item-title").nth(1)).toHaveText("after");
  await expect(page.locator("#text")).toHaveValue("a draft");
  const [, item] = await listing(page, ns);
  expect(item?.text).toBe("after");
  expect(item?.name).toBe("after");
  expect(errors).toEqual([]);
});

test("a lone address keeps itself as its name", async ({ page }) => {
  const ns = `clink${Date.now()}`;
  const errors = await open(page, ns);
  await page.locator("#text").fill("https://example.com/a/file.zip?x=1");
  await page.locator("#send-button").click();
  await expect(page.locator(".item-title")).toHaveText("https://example.com/a/file.zip?x=1");
  expect(errors).toEqual([]);
});

test("cancelling an edit asks only when something changed", async ({ page, request }) => {
  const ns = `ccancel${Date.now()}`;
  await request.post(`${production}/${ns}/new`, { headers: plain, data: "as it was" });
  const errors = await open(page, ns);
  const edit = page.locator('[data-action="edit"]');
  const cancel = page.getByRole("button", { name: "cancel", exact: true });
  const editor = page.locator("#edit-text");
  await edit.click();
  await cancel.click();
  await expect(editor).toHaveCount(0);
  await expect(edit).toBeFocused();
  await edit.click();
  await editor.fill("something else");
  await page.keyboard.press("Escape");
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Drop your changes?");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(editor).toHaveValue("something else");
  await cancel.click();
  await dialog.getByRole("button", { name: "Drop" }).click();
  await expect(editor).toHaveCount(0);
  expect((await listing(page, ns))[0]?.text).toBe("as it was");
  expect(errors).toEqual([]);
});

test("an edit names its text, and stays open when the item is gone", async ({ page, request }) => {
  const ns = `cname${Date.now()}`;
  await request.post(`${production}/${ns}/new`, { headers: plain, data: "print(1)" });
  const errors = await open(page, ns);
  await page.locator('[data-action="edit"]').click();
  const name = page.getByRole("textbox", { name: "Name" });
  await expect(name).toHaveValue("");
  await name.fill("one.py");
  await name.press("Enter");
  await expect(page.locator(".item-title")).toHaveText("one.py");
  const [item] = await listing(page, ns);
  expect(item?.name).toBe("one.py");

  await page.locator('[data-action="edit"]').click();
  await expect(name).toHaveValue("one.py");
  await page.locator("#edit-text").fill("print(2)");
  await request.delete(`${production}/${ns}/${item?.id}`);
  await expect(page.locator("#item-count")).toHaveText(/^0/);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#status")).toHaveClass(/error/);
  await expect(page.locator("#edit-text")).toHaveValue("print(2)");
  expect(errors).toEqual([]);
});

test("a bundle is edited in its place, with its texts and files", async ({ page }) => {
  const ns = `cbundle${Date.now()}`;
  const errors = await open(page, ns);
  await page.locator("#text").fill("# Notes");
  await page.locator("#file").setInputFiles({
    name: "a.bin",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("abc"),
  });
  await page.locator("#send-button").click();
  await page.locator('[data-action="edit"]').click();
  await expect(page.locator("#edit-text")).toHaveValue("# Notes");
  await expect(page.locator("#edit-files-tab")).toHaveText("files (1)");
  await page.locator("#edit-add-tab").click();
  await page.locator("#edit-text").fill("second");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#status")).toContainText("Saved.");
  await page.locator("button.item-toggle").click();
  await expect(page.locator("#items .tabs [role=tab]")).toHaveCount(3);
  await expect(page.locator("#text")).toHaveValue("");
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });

  test("an edit fills the screen; Back cancels it, asking first if it changed", async ({
    page,
    request,
  }) => {
    const ns = `cphone${Date.now()}`;
    const link = `https://example.com/${"a-long-path/".repeat(12)}`;
    await request.post(`${production}/${ns}/new`, { headers: plain, data: link });
    const errors = await open(page, ns);
    await page.locator("button.item-toggle").tap();
    const box = page.locator("#items .text-box");
    await expect(box).toContainText("example.com");
    expect(await box.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);

    const edit = page.locator('[data-action="edit"]');
    const editor = page.locator("#edit-text");
    await edit.tap();
    const screen = await page.locator("#edit-send-form > fieldset").boundingBox();
    expect(screen).toEqual({ x: 0, y: 0, width: 375, height: 667 });
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeInViewport({
      ratio: 1,
    });
    await page.goBack();
    await expect(editor).toHaveCount(0);

    await edit.tap();
    await editor.fill("changed");
    await page.goBack();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "Cancel" }).tap();
    await expect(editor).toHaveValue("changed");
    await page.getByRole("button", { name: "Save", exact: true }).tap();
    await expect(page.locator("#status")).toContainText("Saved.");
    await expect(page.locator("html")).not.toHaveClass(/writing/);
    expect(page.url()).toBe(`${production}/${ns}`);
    expect(errors).toEqual([]);
  });
});

test("a Markdown text previews, with a pasted file referenced", async ({ page }) => {
  const ns = `cpreview${Date.now()}`;
  const errors = await open(page, ns);
  await page.locator("#text").fill("# Title\n\n");
  await page.locator("#text").evaluate((textarea: HTMLTextAreaElement) => {
    const data = new DataTransfer();
    data.items.add(new File(["png"], "image.png", { type: "image/png" }));
    textarea.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.locator("#text")).toHaveValue(/!\[\]\(assets\/paste-\d{8}-\d{6}\.png\)/);
  await expect(page.locator("#files-tab")).toHaveText("files (1)");
  await page.locator("#preview-toggle").click();
  await expect(page.locator("#markdown-preview h1")).toHaveText("Title");
  expect(errors).toEqual([]);
});

test("an encrypted file is sent and saved through the Service Worker", async ({ page }) => {
  const secret = `correct horse battery staple ${Date.now()}`;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${production}/e#${encodeURIComponent(secret)}`);
  await expect(page.locator("#send-button")).toBeEnabled({ timeout: 15_000 });
  await page.locator("#files-tab").click();
  const contents = "secret file contents ".repeat(5000);
  await page.locator("#file").setInputFiles({
    name: "secret.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(contents),
  });
  await page.locator("#send-button").click();
  await expect(items(page)).toHaveCount(1);
  await expect(page.locator(".item-title")).toHaveText("secret.txt");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator('[data-action="download"]').click(),
  ]);
  expect(download.url()).toContain("/k/stream/");
  const saved = await download.path();
  expect(await (await import("node:fs/promises")).readFile(saved, "utf8")).toBe(contents);
  expect(errors).toEqual([]);
});

test("an encrypted text is edited, named and unnamed in its place", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${production}/e#${encodeURIComponent(`a long secret name ${Date.now()}`)}`);
  await expect(page.locator("#send-button")).toBeEnabled({ timeout: 15_000 });
  await page.locator("#text").fill("https://example.com/one");
  await page.locator("#send-button").click();
  const title = page.locator(".item-title");
  await expect(title).toHaveText("https://example.com/one");

  const edit = page.locator('[data-action="edit"]');
  const name = page.getByRole("textbox", { name: "Name" });
  const save = page.getByRole("button", { name: "Save", exact: true });
  await edit.click();
  await expect(name).toHaveValue("");
  await page.locator("#edit-text").fill("https://example.com/two");
  await save.click();
  await expect(title).toHaveText("https://example.com/two");

  await edit.click();
  await name.fill("links.md");
  await save.click();
  await expect(title).toHaveText("links.md");

  await edit.click();
  await expect(name).toHaveValue("links.md");
  await name.fill("");
  await save.click();
  await expect(title).toHaveText("https://example.com/two");
  expect(errors).toEqual([]);
});
