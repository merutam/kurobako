// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The home page and the documents, in the app's layout.
import { expect, type Page, test } from "@playwright/test";
import { asTouch, paste } from "./hands";
import { allowClipboard } from "./shared";

const SITE = "http://127.0.0.1:33110";
const PHONE = { width: 390, height: 780 };
const DESKTOP = { width: 1280, height: 800 };
let boxes = 0;
const fresh = () => `home-${Date.now().toString(36)}-${process.env.TEST_PARALLEL_INDEX}${boxes++}`;
const shot = async (page: Page, name: string) => {
  const { SHOTS } = process.env;
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const ready = (page: Page) => expect(button(page, "Paste")).toBeVisible();

test("the first visit is a box to use at once, named when something is sent", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.setViewportSize(PHONE);
  await page.goto(`${SITE}/`);
  await expect(page.getByRole("heading", { name: "Kurobako", level: 1 })).toBeVisible();
  await ready(page);
  await shot(page, "home-phone");
  await paste(page, "primeiro item");
  const ask = page.getByRole("dialog", { name: "Send to which box?" });
  await expect(ask).toBeVisible();
  await shot(page, "home-ask-phone");
  // Given up: what was pasted is not lost.
  await ask.getByRole("button", { name: "Close" }).click();
  await expect(page.getByLabel("Text to send")).toHaveValue("primeiro item");
  await button(page, "Send").click();
  const box = fresh();
  await ask.getByRole("checkbox", { name: "Encrypted" }).uncheck();
  await ask.getByLabel("Box name").fill(box);
  await ask.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(`${SITE}/${box}`);
  await expect(page.getByRole("button", { name: "Copy primeiro item" })).toBeVisible();

  // From then on, the site's address is that box. Firefox may say that the page it leaves was aborted.
  await page.goto(`${SITE}/`).catch(() => {});
  await expect(page).toHaveURL(`${SITE}/${box}`);
  await button(page, "Box").click();
  await page.getByRole("link", { name: "About", exact: true }).click();
  await expect(page).toHaveURL(`${SITE}/#about`);
  await ready(page);
  await paste(page, "segundo item");
  await ask.getByRole("button", { name: `/${box}`, exact: true }).click();
  await expect(page).toHaveURL(`${SITE}/${box}`);
  await expect(page.getByRole("button", { name: "Copy segundo item" })).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("without a service worker", () => {
  // What goes through it is out of the reach of page.route.
  test.use({ serviceWorkers: "block" });

  test("several files ask for a box once, and a refused send can go again", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`${SITE}/`);
    await ready(page);
    const box = fresh();
    await page.locator('#side input[type="file"]').setInputFiles(
      ["um.txt", "dois.txt"].map((name) => ({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(name),
      })),
    );
    await page.route(`${SITE}/${box}`, (route) => route.abort(), { times: 1 });
    const ask = page.getByRole("dialog", { name: "Send to which box?" });
    await button(page, "Send").click();
    await ask.getByRole("checkbox").uncheck();
    await ask.getByLabel("Box name").fill(box);
    await ask.getByRole("button", { name: "Send" }).click();
    // The box opens all the same, with what is left to send.
    await expect(page).toHaveURL(`${SITE}/${box}`);
    await expect(page.getByRole("alert")).toBeVisible();
    await button(page, "Send").click();
    await expect(page.getByRole("button", { name: "Open um.txt" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open dois.txt" })).toBeVisible();
  });
});

test("a page that was a box and came back becomes one again, and forward opens it", async ({
  page,
}) => {
  await asTouch(page);
  await page.setViewportSize(PHONE);
  await page.goto(`${SITE}/#about`);
  await ready(page);
  await page.evaluate(() => Object.assign(window, { stays: true }) && true);
  const stays = () => page.evaluate(() => "stays" in window);
  const box = fresh();
  const ask = page.getByRole("dialog", { name: "Send to which box?" });
  /** Each has a history entry while it is open. */
  const opensAndCloses = async () => {
    await button(page, "Box").click();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => history.state?.over ?? 0)).toBe(0);
  };
  await paste(page, "um");
  await ask.getByRole("checkbox", { name: "Encrypted" }).uncheck();
  await ask.getByLabel("Box name").fill(box);
  await ask.getByRole("button", { name: "Send" }).click();
  await expect(button(page, "Copy um")).toBeVisible();
  await opensAndCloses();
  await page.goBack();
  await expect(page).toHaveURL(`${SITE}/#about`);
  await opensAndCloses();

  await paste(page, "dois");
  await ask.getByRole("button", { name: `/${box}`, exact: true }).click();
  await expect(button(page, "Copy dois")).toBeVisible();
  await opensAndCloses();
  await expect(button(page, "Copy um")).toBeVisible();
  expect(await stays()).toBe(true);

  await page.goBack();
  await expect(page).toHaveURL(`${SITE}/#about`);
  await page.goForward();
  await expect(page).toHaveURL(`${SITE}/${box}`);
  await expect(button(page, "Copy dois")).toBeVisible();
});

for (const kind of ["plain", "encrypted"]) {
  for (const from of ["/#about", "/.protocol"]) {
    test(`a file of any size goes from ${from} to a box that opens first (${kind}), and Back comes back`, async ({
      page,
      browserName,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      if (browserName !== "firefox") await asTouch(page);
      await page.setViewportSize(PHONE);
      const name = fresh();
      const address = kind === "plain" ? `${SITE}/${name}` : `${SITE}/.e#${name}`;
      await page.goto(`${SITE}${from}`);
      await ready(page);
      const title = await page.title();
      const heading = await page.getByRole("heading", { level: 1 }).textContent();
      const stays = () => page.evaluate(() => Object.assign(window, { stays: true }) && true);
      await stays();
      await page
        .locator('#side input[type="file"]')
        .first()
        .setInputFiles({
          name: "grande.bin",
          mimeType: "application/octet-stream",
          buffer: Buffer.alloc(12_000_000, 7),
        });
      await button(page, "Send").click();
      await page.getByRole("checkbox", { name: "Encrypted" }).setChecked(kind !== "plain");
      await page.getByLabel("Box name").fill(name);
      await page
        .getByRole("dialog", { name: "Send to which box?" })
        .getByRole("button", { name: "Send" })
        .click();
      await expect(page).toHaveURL(address);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
      await expect(page).toHaveTitle(new RegExp(name));
      await expect(button(page, "Open grande.bin")).toHaveCount(1);
      expect(await page.evaluate(() => "stays" in window)).toBe(true);

      await page.goBack();
      await expect(page).toHaveURL(`${SITE}${from}`);
      await expect(page).toHaveTitle(title);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading ?? "");
      await ready(page);
      await page.goForward();
      await expect(page).toHaveURL(address);
      await expect(button(page, "Open grande.bin")).toHaveCount(1);
      await page.reload();
      await expect(button(page, "Open grande.bin")).toHaveCount(1);
      expect(errors).toEqual([]);
    });
  }
}

test("an encrypted box takes what home sends, and is not remembered unasked", async ({ page }) => {
  const sent: string[] = [];
  const stored: string[] = [];
  await page.exposeFunction("onStored", (value: string) => stored.push(value));
  await page.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      (window as unknown as { onStored: (value: string) => void }).onStored(`${key} ${value}`);
      real.call(this, key, value);
    };
  });
  page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
  await page.goto(`${SITE}/`);
  await ready(page);
  await paste(page, "um segredo");
  await button(page, "Random name").click();
  const secret = await page.getByLabel("Box name").inputValue();
  await button(page, "Send").click();
  await expect(page).toHaveURL(`${SITE}/.e#${secret}`);
  await expect(page.getByRole("button", { name: "Copy um segredo" })).toBeVisible();
  for (const request of sent) {
    expect(request.replace(/#.*? /, " ")).not.toContain(secret);
    expect(request).not.toContain("um segredo");
  }
  // Nor written on this device, which a browser may do with what waits there.
  for (const entry of stored) {
    expect(entry).not.toContain(secret);
    expect(entry).not.toContain("um segredo");
  }
  await page.goto(`${SITE}/`);
  await expect(page.getByRole("heading", { name: "Kurobako", level: 1 })).toBeVisible();
  await expect(page).toHaveURL(`${SITE}/`);
});

for (const kind of ["plain", "encrypted"]) {
  test(`the Paste button sends once to the ${kind} box chosen, and opens it`, async ({
    page,
    context,
  }) => {
    await allowClipboard(context);
    await page.setViewportSize(PHONE);
    // There, what closes steps back (lib/back.ts), which must not undo the way to the box.
    await asTouch(page);
    const name = fresh();
    const [title, address] =
      kind === "plain" ? [`/${name}`, `${SITE}/${name}`] : [`/.e#${name}`, `${SITE}/.e#${name}`];
    await page.goto(`${SITE}/.licenses`);
    await page.evaluate(
      ([url, title]) =>
        localStorage.setItem("kurobako-recent", JSON.stringify([{ url, title, kept: true }])),
      [address, title],
    );
    await page.goto(`${SITE}/#about`);
    await ready(page);
    await page.evaluate(() => navigator.clipboard.writeText("do botão"));
    const sends: string[] = [];
    const contents: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") sends.push(request.url());
      if (request.url().endsWith("/c")) contents.push(request.url());
    });
    await button(page, "Paste").click();
    await button(page, title).click();
    await expect(page).toHaveURL(address);
    await expect(button(page, "Copy do botão")).toHaveCount(1);
    expect(sends).toHaveLength(1);
    // What was just sent from here is not fetched back.
    await page.waitForTimeout(300);
    expect(contents).toEqual([]);
  });
}

test("an encrypted box is among one's boxes only once it is asked for", async ({ page }) => {
  const secret = `um segredo ${fresh()} é meu`;
  const encrypted = `${SITE}/.e#${encodeURIComponent(secret)}`;
  const plain = fresh();
  const stored = () => page.evaluate(() => JSON.stringify({ ...localStorage }));
  const remember = page.getByRole("button", { name: /^Remember on this device/ });
  const known = button(page, `/.e#${secret}`);
  await page.setViewportSize(DESKTOP);
  // As an older version kept them, unasked.
  await page.goto(`${SITE}/.licenses`);
  await page.evaluate(
    ([url, title]) => localStorage.setItem("kurobako-recent", JSON.stringify([{ url, title }])),
    [encrypted, `/.e#${secret}`],
  );
  await page.goto(encrypted);
  await expect(remember).toContainText("off");
  expect(await stored()).not.toContain(secret);

  await remember.click();
  await expect(remember).toContainText("on");
  await expect(page.getByText("anyone who uses this browser can open this box")).toBeVisible();
  await page.reload();
  await expect(remember).toContainText("on");

  // Many others do not push it out; a plain one is not offered this.
  for (const box of [...Array.from({ length: 8 }, fresh), plain]) {
    await page.goto(`${SITE}/${box}`);
    await expect(known).toBeVisible();
    await expect(remember).toHaveCount(0);
  }
  await known.click();
  await expect(page).toHaveURL(encrypted);
  await expect(remember).toContainText("on");
  // The last one opened, yet the home page goes to the last plain one.
  await page.goto(`${SITE}/`);
  await expect(page).toHaveURL(`${SITE}/${plain}`);

  await known.click();
  await remember.click();
  await expect(remember).toContainText("off");
  expect(await stored()).not.toContain(secret);
  await page.goto(`${SITE}/${plain}`);
  await expect(button(page, "Theme")).toBeVisible();
  await expect(known).toHaveCount(0);
});

test("a letter opens Write, the files or another box, and the buttons say which", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  // Listening from the start: the browser takes a while to begin telling.
  let choosers = 0;
  page.on("filechooser", () => choosers++);
  for (const path of ["/", `/${fresh()}`]) {
    await page.goto(`${SITE}${path}`);
    await ready(page);
    await expect(button(page, "Write").locator("[data-keys]")).toHaveAttribute("data-keys", "W");
    await expect(button(page, "Paste").locator("[data-keys]")).toHaveAttribute("data-keys", /V$/);
    await page.keyboard.press("w");
    const field = page.getByLabel("Text to send");
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("");
    // What one writes is only written.
    await page.keyboard.type("wf");
    await expect(field).toHaveValue("wf");
    await button(page, "Discard").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const before = choosers;
    await page.keyboard.press("f");
    await expect.poll(() => choosers).toBe(before + 1);
    await page.keyboard.press("o");
    await expect(page.getByLabel("Box name")).toBeFocused();
    await expect(page.getByLabel("Box name")).toHaveValue("");
    await button(page, "Close").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // The browser's own.
    await page.keyboard.press("Control+Shift+ArrowLeft");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("Encrypted is on at first, and then as it was the last time, on every page", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const encrypted = page.getByRole("checkbox", { name: "Encrypted" });
  const asks = async () => {
    await ready(page);
    await page.keyboard.press("o");
    await expect(encrypted).toBeVisible();
  };
  const opens = async (box: string) => {
    await page.getByLabel("Box name").fill(box);
    await page.keyboard.press("Enter");
  };
  const box = fresh();
  for (const path of ["/#about", `/${box}`]) {
    await page.goto(`${SITE}${path}`);
    await asks();
    await expect(encrypted).toBeChecked();
  }
  // Changed and given up: no box was opened so.
  await encrypted.uncheck();
  await button(page, "Close").click();
  await asks();
  await expect(encrypted).toBeChecked();

  const plain = fresh();
  await encrypted.uncheck();
  await opens(plain);
  await expect(page).toHaveURL(`${SITE}/${plain}`);
  await asks();
  await expect(encrypted).not.toBeChecked();
  await page.goto(`${SITE}/#about`);
  await asks();
  await expect(encrypted).not.toBeChecked();

  // The address of encrypted boxes, without a name.
  await page.goto(`${SITE}/.e`);
  await expect(encrypted).toBeChecked();
  await page.goto(`${SITE}/${plain}`);
  await asks();
  await expect(encrypted).not.toBeChecked();

  const secret = fresh();
  await encrypted.check();
  await opens(secret);
  await expect(page).toHaveURL(`${SITE}/.e#${secret}`);
  await asks();
  await expect(encrypted).toBeChecked();
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(secret);
});

test("every page's side says the version, in the link to the source", async ({ page }) => {
  for (const path of ["/.protocol", "/#about", `/${fresh()}`, "/.e#a secret name"]) {
    await page.goto(`${SITE}${path}`);
    const source = page.locator(".side").getByRole("link", { name: "Source" });
    await expect(source, path).toHaveText(/^Source v\d+\.\d+\.\d+\S*$/);
    await expect(source, path).toHaveAttribute("title", /^Version v\S+, /);
  }
});

test("home opens a box without sending, and has the app's themes", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto(`${SITE}/`);
  await ready(page);
  await shot(page, "home-desktop");
  await button(page, "Theme").click();
  await button(page, "Momiji").click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "momiji");
  await button(page, "Close").click();
  await button(page, "Open a box").click();
  const box = fresh();
  await page.getByRole("checkbox", { name: "Encrypted" }).uncheck();
  await page.getByLabel("Box name").fill(box);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${SITE}/${box}`);
});

test("home sends nobody to an address that is not a box of this site", async ({ page }) => {
  await page.goto(`${SITE}/.licenses`);
  for (const url of ["https://elsewhere.example/box", "javascript:alert(1)", `${SITE}/`, "?"]) {
    await page.evaluate((address) => {
      localStorage.setItem("kurobako-recent", JSON.stringify([{ url: address, title: "/x" }]));
    }, url);
    await page.goto(`${SITE}/`);
    await ready(page);
    await expect(page).toHaveURL(`${SITE}/`);
  }
});

test("a box, home and the documents have the same side, in the same place", async ({ page }) => {
  const box = fresh();
  const sent = await page.request.post(`${SITE}/${box}`, { data: "words" });
  const { id } = await sent.json();
  const link = (await (await page.request.post(`${SITE}/${box}/${id}/s`)).text()).trim();
  const item = new URL(link).pathname;
  await page.goto(`${SITE}/${box}`);
  const seen = new Map<string, string>();
  for (const width of [900, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const places = [];
    const documents = ["/.clients", "/.protocol", "/.licenses"];
    const others = [`/${box}/log`, item, "/.admin", "/.share", "/a/b/c/d"];
    for (const path of [`/${box}`, "/#about", ...documents, ...others]) {
      await page.goto(`${SITE}${path}`);
      const side = page.locator(".side");
      for (const name of ["Paste", "Files", "Write", "Theme", "Open a box"]) {
        await expect(side.getByRole("button", { name, exact: true })).toBeVisible();
      }
      await expect(side.getByRole("link", { name: "Kurobako" })).toBeVisible();
      const links = side.getByRole("navigation", { name: "Site" }).getByRole("link");
      await expect(links).toHaveText(["About", "Clients", "Protocol", "Licenses", /^Source v\d/]);
      await expect(side.locator("a[aria-current]")).toHaveCount(
        path === "/#about" || documents.includes(path) ? 1 : 0,
      );
      const brand = await side.getByRole("link", { name: "Kurobako" }).boundingBox();
      const paste = await side.getByRole("button", { name: "Paste", exact: true }).boundingBox();
      // The same words are the same size on every page.
      const words = side.locator("button, a, h3");
      const fonts = await words.evaluateAll((all) =>
        all
          .filter((node) => !node.hasAttribute("aria-current"))
          .map((node) => {
            const { fontFamily, fontSize, fontWeight, marginTop } = getComputedStyle(node);
            return `${node.textContent} ${fontFamily} ${fontSize} ${fontWeight} ${marginTop}`;
          })
          .filter((text) => /^(Theme|Open a box|Your boxes|Source|Kurobako)/.test(text)),
      );
      for (const font of fonts) {
        const name = font.split(' "')[0] ?? "";
        expect(seen.get(name) ?? font, path).toBe(font);
        seen.set(name, font);
      }
      const title = page.locator("h1");
      expect(
        await title.evaluate((node) => {
          const { fontFamily, fontSize, fontWeight } = getComputedStyle(node);
          return `${fontFamily.split(",")[0]?.replaceAll('"', "")} ${fontSize} ${fontWeight}`;
        }),
        path,
      ).toBe("Zen Maru Gothic 30px 700");
      const shell = await page.locator(".shell").boundingBox();
      places.push(JSON.stringify([brand, paste, shell?.x, shell?.width]));
      expect(shell?.width).toBeLessThanOrEqual(1280);
      await shot(page, `side-${width}-${path.replace(/\W+/g, "") || "home"}`);
    }
    expect(new Set(places).size, `${width}`).toBe(1);
  }
});

test("a document has the app's bar and menu on a phone, and can send", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto(`${SITE}/.protocol`);
  await ready(page);
  expect((await button(page, "Paste").boundingBox())?.y).toBeGreaterThan(PHONE.height - 110);
  await shot(page, "protocol-phone");
  await button(page, "Box").click();
  await shot(page, "menu-phone");
  await page.getByRole("dialog").getByRole("link", { name: "Clients" }).click();
  await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
  await expect(button(page, "Paste")).toBeEnabled();
  await paste(page, "da documentação");
  await page.getByRole("checkbox", { name: "Encrypted" }).uncheck();
  const box = fresh();
  await page.getByLabel("Box name").fill(box);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(`${SITE}/${box}`);
  await expect(page.getByRole("button", { name: "Copy da documentação" })).toBeVisible();
});

test("a row picked by mouse has no ring after its panel; by keyboard, one of its own", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto(`${SITE}/`);
  await ready(page);
  const theme = button(page, "Theme");
  const ring = () => theme.evaluate((node) => getComputedStyle(node).outlineStyle);
  await theme.click();
  await button(page, "Close").click();
  expect(await ring()).toBe("none");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(theme).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  expect(await ring()).toBe("solid");
  expect(await theme.evaluate((node) => getComputedStyle(node).outlineOffset)).toBe("-2px");
});

test("what is on the page says where one is, and takes one there", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto(`${SITE}/.protocol`);
  const toc = page.getByRole("navigation", { name: "On this page" });
  for (const name of ["Sending", "Backups", "Encrypted links"]) {
    const link = toc.getByRole("link", { name, exact: true });
    await link.click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeInViewport();
    await expect(link).toHaveAttribute("aria-current", "true");
    await expect(toc.locator("[aria-current]")).toHaveCount(1);
  }
  await shot(page, "protocol-toc");
  // A title right above another, and those too near the end to reach the top.
  await page.goto(`${SITE}/.clients`);
  await expect(toc.getByRole("link", { name: "Namespaces", exact: true })).toHaveAttribute(
    "aria-current",
    "true",
  );
  for (const link of await toc.getByRole("link").all()) {
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "true");
  }
});

test("a section's link leaves its title in sight", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto(`${SITE}/.clients`);
  await page.locator(".page-parts a").last().click();
  await expect(page.locator(".prose h2").last()).toBeInViewport();
});
