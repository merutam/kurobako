// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The app as the site's page of a box, plain and encrypted.
import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { paste, swipe } from "./hands";
import { allowClipboard, FORGETS } from "./shared";

const SITE = "http://127.0.0.1:33110";
const PHONE = { width: 390, height: 780 };
const SHOTS = process.env.SHOTS;
let boxes = 0;
const fresh = () => `box-${Date.now().toString(36)}-${process.env.TEST_PARALLEL_INDEX}${boxes++}`;
const put = (box: string, data: string, headers: Record<string, string> = {}) =>
  fetch(`${SITE}/${box}`, {
    method: "POST",
    headers: { "Content-Type": "text/plain", ...headers },
    body: data,
  }).then((response) => response.json() as Promise<{ id: string }>);
const itemsOf = async (box: string) =>
  (await (await fetch(`${SITE}/${box}.json`)).json()) as Record<string, unknown>[];
const button = (page: Page, name: string, exact = false) =>
  page.getByRole("button", { name, exact });
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const clipboardOf = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

test.beforeEach(async ({ page, context }) => {
  await allowClipboard(context);
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      // WebKit's own page around a plain text has styles inline; ours says its base.
      if (document.documentElement.dataset.base === undefined) return;
      throw new Error(`Refused by the policy: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  page.on("pageerror", (error) => {
    throw error;
  });
});

for (const [device, viewport] of [
  ["phone", PHONE],
  ["desktop", { width: 1280, height: 800 }],
] as const) {
  test(`on a ${device}: items come live, copy, and nothing is wider than the page`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const box = fresh();
    await put(box, "wifi: girassol-42");
    await page.goto(`${SITE}/${box}`);
    await expect(button(page, "Copy wifi")).toBeVisible();
    const long = "Um texto muito longo. ".repeat(3_000);
    await put(box, long);
    await put(box, "https://example.com/uma/pagina?x=1");
    await put(box, "select nome from pessoas", { "Text-Name": "text.sql" });
    await expect(button(page, "Copy select")).toBeVisible();
    // Fetched during the tap.
    await button(page, "Copy Um texto").click();
    await expect(page.getByText("Copied")).toBeVisible();
    expect(await clipboardOf(page)).toBe(long);
    const wide = () =>
      page.evaluate(() =>
        [document.documentElement, ...document.querySelectorAll("dialog, dialog *")]
          // A line cut with "…" is as wide as its text inside, and fits.
          .filter(
            (node) =>
              node.scrollWidth > window.innerWidth &&
              getComputedStyle(node).textOverflow !== "ellipsis",
          )
          .map((node) => node.className),
      );
    expect(await wide()).toEqual([]);
    await shot(page, `${device}-wall`);
    for (const name of [
      "Share this box",
      "Access log",
      "Send settings",
      "Backup",
      "Theme",
      ...(device === "desktop" ? ["Open a box"] : []),
    ]) {
      if (device === "phone") await button(page, "Box", true).click();
      await button(page, name).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      if (name === "Access log")
        await expect(dialog.getByText(/Mozilla|Firefox|Safari/).first()).toBeVisible();
      expect(await wide(), name).toEqual([]);
      await shot(page, `${device}-${name.replaceAll(" ", "-")}`);
      // To a phone's menu; a desktop has none to go back to.
      await button(page, device === "phone" ? "Back" : "Close", true).click();
      if (device === "phone") {
        await shot(page, "phone-menu");
        await button(page, "Close").click();
      }
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  });
}

test("on a desktop, the main actions are in the left column", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const box = fresh();
  await put(box, "um");
  await page.goto(`${SITE}/${box}`);
  const tile = await page.getByRole("listitem").filter({ hasText: "um" }).last().boundingBox();
  for (const name of ["Paste", "Write", "Share this box", "Access log", "Theme"]) {
    const place = await button(page, name).boundingBox();
    expect((place?.x ?? 0) + (place?.width ?? 0), name).toBeLessThan(tile?.x ?? 0);
  }
  await expect(button(page, "Box", true)).toHaveCount(0);
});

test("pastes with one tap, and photos go one item each", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  await expect(page.getByText("An empty box.")).toBeVisible();
  await page.evaluate(() => navigator.clipboard.writeText("colado"));
  await button(page, "Paste").click();
  await expect(button(page, "Copy colado")).toBeVisible();
  await page.getByLabel("Photo", { exact: true }).setInputFiles(
    ["a.png", "b.png", "c.png"].map((name, index) => ({
      name,
      mimeType: "image/png",
      // Different contents, or the server would keep one.
      buffer: Buffer.concat([png, Buffer.from([index])]),
    })),
  );
  await button(page, "Send", true).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("li img")).toHaveCount(3);
  expect((await itemsOf(box)).map(({ filename, kind }) => filename ?? kind)).toEqual([
    "c.png",
    "b.png",
    "a.png",
    "text",
  ]);
  // Its menu goes straight to what can be done with it.
  await button(page, "More about a.png").click();
  const sheet = page.getByRole("dialog", { name: "a.png" });
  for (const name of [/^Share only this/, /^Rename/, /^Delete/]) {
    await expect(sheet.getByRole("button", { name })).toBeVisible();
  }
  await expect(sheet.getByRole("img", { name: "a.png" })).toBeVisible();
  await shot(page, "photo-menu");
  await sheet.getByRole("button", { name: "Close" }).click();
  await button(page, "Open a.png").click();
  // The picture alone, on the whole screen; what it can do waits behind one button.
  await expect(page.getByRole("img", { name: "a.png" })).toBeVisible();
  const view = page.getByRole("dialog", { name: "a.png" });
  expect(await view.boundingBox()).toEqual({ x: 0, y: 0, ...PHONE });
  await expect(page.getByRole("link", { name: "Download" })).toHaveAttribute("href", /\/d$/);
  await expect(button(page, "Rename")).toHaveCount(0);
  for (const name of ["Close", "More"]) {
    expect((await button(page, name, true).boundingBox())?.y).toBeGreaterThan(PHONE.height / 2);
  }
  await button(page, "More", true).click();
  await shot(page, "media-more");
  await button(page, "Rename").click();
  await page.getByLabel("New name").fill("praia.png");
  await button(page, "Rename").click();
  // The menu closes, and the picture stays under its new name.
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("dialog", { name: "praia.png" })).toBeVisible();
  await button(page, "More", true).click();
  await button(page, "Delete").click();
  await button(page, "Tap again").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("li img")).toHaveCount(2);
});

test("Paste asks for the paste where the clipboard is closed, and sends it at once", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const denied = async () => {
      throw new DOMException("Blocked", "NotAllowedError");
    };
    // Firefox's first, empty page has none.
    if (navigator.clipboard) Object.assign(navigator.clipboard, { read: denied, readText: denied });
  });
  await page.goto(`${SITE}/${fresh()}`);
  await button(page, "Paste").click();
  await expect(page.getByPlaceholder("Hold here, then tap Paste")).toBeFocused();
  await paste(page, "colado");
  await expect(button(page, "Copy colado")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a paste that is refused waits in the writer", async ({ page }) => {
  await page.goto(`${SITE}/${fresh()}`);
  await expect(page.getByText("An empty box.")).toBeVisible();
  await page.route(newItems, (route) => route.abort());
  await paste(page, "não se perde");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Text to send")).toHaveValue("não se perde");
  await page.unroute(newItems);
  await button(page, "Send", true).click();
  await expect(button(page, "Copy não se perde")).toBeVisible();
});

test("a file that does not fit stays in the writer; what went is not sent twice", async ({
  page,
}) => {
  // The page is told of a smaller limit than the server's: no need to send a large file.
  await page.route(
    newItems,
    async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/"maxFileBytes":\d+/, '"maxFileBytes":1000');
      await route.fulfill({ response, body });
    },
    { times: 1 },
  );
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  await button(page, "Write").click();
  await page.getByLabel("File", { exact: true }).setInputFiles([
    { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("pequeno") },
    { name: "b.bin", mimeType: "application/zip", buffer: Buffer.alloc(1_100, 7) },
  ]);
  await button(page, "Send", true).click();
  await expect(page.getByRole("alert")).toContainText("b.bin is larger than");
  await expect(button(page, "Remove a.txt")).toHaveCount(0);
  await button(page, "Remove b.bin").click();
  await button(page, "Close", true).click();
  expect(await itemsOf(box)).toHaveLength(1);
});

test("a box opened before is taken off the list", async ({ page }) => {
  const [first, second] = [fresh(), fresh()];
  await page.goto(`${SITE}/${first}`);
  await page.goto(`${SITE}/${second}`);
  await button(page, `Remove /${first} from this list`).click();
  await expect(button(page, `/${first}`, true)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: `/${second}` })).toBeVisible();
  await expect(button(page, `/${first}`, true)).toHaveCount(0);
});

test("edits a text and its format; leaving asks; someone else's edit is kept", async ({ page }) => {
  const box = fresh();
  const { id } = await put(box, "select 1");
  await page.goto(`${SITE}/${box}`);
  await button(page, "More about select 1").click();
  await button(page, "Edit").click();
  await page.keyboard.type(" + 1");
  await shot(page, "edit");
  await page.keyboard.press("Escape");
  await expect(button(page, "Discard changes")).toBeVisible();
  await page.keyboard.type(";");
  await page.getByLabel("Format").selectOption("SQL");
  await button(page, "Save").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page, "Copy select 1 + 1;")).toBeVisible();
  expect((await itemsOf(box))[0]).toMatchObject({ id, text: "select 1 + 1;", name: "text.sql" });

  await button(page, "More about select 1").click();
  await button(page, "Edit").click();
  await page.keyboard.type(" meu");
  const [{ updatedAt } = {}] = await itemsOf(box);
  await fetch(`${SITE}/${box}/${id}/e`, {
    method: "POST",
    headers: { "Content-Type": "text/plain", "If-Match": JSON.stringify(updatedAt) },
    body: "do outro",
  });
  await button(page, "Save").click();
  await expect(page.getByRole("alert")).toContainText("changed");
  await expect(page.getByLabel("Text", { exact: true })).toHaveValue("select 1 + 1; meu");
  expect((await itemsOf(box))[0]?.text).toBe("do outro");
});

test("an item read once opens here, spends one read and stays until closed", async ({ page }) => {
  const box = fresh();
  await put(box, "segredo", { Burn: "1" });
  await page.goto(`${SITE}/${box}`);
  await button(page, "Open Opens once").click();
  expect(await itemsOf(box)).toHaveLength(1);
  await button(page, "Open it").dblclick();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("segredo")).toBeVisible();
  await expect.poll(async () => (await itemsOf(box)).length).toBe(0);
  await expect(dialog.getByText("segredo")).toBeVisible();
  await button(page, "Copy", true).click();
  expect(await clipboardOf(page)).toBe("segredo");
  await button(page, "Close").click();
  await expect(page.getByText("An empty box.")).toBeVisible();
});

test.describe("with a service worker", () => {
  // It opens an encrypted download in parts (playwright.config.ts blocks it in WebKit).
  test.use({ serviceWorkers: "allow" });

  test("a random name opens an encrypted box, whose name and contents stay here", async ({
    page,
  }) => {
    const asked: string[] = [];
    page.on("request", (request) => asked.push(`${request.url()} ${request.postData() ?? ""}`));
    await page.goto(`${SITE}/${fresh()}`);
    await button(page, "Open a box").click();
    await page.getByRole("checkbox", { name: "Encrypted" }).check();
    await button(page, "Random name").click();
    const secret = await page.getByLabel("Box name").inputValue();
    expect(secret).toMatch(/^\w{5}(-\w{5}){2}$/);
    await expect(page.getByText("Strong name.")).toBeVisible();
    await shot(page, "another-encrypted");
    await button(page, "Open", true).click();
    await expect(page.getByRole("heading", { name: `/.e#${secret}` })).toBeVisible();
    await expect(page.getByText("An empty box.")).toBeVisible();

    await button(page, "Write").click();
    await page.keyboard.type("diário");
    await button(page, "Send", true).click();
    await expect(button(page, "Copy diário")).toBeVisible();
    await page
      .getByLabel("Files", { exact: true })
      .setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
    await button(page, "Send", true).click();
    await expect(page.locator("li img")).toHaveCount(1);
    await shot(page, "encrypted");
    await button(page, "Copy diário").click();
    expect(await clipboardOf(page)).toBe("diário");
    await button(page, "More about diário").click();
    await button(page, "Edit").click();
    await page.keyboard.type(" de hoje");
    await button(page, "Save").click();
    await expect(button(page, "Copy diário de hoje")).toBeVisible();

    // The same after a reload; another device with the link for reading only sees it, and no more.
    await page.reload();
    await expect(button(page, "Copy diário de hoje")).toBeVisible();
    await button(page, "Open foto.png").click();
    const download = page.waitForEvent("download");
    await button(page, "Download").click();
    expect((await download).suggestedFilename()).toBe("foto.png");
    await button(page, "Close").click();
    await button(page, "Share this box").click();
    await button(page, "View only").click();
    await button(page, "Make a view-only link").click();
    await button(page, "Copy link").click();
    const link = await clipboardOf(page);
    expect(link).toMatch(/\/\.v\/[0-9a-z]{5}(-[0-9a-z]{5}){2}#[\w-]{22}$/);
    expect(link).not.toContain(secret);
    const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    expect(kept).not.toContain(secret);
    await page.goto(link);
    await expect(button(page, "Copy diário de hoje")).toBeVisible();
    await expect(button(page, "Write")).toHaveCount(0);
    await button(page, "More about diário").click();
    await expect(button(page, "Close")).toBeVisible();
    await expect(button(page, "Delete")).toHaveCount(0);
    for (const request of asked) expect(request).not.toContain(secret);
    expect(asked.join()).not.toContain("diário");
  });
});

test("a text of a format is colored while it is written, letter for letter", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  const line = "select 'um texto bem comprido, até passar da linha' from notas where id > 30; ";
  const text = `-- título\n\n${line}`.repeat(8);
  await put(box, `${text}\n`, { "Text-Name": "notas.sql" });
  await page.goto(`${SITE}/${box}`);
  await button(page, "More about -- título").click();
  await button(page, "Edit").click();
  const field = page.getByLabel("Text", { exact: true });
  const copy = page.locator("dialog pre code");
  await expect(copy.locator(".hljs-comment").first()).toHaveText("-- título");
  await expect(copy.locator(".hljs-keyword").first()).toHaveText("select");
  /** The copy has the field's text in the same lines, and as far down. */
  const same = () =>
    field.evaluate((area: HTMLTextAreaElement) => {
      const copy = area.previousElementSibling as HTMLElement;
      const code = copy.firstElementChild as HTMLElement;
      const moved = new DOMMatrix(getComputedStyle(code).transform).f;
      return {
        text: code.textContent === `${area.value} `,
        height: Math.abs(code.offsetHeight + 28 - area.scrollHeight) <= 1,
        scroll: Math.abs(moved + area.scrollTop) <= 1,
      };
    });
  const FINE = { text: true, height: true, scroll: true };
  await expect.poll(same).toEqual(FINE);
  await page.keyboard.type("select 'novo'\n");
  await expect(copy).toContainText("select 'novo'");
  await expect.poll(same).toEqual(FINE);
  await expect(field).toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await shot(page, "edit-colored");
  await page.emulateMedia({ colorScheme: "dark" });
  await shot(page, "edit-colored-dark");
  await page.emulateMedia({ colorScheme: "light" });
  // Plain again: the field's own letters.
  await page.getByLabel("Format").selectOption("Plain text");
  await expect(copy).toHaveCount(0);
  await expect(field).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await button(page, "Close").click();
  await button(page, "Discard changes").click();

  // And a new one, as soon as its format is chosen.
  await button(page, "Write").click();
  await page.keyboard.type("select 1");
  // The last window may still be on its way out.
  await page.getByRole("dialog", { name: "New" }).getByLabel("Format").selectOption("SQL");
  await expect(copy.locator(".hljs-keyword")).toHaveText("select");
});

test("Markdown shows as it will look, in a tile, open and as it is written", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  await put(box, "# Compras\n\n- [x] pão\n- [ ] **café** em https://a.test/loja\n\n> logo", {
    "Text-Name": "lista.md",
  });
  await page.goto(`${SITE}/${box}`);
  const tile = page.locator(".wall li");
  await expect(tile.locator(".heading")).toHaveText("Compras");
  await expect(tile.locator("strong")).toHaveText("café");
  await expect(tile.locator(".md-check")).toHaveCount(2);
  // A tap copies: a link in it would take the page away.
  await expect(tile.locator("a")).toHaveCount(0);
  await button(page, "More about # Compras").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.locator("a.md-link")).toHaveAttribute("href", "https://a.test/loja");
  await button(page, "Edit").click();

  const field = page.getByLabel("Text", { exact: true });
  await expect(field).toHaveAttribute("contenteditable", "true");
  await expect(field).toBeFocused();
  await expect(field.locator(".quote.raw")).toHaveText("> logo");
  await expect(field.locator(".heading")).toHaveText("Compras");
  await page.keyboard.press("Enter");
  await page.keyboard.type("e depois");
  await expect(field.locator(".raw")).toHaveText("> e depois");
  // A box is ticked in its place, and a mark goes around what is selected.
  await field.locator(".md-check").last().click();
  await expect(field.locator(".md-check.on")).toHaveCount(2);
  await page.keyboard.press("Shift+Control+ArrowLeft");
  await button(page, "Bold").click();
  await expect(field.locator(".raw")).toHaveText("> e **depois**");
  await page.keyboard.press("Control+z");
  await expect(field.locator(".raw")).toHaveText("> e depois");
  await shot(page, "edit-markdown");
  // Another format has the same text and the cursor where it was.
  await page.getByLabel("Format").selectOption("Plain text");
  await expect(field).toHaveValue(/- \[x\] \*\*café[\s\S]*> logo\n> e depois$/);
  await page.getByLabel("Format").selectOption("Markdown");
  await button(page, "Save").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(tile.locator(".quote")).toHaveText(["logo", "e depois"]);
  const [item] = await (await page.request.get(`${SITE}/${box}.json`)).json();
  expect(item.text).toContain("- [x] **café**");
});

test("what is in a text of Markdown is only text", async ({ page }) => {
  const box = fresh();
  const bad = [
    "<img src=x onerror=alert(1)>",
    "[a](javascript:alert(1))",
    '[a](https://a.test/"onmouseover="alert(1))',
    "`<b>` **<i>x</i>** \u00010\u0002",
    "https://a.test/<script>alert(1)</script>",
  ].join("\n");
  await put(box, bad, { "Text-Name": "a.md" });
  await page.goto(`${SITE}/${box}`);
  await button(page, "More about <img").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.locator("a").first()).toBeVisible();
  const inside = sheet.locator(".md-line").first().locator("..");
  await expect(inside.locator("img, script, i, b")).toHaveCount(0);
  await expect(inside.locator("[onerror], [onmouseover]")).toHaveCount(0);
  for (const link of await inside.locator("a").all()) {
    expect(await link.getAttribute("href")).toMatch(/^https:/);
  }
  await expect(inside).toContainText("<img src=x onerror=alert(1)>");
});

test("a link in the middle of a text opens with Ctrl on its card, and by itself in its window", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await context.route("https://a.test/**", (route) => route.fulfill({ body: "there" }));
  const box = fresh();
  await put(box, "# Lista\n\nem https://a.test/md, hoje", { "Text-Name": "lista.md" });
  await put(box, "https://a.test/only");
  await put(box, "veja https://a.test/w_(x)?a=1&b=2. Depois (https://a.test/two) me diga");
  await page.goto(`${SITE}/${box}`);
  const opens = async (name: string | RegExp, act: () => Promise<void>) => {
    const [there] = await Promise.all([context.waitForEvent("page"), act()]);
    await expect(there).toHaveURL(name);
    await there.close();
  };
  const tile = page.locator(".wall li", { hasText: "veja" });
  const links = tile.locator("[data-href]");
  await expect(links).toHaveText(["https://a.test/w_(x)?a=1&b=2", "https://a.test/two"]);
  const control = { modifiers: ["ControlOrMeta" as const] };
  await opens("https://a.test/w_(x)?a=1&b=2", () => links.first().click(control));
  await opens("https://a.test/two", () => links.last().click(control));
  await opens("https://a.test/md", () =>
    page.locator(".wall li", { hasText: "Lista" }).locator("[data-href]").click(control),
  );
  await opens("https://a.test/only", () => button(page, "Copy https://a.test/only").click(control));
  // Without Ctrl it copies, as all of the card does.
  await links.first().click();
  await expect(tile).toContainText("Copied");
  expect(await clipboardOf(page)).toContain("veja https");

  await button(page, "More about veja").click();
  const inside = page.getByRole("dialog").getByRole("link", { name: "https://a.test/two" });
  await opens("https://a.test/two", () => inside.click());
});

test("on its side, a phone's keyboard leaves in sight what one types and sends with", async ({
  page,
}) => {
  /** What was left of the page over the keyboard, on a phone of 904 × 407. */
  const STRIP = 125;
  await page.setViewportSize({ width: 780, height: 330 });
  const box = fresh();
  await put(box, "um");
  await page.goto(`${SITE}/${box}`);
  const over = async (name: string) => {
    const place = await button(page, name, true).boundingBox();
    expect((place?.y ?? 0) + (place?.height ?? STRIP), name).toBeLessThan(STRIP);
  };
  await button(page, "Open a box").click();
  await page.getByLabel("Box name").fill("um-nome-bem-comprido-de-caixa");
  for (const name of ["Open", "Random name"]) await over(name);
  const field = await page.getByLabel("Box name").boundingBox();
  expect(field?.y).toBeLessThan(40);
  expect(field?.width).toBeGreaterThan(200);
  await shot(page, "side-another");
  await button(page, "Close", true).click();
  await button(page, "Write").click();
  const file = page.locator("dialog[open] label", { hasText: /^File$/ });
  const before = await file.boundingBox();
  await page.keyboard.type("uma linha\noutra");
  for (const name of ["Send", "Close", "Discard"]) await over(name);
  // Discard comes into a place that was kept for it.
  expect(await file.boundingBox()).toEqual(before);
  await shot(page, "side-write");
});

test("Koma is on a phone's box and home, once", async ({ page }) => {
  await page.setViewportSize(PHONE);
  for (const path of [`/${fresh()}`, "/#about"]) {
    await page.goto(`${SITE}${path}`);
    await expect(page.locator(".top .mark")).toBeVisible();
    await expect(page.locator(".mark:visible")).toHaveCount(1);
    await shot(page, path === "/#about" ? "koma-home" : "koma-box");
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator(".side .mark")).toBeVisible();
});

test.describe("with a service worker", () => {
  // Encrypted photos come through it (playwright.config.ts blocks it in WebKit).
  test.use({ serviceWorkers: "allow" });

  test("photos come as they near the screen, over their blur; encrypted ones in parts", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.goto(`${SITE}/${fresh()}`);
    const COUNT = 20;
    const drawn = await page.evaluate((count) => {
      const canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = 360;
      const context = canvas.getContext("2d") as CanvasRenderingContext2D;
      return Array.from({ length: count }, (_, index) => {
        const sky = context.createLinearGradient(0, 0, 480, 360);
        sky.addColorStop(0, `hsl(${index * 18} 80% 70%)`);
        sky.addColorStop(1, `hsl(${index * 18 + 90} 70% 25%)`);
        context.fillStyle = sky;
        context.fillRect(0, 0, 480, 360);
        return canvas.toDataURL("image/png").split(",")[1] as string;
      });
    }, COUNT);
    const files = drawn.map((data, index) => ({
      name: `${index}.png`,
      mimeType: "image/png",
      buffer: Buffer.from(data, "base64"),
    }));
    const secret = `fotos na gaveta ${Date.now()}`;
    for (const [box, encrypted] of [
      [`${SITE}/${fresh()}`, false],
      [`${SITE}/.e#${encodeURIComponent(secret)}`, true],
    ] as const) {
      await page.goto(box);
      await page.getByLabel("Photo", { exact: true }).setInputFiles(files);
      await button(page, "Send", true).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator("li")).toHaveCount(COUNT);

      await page.reload();
      const photos = page.locator("li img");
      await expect(page.locator("li")).toHaveCount(COUNT);
      await expect(photos.last()).toBeVisible();
      expect(await photos.count()).toBeLessThan(COUNT);
      expect(await photos.last().getAttribute("src")).toMatch(
        encrypted ? /\/\.stream\/[0-9a-f]{32}$/ : /\/[a-z]{6}\/c$/,
      );
      // The oldest, far above: only its blur is here.
      const far = page.locator("li").first();
      await expect(far.locator("img")).toHaveCount(0);
      await expect(far.locator("[style*='data:image/png']")).toHaveCount(1);
      await far.scrollIntoViewIfNeeded();
      await expect(far.locator("img")).toHaveCount(1);
      await expect
        .poll(() => far.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBe(480);
      // Shown, it needs no blur behind it.
      await expect(far.locator("[style*='data:image/png']")).toHaveCount(0);
      await shot(page, encrypted ? "photos-encrypted" : "photos");
      // A dot for each still fits on a phone.
      await button(page, "Open 0.png", true).click();
      const placeOf = async (name: string) => {
        const { x, y, width, height } = (await button(page, name, true).boundingBox()) ?? {
          x: 0,
          y: 0,
          width: 0,
          height: 0,
        };
        return { left: x, right: x + width, middle: y + height / 2 };
      };
      const inRow = async (number: number) => {
        const close = await placeOf("Close");
        const dot = await placeOf(`${number} of ${COUNT}: ${number - 1}.png`);
        const download = (await page.getByLabel("Download").boundingBox())?.x ?? 0;
        return (
          close.left < 20 &&
          close.right < dot.left &&
          dot.right < download &&
          // Come to rest where the edge does not fade it.
          (number === 1 || dot.left - close.right > 36) &&
          (number === COUNT || download - dot.right > 36) &&
          Math.abs(close.middle - dot.middle) < 1
        );
      };
      // The lit one is always in sight, whichever it is, and even on a small phone.
      for (const width of [320, PHONE.width]) {
        await page.setViewportSize({ ...PHONE, width });
        for (const number of [1, 10, 20]) {
          const lit = page.locator("dialog [aria-current]");
          for (let step = 0; step < COUNT; step += 1) {
            const now = Number.parseInt((await lit.getAttribute("aria-label")) ?? "", 10);
            if (now === number) break;
            await page.keyboard.press(now < number ? "ArrowRight" : "ArrowLeft");
            await expect(lit).not.toHaveAttribute("aria-label", new RegExp(`^${now} of`));
          }
          await expect.poll(() => inRow(number), `${number} at ${width}`).toBe(true);
          await shot(page, `media-many-${width}-${number}`);
        }
        expect((await placeOf("More")).right).toBeGreaterThan(width - 20);
      }
      await button(page, "Close", true).click();
    }
  });
});

test("a photo that does not come keeps its blur, with its name", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  await fetch(`${SITE}/${box}`, {
    method: "POST",
    headers: { Filename: "praia.png", Thumbhash: "1QcSHQRnh493V4dIh4eXh1h4kJUI" },
    body: new Uint8Array(png),
  });
  const [{ id } = { id: "" }] = await itemsOf(box);
  await page.route(`**/${box}/${id}/c`, (route) => route.abort());
  await page.goto(`${SITE}/${box}`);
  await expect(page.locator("li [style*='data:image/png']")).toHaveCount(1);
  await expect(page.locator("li img")).toHaveCount(0);
  await expect(page.locator("li").getByText("praia.png")).toHaveCSS("opacity", "1");
  await shot(page, "blur-only");
});

test("a former view-only link says that it no longer opens", async ({ page }) => {
  await page.goto(`${SITE}/.e#/PSQbmOAAKv22JHSTgC4bTUcJx94Ao0zZu4I6mlcRtUQ`);
  await expect(page.getByText("no longer opens. Ask for a new one.")).toBeVisible();
  await expect(page.getByLabel("Box name")).toBeVisible();
});

test("a wrong or missing secret name asks for one", async ({ page }) => {
  await page.goto(`${SITE}/.e`);
  await expect(page.getByLabel("Box name")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Encrypted" })).toBeChecked();
  await page.getByLabel("Box name").fill("com/barra");
  await button(page, "Open", true).click();
  await expect(page.getByRole("alert")).toContainText("cannot contain");
  await shot(page, "no-name");
});

test("a file that opens once is saved from its window", async ({ page, request }) => {
  const box = fresh();
  await request.post(`${SITE}/${box}`, {
    headers: { "Content-Type": "application/octet-stream", Filename: "junto.tar", Burn: "1" },
    data: Buffer.from("primeiro"),
  });
  await page.goto(`${SITE}/${box}`);
  await button(page, "Open Opens once").click();
  await button(page, "Open it").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("junto.tar");
  await shot(page, "once-file");
  const [saved] = await Promise.all([page.waitForEvent("download"), button(page, "Save").click()]);
  expect(saved.suggestedFilename()).toBe("junto.tar");
  expect((await readFile(await saved.path())).toString()).toBe("primeiro");
  expect(await itemsOf(box)).toEqual([]);
});

test("highlight.js loads only once there is code to color", async ({ page }) => {
  const box = fresh();
  await put(box, "um");
  const lazy: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/lazy-")) lazy.push(request.url());
  });
  await page.goto(`${SITE}/${box}`);
  await expect(button(page, "Copy um")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(lazy).toEqual([]);
  // Its tile has the colors too.
  await put(box, "select 1", { "Text-Name": "text.sql" });
  await expect(page.locator(".wall .hljs-keyword")).toHaveText("select");
  expect(lazy).toHaveLength(1);
  await button(page, "More about select 1").click();
  await expect(page.getByRole("dialog").locator(".hljs-keyword")).toHaveText("select");
});

test("what another app shares waits in the writer, and the theme is the site's", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", FORGETS);
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  const id = "0123456789abcdef0123456789abcdef";
  await page.evaluate(async (share) => {
    const cache = await caches.open("kurobako-shares");
    const details = { title: "", text: "olha isto", url: "https://a.test/", files: [] };
    await cache.put(`${location.origin}/.share/${share}`, Response.json(details));
  }, id);
  await page.goto(`${SITE}/${box}?share=${id}`);
  await expect(page.getByLabel("Text to send")).toHaveValue("olha isto\n\nhttps://a.test/");
  await expect(page).toHaveURL(`${SITE}/${box}`);
  await button(page, "Discard").click();
  await button(page, "Theme").click();
  await button(page, "Momiji").click();
  await button(page, "Dark").click();
  await page.goto(`${SITE}/.clients`);
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-look", "momiji");
  await page.goto(`${SITE}/${box}`);
  await expect(page.locator("html")).toHaveAttribute("data-look", "momiji");
  // Back to the device's own, at once: here a light one.
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  expect(await scheme()).toBe("dark");
  await button(page, "Theme").click();
  await button(page, "Auto").click();
  expect(await scheme()).toBe("light dark");
});

test("copying starts before the text arrives, and has another way when refused", async ({
  page,
}) => {
  const box = fresh();
  const text = "um texto que precisa ser baixado ".repeat(3_000);
  const { id } = await put(box, text);
  await page.goto(`${SITE}/${box}`);
  await page.evaluate(() => {
    const write = navigator.clipboard.write.bind(navigator.clipboard);
    navigator.clipboard.write = (items) => {
      document.documentElement.dataset.started = "true";
      return write(items);
    };
  });
  await page.route(`${SITE}/${box}/${id}/c`, async (route) => {
    await expect(page.locator("html")).toHaveAttribute("data-started", "true");
    await route.continue();
  });
  await button(page, "Copy um texto").click();
  await expect(page.getByText("Copied")).toBeVisible();
  expect(await clipboardOf(page)).toBe(text);

  await put(box, "mesmo recusado");
  await page.evaluate(() => {
    const denied = () => Promise.reject(new DOMException("Denied", "NotAllowedError"));
    navigator.clipboard.write = denied;
    navigator.clipboard.writeText = denied;
  });
  await button(page, "Copy mesmo").click();
  await expect.poll(() => clipboardOf(page)).toBe("mesmo recusado");
});

test("on a phone, another box is typed right in the menu, which keeps its size", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto(`${SITE}/${fresh()}`);
  await button(page, "Box", true).click();
  const field = page.getByLabel("Box name");
  expect((await field.boundingBox())?.y).toBeGreaterThan(PHONE.height / 2);
  const dialog = page.getByRole("dialog");
  // Still, once it has come up.
  await dialog.evaluate((node) =>
    Promise.all(node.getAnimations().map(({ finished }) => finished)),
  );
  const before = await dialog.boundingBox();
  const same = async () => expect(await dialog.boundingBox()).toEqual(before);
  await page.getByRole("checkbox", { name: "Encrypted" }).check();
  await same();
  await field.fill("casa");
  await expect(page.getByText("Weak name")).toBeVisible();
  await same();
  await shot(page, "phone-another");
  await field.fill("com/barra");
  await button(page, "Open", true).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await same();
  await button(page, "Random name").click();
  await expect(page.getByText("Strong name.")).toBeVisible();
  await same();
  await button(page, "Open", true).click();
  await expect(page.getByRole("heading", { name: /^\/.e#/ })).toBeVisible();
});

test("a photo fills the screen and a video plays in it, on both kinds of screen", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Its build for tests cannot record the video.");
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  const [photo, video] = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 900;
    const context = canvas.getContext("2d") as CanvasRenderingContext2D;
    const sky = context.createLinearGradient(0, 0, 0, 900);
    sky.addColorStop(0, "#f7b267");
    sky.addColorStop(1, "#355070");
    context.fillStyle = sky;
    context.fillRect(0, 0, 1200, 900);
    const base64 = async (blob: Blob) => {
      let binary = "";
      for (const byte of new Uint8Array(await blob.arrayBuffer())) {
        binary += String.fromCharCode(byte);
      }
      return btoa(binary);
    };
    const jpeg = await new Promise<Blob>((done) =>
      canvas.toBlob((blob) => done(blob as Blob), "image/jpeg"),
    );
    const recorder = new MediaRecorder(canvas.captureStream(20), { mimeType: "video/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = ({ data }) => chunks.push(data);
    const stopped = new Promise((done) => {
      recorder.onstop = done;
    });
    recorder.start();
    for (let step = 0; step < 10; step += 1) {
      context.fillRect(step * 10, 0, 10, 10);
      await new Promise((done) => setTimeout(done, 40));
    }
    recorder.stop();
    await stopped;
    return [await base64(jpeg), await base64(new Blob(chunks))];
  });
  for (const [name, data] of [
    ["ceu.jpg", photo],
    ["onda.webm", video],
  ] as const) {
    const body = Buffer.from(data as string, "base64");
    await fetch(`${SITE}/${box}/${name}`, { method: "PUT", body });
  }
  for (const [device, viewport] of [
    ["phone", PHONE],
    ["desktop", { width: 1280, height: 800 }],
  ] as const) {
    await page.setViewportSize(viewport);
    await button(page, "Open ceu.jpg").click();
    const image = page.getByRole("img", { name: "ceu.jpg" });
    await expect
      .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
      .toBe(1200);
    await shot(page, `${device}-photo`);
    await page.keyboard.press("Escape");
    await button(page, "Open onda.webm").click();
    const film = page.locator("dialog:not(.leaving) video");
    await expect
      .poll(() => film.evaluate((node: HTMLVideoElement) => node.currentTime))
      .toBeGreaterThan(0);
    // Its own controls stay clear of the buttons.
    const foot = await film.evaluate((node) => node.getBoundingClientRect().bottom);
    expect(foot).toBeLessThan((await button(page, "Close", true).boundingBox())?.y ?? 0);
    await shot(page, `${device}-video`);
    await button(page, "Close", true).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("a recording plays, damage is told, and a PDF opens in the browser's reader", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  // Two seconds of a tone, as a WAV.
  const samples = 16_000;
  const wav = Buffer.alloc(44 + samples);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8_000, 24);
  wav.writeUInt32LE(8_000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples, 40);
  for (let at = 0; at < samples; at += 1) wav[44 + at] = 128 + 60 * Math.sin(at / 3);
  // A phone's recording, by its name; this one has nothing to play in it.
  const empty = Buffer.concat([Buffer.from([0, 0, 0, 0x14]), Buffer.from("ftyp3gp4\0\0\0\0isom")]);
  for (const [name, body] of [
    ["tom.wav", wav],
    ["Gravação 1.m4a", empty],
    ["conta.pdf", Buffer.from("%PDF-1.4\n%%EOF\n")],
    ["dados.bin", Buffer.from([1, 2, 3])],
  ] as const) {
    await fetch(`${SITE}/${box}/${encodeURIComponent(name)}`, { method: "PUT", body });
  }
  await page.goto(`${SITE}/${box}`);
  const tile = (name: string) => page.locator("li").filter({ hasText: name });
  await expect(tile("tom.wav")).toHaveCSS("background-color", "rgb(246, 212, 107)");
  await expect(tile("dados.bin")).toHaveCSS("background-color", "rgb(168, 220, 181)");
  await expect(tile("conta.pdf")).toHaveCSS("background-color", "rgb(255, 176, 159)");
  await button(page, "Open tom.wav").click();
  const player = page.locator("dialog audio");
  await player.evaluate((audio: HTMLAudioElement) => audio.play());
  await expect
    .poll(() => player.evaluate((audio: HTMLAudioElement) => audio.currentTime))
    .toBeGreaterThan(0.2);
  await expect(page.locator("section[aria-label=Playing]")).toHaveCount(0);
  await shot(page, "audio");
  await button(page, "Close").click();
  // It plays on, with a bar to say so: the same sound, not another from its beginning.
  const bar = page.getByRole("region", { name: "Playing" });
  const sound = page.locator("audio");
  const at = () => sound.evaluate((audio: HTMLAudioElement) => audio.currentTime);
  const paused = () => sound.evaluate((audio: HTMLAudioElement) => audio.paused);
  await expect(bar).toBeVisible();
  expect(await paused()).toBe(false);
  expect(await at()).toBeGreaterThan(0.2);
  await shot(page, "audio-bar");
  await bar.getByRole("button", { name: "Pause" }).click();
  expect(await paused()).toBe(true);
  const stopped = await at();
  await bar.getByRole("button", { name: "Play", exact: true }).click();
  await bar.getByRole("button", { name: "tom.wav" }).click();
  await expect(player).toHaveCount(1);
  await expect(bar).toHaveCount(0);
  expect(await paused()).toBe(false);
  expect(await at()).toBeGreaterThanOrEqual(stopped);
  // Closed once it is paused, it is over; and so it is at its end.
  await player.evaluate((audio: HTMLAudioElement) => audio.pause());
  await button(page, "Close").click();
  await expect(sound).toHaveCount(0);
  await expect(bar).toHaveCount(0);
  await button(page, "Open tom.wav").click();
  await player.evaluate((audio: HTMLAudioElement) => audio.play());
  await button(page, "Close").click();
  await expect(bar).toBeVisible();
  await expect(bar).toHaveCount(0);
  await expect(sound).toHaveCount(0);
  await button(page, "Open Gravação 1.m4a").click();
  await expect(page.getByRole("alert")).toContainText("cannot play it");
  await button(page, "Close").click();
  await button(page, "Open conta.pdf").click();
  const open = page.getByRole("link", { name: "Open", exact: true });
  const address = (await open.getAttribute("href")) ?? "";
  expect(address).toMatch(/\/c$/);
  expect((await fetch(address)).headers.get("content-disposition")).toBe("inline");
  await expect(page.getByRole("link", { name: "Download" })).toHaveAttribute("href", /\/d$/);
  await expect(open).toHaveAttribute("target", "_blank");
  // Installed, it opens in the box's place, which Back brings back; other sites still leave it.
  await page.addInitScript(() => {
    const { matchMedia } = window;
    window.matchMedia = (query) =>
      matchMedia.call(window, query.includes("standalone") ? "all" : query);
  });
  await put(box, "https://example.com/");
  await page.goto(`${SITE}/${box}`);
  await button(page, "Open conta.pdf").click();
  expect(await open.getAttribute("target")).toBeNull();
  await button(page, "Close").click();
  await button(page, "More about https://example.com/").click();
  await expect(page.getByRole("link", { name: "Open the link" })).toHaveAttribute(
    "target",
    "_blank",
  );
});

for (const installed of [false, true]) {
  test(`${installed ? "installed" : "in a tab"}, a download leaves the box where it is`, async ({
    page,
    browserName,
  }) => {
    if (installed) {
      await page.addInitScript(() => {
        const { matchMedia } = window;
        window.matchMedia = (query) =>
          matchMedia.call(window, query.includes("standalone") ? "all" : query);
      });
    }
    const box = fresh();
    for (const [name, body] of [
      ["foto.png", png],
      ["dados.bin", Buffer.from([0, 1, 2, 255])],
    ] as const) {
      await fetch(`${SITE}/${box}`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream", Filename: name },
        body,
      });
    }
    // Playwright does not tell of Firefox's.
    const [socket] = await Promise.all([
      browserName === "firefox" ? null : page.waitForEvent("websocket"),
      page.goto(`${SITE}/${box}`),
    ]);
    let opened = 0;
    page.context().on("page", () => {
      opened += 1;
    });
    for (const name of ["foto.png", "dados.bin"]) {
      await button(page, `Open ${name}`).click();
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 5_000 }),
        page.getByRole("link", { name: "Download" }).click(),
      ]);
      expect(download.suggestedFilename()).toBe(name);
      await button(page, "Close").click();
    }
    expect(opened).toBe(0);
    // Not even on its way out, which would end the connection.
    if (socket) expect(socket.isClosed()).toBe(false);
    await expect(page).toHaveURL(`${SITE}/${box}`);
  });
}

test("the box's .json and .md open in its place", async ({ page }) => {
  const box = fresh();
  await put(box, "antes");
  for (const format of ["json", "md"]) {
    await page.goto(`${SITE}/${box}`);
    await page.locator(".formats a", { hasText: `.${format}` }).click();
    await expect(page).toHaveURL(`${SITE}/${box}.${format}`);
  }
  expect(page.context().pages()).toHaveLength(1);
});

test("installed, a page of the site takes the box's place, and Back brings it back live", async ({
  page,
  browserName,
}) => {
  await page.addInitScript(() => {
    const { matchMedia } = window;
    window.matchMedia = (query) =>
      matchMedia.call(window, query.includes("standalone") ? "all" : query);
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  const box = fresh();
  await put(box, "antes");
  if (browserName === "firefox") {
    // It keeps only a page that has no connection left. Playwright cannot see into a kept one:
    // the page itself says, to its box, that it was kept and got what came later.
    await page.addInitScript(() => {
      window.addEventListener("pageshow", ({ persisted }) => {
        if (!persisted) return;
        const look = setInterval(() => {
          if (!document.querySelector('[aria-label="Copy depois"]')) return;
          clearInterval(look);
          void fetch(`${window.location.pathname}`, { method: "POST", body: "chegou" });
        }, 50);
      });
    });
    await page.goto(`${SITE}/${box}`);
  } else {
    const [socket] = await Promise.all([
      page.waitForEvent("websocket"),
      page.goto(`${SITE}/${box}`),
    ]);
    // So it ends before the page goes.
    let ended = false;
    socket.on("close", () => {
      ended = true;
    });
    await page.route(`**/${box}.json`, (route) => {
      expect(ended).toBe(true);
      return route.continue();
    });
  }
  await expect(button(page, "Copy antes")).toBeVisible();
  await button(page, "Backup").click();
  await page.getByRole("link", { name: "Items as JSON" }).click();
  await expect(page).toHaveURL(`${SITE}/${box}.json`);
  // Not goBack(), which waits for the page to load: a kept one does not.
  await page.evaluate(() => window.history.back());
  if (browserName === "firefox") {
    await put(box, "depois");
    const texts = async () => (await itemsOf(box)).map(({ text }) => text);
    await expect.poll(texts).toEqual(["chegou", "depois", "antes"]);
    return;
  }
  await expect(button(page, "Copy antes")).toBeVisible();
  await put(box, "depois");
  await expect(button(page, "Copy depois")).toBeVisible();
});

test("dots, keys and a finger go from one picture to the next, in the wall's order", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  for (const name of ["one.png", "two.png", "three.png"]) {
    // The server keeps one of what is the same: each has bytes of its own.
    const body = Buffer.concat([png, Buffer.from(name)]);
    await fetch(`${SITE}/${box}/${name}`, { method: "PUT", body });
    await put(box, `a text after ${name}`);
  }
  await page.goto(`${SITE}/${box}`);
  const showing = (name: string) =>
    expect(page.getByRole("dialog").getByRole("img", { name })).toBeVisible();
  // On a phone the newest is last.
  await button(page, "Open one.png").click();
  await showing("one.png");
  const dots = page.getByRole("button", { name: /^\d of 3: / });
  await expect(dots).toHaveCount(3);
  await expect(dots.nth(0)).toHaveAttribute("aria-current", "true");
  await dots.nth(1).click();
  // Not even for a moment.
  await page.evaluate(() => {
    const seen = window as unknown as { flashed: boolean };
    const look = () => {
      for (const said of document.querySelectorAll("dialog [role=status]")) {
        if (Number(getComputedStyle(said).opacity) > 0) seen.flashed = true;
      }
      requestAnimationFrame(look);
    };
    look();
  });
  await showing("two.png");
  await page.keyboard.press("ArrowRight");
  await showing("three.png");
  await expect(dots.nth(2)).toHaveAttribute("aria-current", "true");
  await expect(dots.nth(1)).not.toHaveAttribute("aria-current", "true");
  await page.keyboard.press("ArrowRight");
  await showing("three.png");
  await shot(page, "media-dots");
  expect(await page.evaluate(() => (window as unknown as { flashed?: boolean }).flashed)).toBe(
    undefined,
  );

  const drag = (fromX: number, toX: number, toY = 300) =>
    swipe(page, { x: fromX, y: 300 }, { x: toX, y: toY });
  await drag(100, 300);
  await showing("two.png");
  await drag(300, 100);
  await showing("three.png");
  // Too short, past the last one, or downwards: it stays.
  await drag(100, 130);
  await drag(300, 100);
  await drag(100, 180, 600);
  await showing("three.png");

  // Nothing moves behind the menu, where arrows belong to the name being typed.
  await button(page, "More", true).click();
  await button(page, "Rename").click();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("dialog", { name: "three.png" }).last()).toBeVisible();
  await button(page, "Back", true).click();
  await showing("three.png");
  await button(page, "Close", true).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Alone, it has no dots.
  const alone = fresh();
  await fetch(`${SITE}/${alone}/one.png`, { method: "PUT", body: png });
  await page.goto(`${SITE}/${alone}`);
  await button(page, "Open one.png").click();
  await showing("one.png");
  await expect(page.getByRole("button", { name: /^\d of / })).toHaveCount(0);
});

/** The requests that send an item. */
const newItems = (address: URL) => /^\/box-[^/.]+$/.test(address.pathname);
/** Sends of this page wait until they are let go, one by one. */
const holdSends = async (page: Page) => {
  const waiting: (() => void)[] = [];
  await page.route(newItems, async (route) => {
    await new Promise<void>((go) => waiting.push(go));
    await route.continue();
  });
  return async () => {
    await expect.poll(() => waiting.length).toBeGreaterThan(0);
    waiting.shift()?.();
  };
};
const pictures = (...names: string[]) =>
  names.map((name, index) => ({
    name,
    mimeType: "image/png",
    buffer: Buffer.concat([png, Buffer.from([index + 40])]),
  }));

test("a send counts its text, goes on once the writer is closed, and the bar tells", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  const go = await holdSends(page);
  await page.getByLabel("Photo", { exact: true }).setInputFiles(pictures("a.png", "b.png"));
  await page.getByLabel("Text to send").fill("com texto");
  await button(page, "Send", true).click();
  await expect(button(page, "Sending 1 of 3")).toBeVisible();
  await button(page, "Close", true).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page, "Sending 1 of 3")).toBeVisible();
  await go();
  await expect(button(page, "Sending 2 of 3")).toBeVisible();
  await expect(page.getByText("Don't close this box")).toBeVisible();
  await shot(page, "sending-bar");
  // What is open when it ends stays open.
  await button(page, "Box", true).click();
  await go();
  await go();
  await expect.poll(async () => (await itemsOf(box)).length).toBe(3);
  await expect(page.getByRole("dialog")).toBeVisible();
  await button(page, "Close", true).click();
  await expect(button(page, "Sending")).toHaveCount(0);
  await button(page, "Write").click();
  await expect(page.getByLabel("Text to send")).toHaveValue("");
});

test("what is written during a send stays, and one that failed says so in the bar", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  const go = await holdSends(page);
  const field = page.getByLabel("Text to send");
  await button(page, "Write").click();
  await field.fill("primeiro");
  await button(page, "Send", true).click();
  await field.fill("segundo");
  await go();
  await expect(button(page, "Send", true)).toBeEnabled();
  await expect(field).toHaveValue("segundo");
  await page.unroute(newItems);
  await page.route(newItems, (route) => route.abort());
  await button(page, "Send", true).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await button(page, "Close", true).click();
  await button(page, "Not sent").click();
  await expect(field).toHaveValue("segundo");
  expect((await itemsOf(box)).map(({ text }) => text)).toEqual(["primeiro"]);
});

test("the writer says how much of the limit is taken, and does not send too much", async ({
  page,
}) => {
  await page.goto(`${SITE}/${fresh()}`);
  await button(page, "Write").click();
  const field = page.getByLabel("Text to send");
  await expect(page.getByText("0 B / 1 MB")).toBeVisible();
  const before = await field.boundingBox();
  await field.fill("é");
  await expect(page.getByText("2 B / 1 MB")).toBeVisible();
  // Its place was kept.
  expect(await field.boundingBox()).toEqual(before);
  await field.fill("é".repeat(100_000));
  await expect(page.getByText("200 kB / 1 MB")).toBeVisible();
  await field.fill("é".repeat(550_000));
  await expect(page.getByText("100 kB over 1 MB")).toBeVisible();
  await expect(button(page, "Send", true)).toBeDisabled();
});

test("holding an item chooses it, and all of them go at once", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  for (const text of ["um", "dois", "tres"]) await put(box, text);
  await page.goto(`${SITE}/${box}`);
  await button(page, "Copy dois").click({ delay: 700 });
  await expect(page.getByText("1 selected")).toBeVisible();
  await expect(page.getByText("Copied")).toHaveCount(0);
  await expect(button(page, "Select dois")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Select um").click();
  await shot(page, "selection");
  await button(page, "Select dois").click();
  await button(page, "Delete", true).click();
  await button(page, "Delete 1?").click();
  await expect(button(page, "Copy um")).toHaveCount(0);
  await expect(button(page, "Copy dois")).toBeVisible();
  // From the menu, for who does not hold.
  await button(page, "Box", true).click();
  await button(page, "Select items").click();
  await button(page, "Select all").click();
  await expect(page.getByText("2 selected")).toBeVisible();
  await button(page, "Delete", true).click();
  await button(page, "Delete 2?").click();
  await expect(page.getByText("An empty box.")).toBeVisible();
  expect(await itemsOf(box)).toEqual([]);
});

test("one tap lets go of the item that was held", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  for (const text of ["um", "dois"]) await put(box, text);
  await page.goto(`${SITE}/${box}`);
  // As a phone does: no click comes after a long touch.
  const touch = { pointerId: 7, isPrimary: true, pointerType: "touch" };
  await button(page, "Copy dois").dispatchEvent("pointerdown", touch);
  await expect(page.getByText("1 selected")).toBeVisible();
  await button(page, "Select dois").dispatchEvent("pointerup", touch);
  await button(page, "Select dois").click();
  await expect(page.getByText("0 selected")).toBeVisible();
  await expect(button(page, "Select dois")).toHaveAttribute("aria-pressed", "false");
});

test("what is done with the chosen fits a desktop's column", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const box = fresh();
  for (const text of ["um", "dois"]) await put(box, text);
  await page.goto(`${SITE}/${box}`);
  await button(page, "Select items").click();
  // Not all of them: "Select all" is short enough to leave some room beside it.
  await button(page, "Select um").click();
  await shot(page, "selection-desktop");
  const remove = button(page, "Delete", true);
  const whole = await remove.boundingBox();
  const icon = await remove.locator("svg").boundingBox();
  // Its icon is in it, with room before it.
  expect((icon?.x ?? 0) - (whole?.x ?? 0)).toBeGreaterThanOrEqual(20);
});

test("a phone's bars have the color of the theme, day and night, and on the next page", async ({
  page,
}) => {
  const bars = () => page.locator('meta[name="theme-color"]').getAttribute("content");
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`${SITE}/${fresh()}`);
  await expect.poll(bars).toBe("rgb(242, 240, 235)");
  await button(page, "Theme").click();
  await button(page, "Sakura").click();
  await expect.poll(bars).toBe("rgb(255, 255, 255)");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(bars).toBe("rgb(11, 17, 50)");
  await page.goto(`${SITE}/.protocol`);
  await expect.poll(bars).toBe("rgb(11, 17, 50)");
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
});

test("on a phone the name scrolls with the items; the documents have Koma by their title", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  const title = page.getByRole("heading", { level: 1 });
  // With few items, at the top.
  expect((await title.boundingBox())?.y).toBeLessThan(60);
  for (let index = 0; index < 18; index += 1) await put(box, `item ${index}`);
  await page.reload();
  await expect(title).not.toBeInViewport();
  await page.locator("main").evaluate((main) => main.scrollTo(0, -main.scrollHeight));
  await expect(title).toBeInViewport();
  await shot(page, "title-scrolled");
  await page.goto(`${SITE}/.clients`);
  const mark = await page.locator(".titled .mark").boundingBox();
  expect(mark?.x).toBeLessThan((await title.boundingBox())?.x ?? 0);
  await shot(page, "clients-phone");
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator(".titled .mark")).toBeHidden();
});

test("what is pressed stays under the finger when an item comes, and still answers", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const box = fresh();
  await put(box, "um");
  await page.goto(`${SITE}/${box}`);
  const more = button(page, "More about um");
  const place = await more.boundingBox();
  if (!place) throw new Error("It is not on the page.");
  await page.mouse.move(place.x + place.width / 2, place.y + place.height / 2);
  await page.mouse.down();
  await put(box, "dois");
  await expect(button(page, "Copy dois")).toBeAttached();
  // Longer than the way to its new place takes.
  await page.waitForTimeout(400);
  expect((await more.boundingBox())?.x).toBeCloseTo(place.x, 0);
  await page.mouse.up();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Edit" })).toBeVisible();
  await button(page, "Close", true).click();
  // Then it goes where it belongs.
  await expect.poll(async () => (await more.boundingBox())?.x).toBeGreaterThan(place.x + 100);
});

test("holding a card chooses it without the phone's own menu; a picture opened whole keeps it", async ({
  browser,
}) => {
  const phone = await browser.newContext({ viewport: PHONE, hasTouch: true });
  const page = await phone.newPage();
  const box = fresh();
  await fetch(`${SITE}/${box}`, {
    method: "POST",
    headers: { Filename: "praia.png" },
    body: new Uint8Array(png),
  });
  await page.goto(`${SITE}/${box}`);
  await expect(page.locator("li img")).toHaveCount(1);
  /** What a phone does to what is held: its menu comes a little after the choosing began. */
  const hold = (selector: string, pointerType: string) =>
    page.evaluate(
      async ([selector, pointerType]) => {
        const target = document.querySelector(selector as string) as Element;
        const { x, y, width, height } = target.getBoundingClientRect();
        const at = { clientX: x + width / 2, clientY: y + height / 2, bubbles: true };
        const pointer = { ...at, pointerId: 7, isPrimary: true, pointerType };
        target.dispatchEvent(new PointerEvent("pointerdown", pointer));
        await new Promise((resolve) => setTimeout(resolve, 520));
        const under = document.querySelector(selector as string) as Element;
        const menu = new MouseEvent("contextmenu", { ...at, cancelable: true });
        under.dispatchEvent(menu);
        under.dispatchEvent(new PointerEvent("pointercancel", pointer));
        return menu.defaultPrevented ? "none" : "its own";
      },
      [selector, pointerType],
    );
  expect(await hold("main li button", "touch")).toBe("none");
  await expect(page.getByText("1 selected")).toBeVisible();
  // While choosing, too.
  expect(await hold("main li button", "touch")).toBe("none");
  await button(page, "Cancel selection").click();
  await button(page, "Open praia.png").click();
  await expect(page.getByRole("dialog").getByRole("img")).toBeVisible();
  expect(await hold("dialog img", "touch")).toBe("its own");
  await button(page, "Close", true).click();
  // A mouse's right button.
  expect(await hold("main li button", "mouse")).toBe("its own");
  await phone.close();
});

test("installed, the page is as tall as the window: measured in Chrome, by the styles elsewhere", async ({
  page,
  browserName,
}) => {
  await page.addInitScript(() => {
    const { matchMedia } = window;
    window.matchMedia = (query) =>
      matchMedia.call(window, query.includes("standalone") ? "all" : query);
  });
  await page.setViewportSize(PHONE);
  await page.goto(`${SITE}/${fresh()}`);
  const measured = () =>
    page.evaluate(() => document.documentElement.style.getPropertyValue("--screen"));
  const chrome = browserName === "chromium";
  expect(await measured()).toBe(chrome ? "780px" : "");
  await page.setViewportSize({ width: 780, height: 390 });
  await expect.poll(measured).toBe(chrome ? "390px" : "");
  const styled = await page.evaluate(() =>
    [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .filter((rule) => rule instanceof CSSMediaRule && rule.conditionText.includes("standalone"))
      .flatMap((rule) => [...(rule as CSSMediaRule).cssRules])
      .map((rule) => (rule as CSSStyleRule).style?.getPropertyValue("--screen").trim())
      .find(Boolean),
  );
  expect(styled).toBe("100svh");
});

test("nothing invisible covers a button beside the one for files", async ({ page }) => {
  for (const viewport of [PHONE, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    await page.goto(`${SITE}/${fresh()}`);
    /** The buttons whose middle belongs to something else. */
    const covered = () =>
      page.evaluate(() => {
        const over = document.querySelector("dialog[open]") ?? document;
        return [...over.querySelectorAll<HTMLElement>("button, label, a")]
          .filter((one) => {
            const { x, y, width, height } = one.getBoundingClientRect();
            if (!width || y < 0 || y + height > window.innerHeight) return false;
            const top = document.elementFromPoint(x + width / 2, y + height / 2);
            return top?.closest("button, label, a") !== one;
          })
          .map((one) => one.textContent);
      });
    expect(await covered()).toEqual([]);
    await button(page, "Write").click();
    await page.getByLabel("Text to send").fill("x");
    await expect.poll(covered).toEqual([]);
  }
});
