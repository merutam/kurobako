// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What goes wrong, or on, while a box is open: a lost connection, a page left in the background, a
// server that asks to wait, a device that keeps nothing.
import { expect, type Page, test, type WebSocketRoute } from "@playwright/test";
import { FORGETS, SITE } from "./shared";

let boxes = 0;
const fresh = () => `last-${Date.now().toString(36)}-${process.env.TEST_PARALLEL_INDEX}${boxes++}`;
const put = (box: string, text: string) =>
  fetch(`${SITE}/${box}`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: text,
  });
const button = (page: Page, name: string, exact = false) =>
  page.getByRole("button", { name, exact });
const tile = (page: Page, text: string) => expect(button(page, `Copy ${text}`)).toBeVisible();
/** Every live connection the page makes, to be cut or counted. */
const connections = async (page: Page) => {
  const all: { socket: WebSocketRoute; ended: boolean }[] = [];
  await page.routeWebSocket(/\.live$/, (socket) => {
    const one = { socket, ended: false };
    all.push(one);
    const server = socket.connectToServer();
    socket.onClose((code, reason) => {
      one.ended = true;
      void server.close({ code, reason });
    });
  });
  return all;
};

test("a lost connection is told, comes back by itself, and brings what came meanwhile", async ({
  page,
}) => {
  const box = fresh();
  await put(box, "antes");
  const all = await connections(page);
  await page.goto(`${SITE}/${box}`);
  await tile(page, "antes");
  await expect.poll(() => all.length).toBe(1);
  await all[0]?.socket.close({ code: 1001 });
  await expect(page.getByText("offline")).toBeVisible();
  await put(box, "enquanto caída");
  await expect.poll(() => all.length).toBe(2);
  await tile(page, "enquanto caída");
  await expect(page.getByText("offline")).toHaveCount(0);
  await put(box, "depois");
  await tile(page, "depois");
  expect(all.length).toBe(2);
});

test("a page left in the background ends its connection, and catches up once seen", async ({
  page,
}) => {
  await page.clock.install();
  const box = fresh();
  await put(box, "antes");
  const all = await connections(page);
  await page.goto(`${SITE}/${box}`);
  await tile(page, "antes");
  await expect.poll(() => all.length).toBe(1);
  const turn = (state: "hidden" | "visible") =>
    page.evaluate((state) => {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await turn("hidden");
  await page.clock.fastForward("10:00");
  await expect.poll(() => all[0]?.ended).toBe(true);
  // On purpose: nothing is wrong, and nothing is tried again.
  await expect(page.getByText("offline")).toHaveCount(0);
  await put(box, "enquanto longe");
  await page.clock.fastForward("10:00");
  expect(all.length).toBe(1);
  await turn("visible");
  await tile(page, "enquanto longe");
  expect(all.length).toBe(2);
});

test("a server that asks to wait is waited for, and nothing goes twice", async ({ page }) => {
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  let asked = 0;
  await page.route(`${SITE}/${box}`, (route) => {
    asked += 1;
    if (asked > 1) return route.continue();
    return route.fulfill({
      status: 429,
      headers: { "Retry-After": "1" },
      json: { error: "Too many sends." },
    });
  });
  await button(page, "Write", true).click();
  await page.getByLabel("Text to send").fill("com calma");
  await button(page, "Send", true).click();
  await expect(button(page, "Sending", true).last()).toBeVisible();
  await tile(page, "com calma");
  expect(asked).toBe(2);
  await expect(page.locator(".wall li")).toHaveCount(1);
});

test("a box's backup goes back into another, and a file that is not one is refused", async ({
  page,
}) => {
  const from = fresh();
  await put(from, "guardado um");
  await put(from, "guardado dois");
  const zip = Buffer.from(await (await fetch(`${SITE}/${from}.zip`)).arrayBuffer());
  await page.goto(`${SITE}/${fresh()}`);
  await button(page, "Backup, JSON").click();
  const panel = page.getByRole("dialog", { name: "Backup, JSON" });
  const field = panel.locator('input[type="file"]');
  await field.setInputFiles({
    name: "outra coisa.zip",
    mimeType: "application/zip",
    buffer: Buffer.from("not one"),
  });
  await expect(panel.getByRole("alert")).toBeVisible();
  await field.setInputFiles({ name: "casa.zip", mimeType: "application/zip", buffer: zip });
  await expect(panel.getByRole("status")).toContainText("2");
  await button(page, "Close", true).click();
  await tile(page, "guardado um");
  await tile(page, "guardado dois");
});

test("files dropped on the page are sent, and never open in its place", async ({ page }) => {
  const box = fresh();
  await page.goto(`${SITE}/${box}`);
  await expect(button(page, "Paste", true)).toBeEnabled();
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(["solto"], "solto.txt", { type: "text/plain" }));
    const event = new DragEvent("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
    if (document.body.dispatchEvent(event)) throw new Error("The browser would open it.");
  });
  const writer = page.getByRole("dialog");
  // A few files are looked at before they go.
  await expect(writer.or(button(page, "Open solto.txt")).first()).toBeVisible();
  if (await writer.isVisible()) await button(page, "Send", true).click();
  await expect(button(page, "Open solto.txt")).toBeVisible();
  await expect(page).toHaveURL(`${SITE}/${box}`);
});

test("a box can be followed on this device, and no longer", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", FORGETS);
  // No push service is reached: this browser's subscription is made up, and so is the answer.
  const publicKey = Buffer.from([4, ...Array(64).fill(7)]).toString("base64url");
  const endpoint = "https://fcm.googleapis.com/fcm/send/made-up";
  await page.addInitScript((endpoint) => {
    const made = (key: ArrayBuffer | null) => ({
      endpoint,
      options: { applicationServerKey: key },
      toJSON: () => ({ endpoint, keys: { p256dh: "p", auth: "a" } }),
      unsubscribe: async () => {
        localStorage.removeItem("made-up");
        return true;
      },
    });
    const has = () => localStorage.getItem("made-up") !== null;
    Object.assign(PushManager.prototype, {
      getSubscription: async () => (has() ? made(null) : null),
      subscribe: async ({ applicationServerKey }: { applicationServerKey: ArrayBuffer }) => {
        localStorage.setItem("made-up", "yes");
        return made(applicationServerKey);
      },
    });
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
    Notification.requestPermission = async () => "granted";
  }, endpoint);
  const box = fresh();
  await put(box, "antes");
  const asked: string[] = [];
  await page.route(`${SITE}/${box}`, async (route) => {
    // Its address also takes what is sent.
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const html = await response.text();
    expect(html).toContain('"push":null');
    const body = html.replace('"push":null', `"push":${JSON.stringify({ publicKey })}`);
    await route.fulfill({ response, body });
  });
  await page.route(`${SITE}/${box}.push*`, async (route) => {
    asked.push(new URL(route.request().url()).search);
    // Firefox does not tell Playwright what a request carries.
    if (browserName !== "firefox") {
      expect(route.request().postDataJSON()).toMatchObject({ endpoint });
    }
    await route.fulfill({ json: {} });
  });
  await page.goto(`${SITE}/${box}`);
  const row = button(page, "Notify this device");
  await expect(row).toContainText("off");
  await row.click();
  await expect(row).toContainText("on");
  await page.reload();
  await expect(row).toContainText("on");
  // It is not told of what it sends itself.
  const sent = page.waitForRequest(
    (request) => request.method() === "POST" && request.url() === `${SITE}/${box}`,
  );
  await button(page, "Write", true).click();
  await page.getByLabel("Text to send").fill("daqui");
  await button(page, "Send", true).click();
  expect((await sent).headers()["push-skip"]).toMatch(/^[\w-]{22}$/);
  await row.click();
  await expect(row).toContainText("off");
  expect(asked).toEqual(["", "?off"]);
});

test("a device that keeps nothing still opens, copies, sends and changes its theme", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get: () => {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  const box = fresh();
  await put(box, "antes");
  await page.goto(`${SITE}/${box}`);
  await tile(page, "antes");
  await button(page, "Theme").click();
  await button(page, "Momiji").click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "momiji");
  await button(page, "Close", true).click();
  await button(page, "Write", true).click();
  await page.getByLabel("Text to send").fill("sem guardar");
  await button(page, "Send", true).click();
  await tile(page, "sem guardar");
  expect(errors).toEqual([]);
});

/** Requests to this address wait until they are let go. */
const hold = async (page: Page, address: string | RegExp) => {
  let go = () => {};
  const held = new Promise<void>((resolve) => {
    go = resolve;
  });
  await page.route(address, async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  return () => go();
};
const cards = (page: Page) => page.locator("main ul[aria-hidden=true] li");
type Seen = { title?: string; cards: number; said?: string; windows: number; line: number };
/**
 * Presses it, and has the page write down what it shows until the next one comes: meanwhile
 * Playwright can ask it nothing, in Chrome.
 */
const press = (page: Page, name: string) =>
  page.evaluate((name) => {
    const look = () => {
      const seen = {
        title: [...document.querySelectorAll("h1")].find((one) => one.checkVisibility())
          ?.textContent,
        cards: document.querySelectorAll("main ul[aria-hidden=true] li").length,
        said: document.querySelector("main [role=status]")?.textContent,
        windows: document.querySelectorAll("dialog:not(.leaving)").length,
        line: document.querySelectorAll(".way-line").length,
      };
      sessionStorage.setItem("seen", JSON.stringify(seen));
    };
    sessionStorage.removeItem("seen");
    setInterval(look, 50);
    const all = [...document.querySelectorAll<HTMLElement>("#side a, .side a, button")];
    const one = all.filter(({ textContent }) => textContent === name).at(-1);
    setTimeout(() => one?.click());
  }, name);
/** What the page before this one showed last. */
const seenLast = (page: Page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem("seen") ?? "null") as Seen | null);

for (const [name, viewport] of [
  ["phone", { width: 390, height: 780 }],
  ["desktop", { width: 1280, height: 800 }],
] as const) {
  test(`on a ${name}, a box that takes long shows at once that it is on its way`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport,
      hasTouch: name === "phone",
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    const [here, there] = [fresh(), fresh()];
    await put(here, "aqui");
    await put(there, "do outro lado");
    // From a box, and from a page that is not one.
    for (const from of [`/${here}`, "/.licenses"]) {
      await page.goto(`${SITE}/${there}`);
      await page.goto(`${SITE}${from}`);
      const go = await hold(page, `${SITE}/${there}`);
      if (name === "phone") await button(page, "Box", true).click();
      await expect(button(page, `/${there}`, true)).toBeVisible();
      await press(page, `/${there}`);
      await new Promise((resolve) => setTimeout(resolve, 1_200));
      // What was open closed without calling the way off.
      go();
      await tile(page, "do outro lado");
      await expect(page).toHaveURL(`${SITE}/${there}`);
      await expect(cards(page)).toHaveCount(0);
      expect(await seenLast(page), from).toEqual({
        title: `/${there}`,
        cards: 6,
        said: `Opening /${there}`,
        windows: 0,
        line: 0,
      });
      await page.unroute(`${SITE}/${there}`);
    }
    await context.close();
  });
}

test("a document that takes long shows a line, and the page keeps its words", async ({ page }) => {
  await page.goto(`${SITE}/.licenses`);
  await expect(page.locator("#side").getByRole("link", { name: "Protocol" })).toBeVisible();
  const go = await hold(page, `${SITE}/.protocol`);
  await press(page, "Protocol");
  await new Promise((resolve) => setTimeout(resolve, 1_200));
  go();
  await expect(page.getByRole("heading", { name: "Protocol", level: 1 })).toBeVisible();
  expect(await seenLast(page)).toMatchObject({ title: "Licenses", cards: 0, line: 1 });
  // Another part of the page is here already.
  await page.locator(".toc a").last().dispatchEvent("click");
  await page.waitForTimeout(300);
  await expect(page.locator(".way-line")).toHaveCount(0);
});

test("an encrypted box shows its cards before its list, and its texts one by one", async ({
  browser,
}) => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  const box = `${SITE}/.e#${encodeURIComponent(`devagar ${fresh()}`)}`;
  await page.goto(box);
  for (const text of ["primeiro texto\ncom duas linhas", "segundo texto\ncom outra linha"]) {
    await button(page, "Write", true).click();
    await page.getByLabel("Text to send").fill(text);
    await button(page, "Send", true).click();
    await tile(page, text.split(" ")[0] ?? "");
  }
  const ids: string[] = [];
  page.on("request", (request) => {
    const id = /\/([a-z]{6})\/c$/.exec(request.url())?.[1];
    if (id) ids.push(id);
  });
  const list = await hold(page, /\/\.e\/[\w-]+\.json/);
  const [first, second] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  await page.route(/\/\.e\/[\w-]+\/[a-z]{6}\/c$/, async (route) => {
    await (ids.indexOf(route.request().url().split("/").at(-2) ?? "") === 0 ? first : second)
      .promise;
    await route.continue();
  });
  await page.reload();
  await expect(cards(page)).toHaveCount(6);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("/.e#devagar");
  list();
  // By their first words, until they are here.
  await expect(cards(page)).toHaveCount(0);
  await expect(page.locator("main li")).toHaveCount(2);
  await expect(page.getByText("linha")).toHaveCount(2);
  const lines = () =>
    page
      .locator("main li button:first-child")
      .evaluateAll((all) => all.filter((one) => one.textContent?.includes("\n")).length);
  expect(await lines()).toBe(0);
  first.resolve();
  await expect.poll(lines).toBe(1);
  second.resolve();
  await expect.poll(lines).toBe(2);
  await context.close();
});
