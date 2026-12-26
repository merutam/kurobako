// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The app as the site's page of a box, plain and encrypted.
import { expect, type Page, test } from "@playwright/test";

const SITE = "http://127.0.0.1:33110";
const PHONE = { width: 390, height: 780 };
const SHOTS = process.env.SHOTS;
let boxes = 0;
const fresh = () => `box-${Date.now().toString(36)}-${boxes++}`;
const put = (box: string, data: string, headers: Record<string, string> = {}) =>
  fetch(`${SITE}/${box}/new`, {
    method: "POST",
    headers: { "Content-Type": "text/plain", ...headers },
    body: data,
  }).then((response) => response.json() as Promise<{ id: string }>);
const itemsOf = async (box: string) =>
  (await (await fetch(`${SITE}/${box}/ls`)).json()) as Record<string, unknown>[];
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
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: SITE });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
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
    await put(box, "select nome from pessoas", { "X-Text-Name": "text.sql" });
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
      if (name === "Access log") await expect(dialog.getByText("Mozilla").first()).toBeVisible();
      expect(await wide(), name).toEqual([]);
      await shot(page, `${device}-${name.replaceAll(" ", "-")}`);
      await button(page, "Back", true).click();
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

test("edits a text and its format; leaving asks; someone else's edit is kept", async ({ page }) => {
  const box = fresh();
  const { id } = await put(box, "select 1");
  await page.goto(`${SITE}/${box}`);
  await button(page, "More about select 1").click();
  await button(page, "Edit").click();
  await page.keyboard.type(" + 1");
  await shot(page, "edit");
  await page.keyboard.press("Escape");
  await expect(button(page, "Tap again to discard")).toBeVisible();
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
  expect(secret).toMatch(/^\w{4}(-\w{4}){3}$/);
  await expect(page.getByText("Strong name.")).toBeVisible();
  await shot(page, "another-encrypted");
  await button(page, "Open", true).click();
  await expect(page.getByRole("heading", { name: `/e#${secret}` })).toBeVisible();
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
  await button(page, "Copy link").click();
  const link = await clipboardOf(page);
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

test("a wrong or missing secret name asks for one", async ({ page }) => {
  await page.goto(`${SITE}/e`);
  await expect(page.getByLabel("Box name")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Encrypted" })).toBeChecked();
  await page.getByLabel("Box name").fill("com/barra");
  await button(page, "Open", true).click();
  await expect(page.getByRole("alert")).toContainText("cannot contain");
  await shot(page, "no-name");
});

test("a bundle sent before is still readable", async ({ page, request }) => {
  const { writeBundle } = await import("../../src/protocol/bundle.js");
  const box = fresh();
  const text = (path: string, contents: string) => ({
    path,
    type: "text/plain",
    text: true,
    bytes: new TextEncoder().encode(contents),
  });
  const bundle = writeBundle({
    main: "a.txt",
    entries: [text("a.txt", "primeiro"), text("b.txt", "segundo")],
  });
  await request.post(`${SITE}/${box}/new`, {
    headers: { "Content-Type": "application/octet-stream", "X-Filename": "junto.tar" },
    data: Buffer.from(bundle),
  });
  await page.goto(`${SITE}/${box}`);
  await button(page, "Open junto").click();
  await expect(page.getByText("primeiro")).toBeVisible();
  await expect(page.getByText("segundo")).toBeVisible();
});

test("highlight.js loads only once there is code to color", async ({ page }) => {
  const box = fresh();
  await put(box, "select 1", { "X-Text-Name": "text.sql" });
  const lazy: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/lazy-")) lazy.push(request.url());
  });
  await page.goto(`${SITE}/${box}`);
  await expect(button(page, "Copy select 1")).toBeVisible();
  expect(lazy).toEqual([]);
  await button(page, "More about select 1").click();
  await expect(page.locator(".hljs-keyword")).toHaveText("select");
});

test("what another app shares waits in the writer, and the theme is the site's", async ({
  page,
}) => {
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  const id = "0123456789abcdef0123456789abcdef";
  await page.evaluate(async (share) => {
    const cache = await caches.open("kurobako-shares");
    const details = { title: "", text: "olha isto", url: "https://a.test/", files: [] };
    await cache.put(`${location.origin}/k/share/${share}`, Response.json(details));
  }, id);
  await page.goto(`${SITE}/${box}?share=${id}`);
  await expect(page.getByLabel("Text to send")).toHaveValue("olha isto\n\nhttps://a.test/");
  await expect(page).toHaveURL(`${SITE}/${box}`);
  await button(page, "Cancel").click();
  await button(page, "Theme").click();
  await button(page, "Momiji").click();
  await button(page, "Dark").click();
  await page.goto(`${SITE}/k/clients`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-look", "momiji");
  await page.goto(`${SITE}/${box}`);
  await expect(page.locator("html")).toHaveAttribute("data-look", "momiji");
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
  await page.route(`${SITE}/${box}/${id}`, async (route) => {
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
  await expect(page.getByRole("heading", { name: /^\/e#/ })).toBeVisible();
});

test("a photo fills the screen and a video plays in it, on both kinds of screen", async ({
  page,
}) => {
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
    const film = page.locator("dialog video");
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

test("arrows, keys and a finger go from one picture to the next, in the wall's order", async ({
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
  await expect(button(page, "Previous", true)).toBeDisabled();
  await button(page, "Next", true).click();
  await showing("two.png");
  await page.keyboard.press("ArrowRight");
  await showing("three.png");
  await expect(button(page, "Next", true)).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await showing("three.png");
  await shot(page, "media-arrows");

  const touch = await page.context().newCDPSession(page);
  const swipe = async (fromX: number, toX: number, toY = 300) => {
    const at = (x: number, y: number) => ({ touchPoints: [{ x, y }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", ...at(fromX, 300) });
    for (let step = 1; step <= 5; step += 1) {
      const part = step / 5;
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        ...at(fromX + (toX - fromX) * part, 300 + (toY - 300) * part),
      });
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await swipe(100, 300);
  await showing("two.png");
  await swipe(300, 100);
  await showing("three.png");
  // Too short, past the last one, or downwards: it stays.
  await swipe(100, 130);
  await swipe(300, 100);
  await swipe(100, 180, 600);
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

  // Alone, it has no arrows.
  const alone = fresh();
  await fetch(`${SITE}/${alone}/one.png`, { method: "PUT", body: png });
  await page.goto(`${SITE}/${alone}`);
  await button(page, "Open one.png").click();
  await showing("one.png");
  await expect(button(page, "Next", true)).toHaveCount(0);
});
