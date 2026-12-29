import { expect, test } from "@playwright/test";
import { ACCESS_KEY, ADMIN_KEY, FORGETS, keepCookies, PRIVATE, SITE, shot } from "./shared";

test("a private site opens with its key, and leads where one was going", async ({
  page,
  browserName,
}) => {
  await keepCookies(page, browserName);
  await page.goto(`${PRIVATE}/casa`);
  await expect(page.getByRole("heading", { name: "Log in", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Kurobako" })).toBeVisible();
  // Nothing can be sent yet.
  await expect(page.getByRole("button", { name: "Paste" })).toHaveCount(0);
  await page.getByLabel("Key").fill("a wrong one, long enough");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("status")).toContainText("Wrong key.");
  await shot(page, "login-desktop");
  await page.setViewportSize({ width: 390, height: 780 });
  await shot(page, "login-phone");
  await page.getByLabel("Key").fill(ACCESS_KEY);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(`${PRIVATE}/casa`);
  await expect(page.getByRole("heading", { name: "/casa" })).toBeVisible();
});

test("the admin sees the boxes, and restores a backup dropped on its field", async ({
  page,
  browserName,
}) => {
  await keepCookies(page, browserName);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const box = `adm${Date.now()}`;
  await page.request.post(`${SITE}/${box}`, { data: "words" });
  const zip = await (await page.request.get(`${SITE}/${box}.zip`)).body();
  await page.goto(`${SITE}/.admin`);
  await shot(page, "admin-login");
  await page.getByLabel("Admin key").fill(ADMIN_KEY);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByLabel("Filter boxes").fill(box);
  await expect(page.locator("#namespaces tr")).toHaveCount(1);
  await expect(page.locator("#namespaces")).toContainText(`/${box}`);
  await page.locator("#restore-file").setInputFiles({
    name: "backup.zip",
    mimeType: "application/zip",
    buffer: zip,
  });
  await shot(page, "admin-desktop");
  await page
    .getByRole("button", { name: "Restore", exact: true })
    .and(page.locator("button"))
    .click();
  await expect(page.locator("#status")).toContainText("Restored");
  await page.setViewportSize({ width: 390, height: 780 });
  await shot(page, "admin-phone");
  const over = await page.locator("main").evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(over).toBe(0);
  // What is dropped on the field is the field's: the page does not send it to a box.
  const prevented = await page.locator("#restore-file").evaluate((node) => {
    const event = new DragEvent("drop", { bubbles: true, cancelable: true });
    node.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
  expect(errors).toEqual([]);
});

test("the admin's filter holds what was typed before the page's code came", async ({
  page,
  browserName,
}) => {
  await keepCookies(page, browserName);
  const box = `early${Date.now()}`;
  for (const name of [box, `${box}not`]) {
    await page.request.post(`${SITE}/${name}`, { data: "words" });
  }
  let come = () => {};
  const typed = new Promise<void>((resolve) => {
    come = resolve;
  });
  await page.goto(`${SITE}/.admin`);
  let held = 0;
  await page.route(/\/admin[^/]*\.js/, async (route) => {
    held += 1;
    await typed;
    await route.continue();
  });
  await page.getByLabel("Admin key").fill(ADMIN_KEY);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByLabel("Filter boxes").fill(`${box}not`);
  expect(held).toBe(1);
  come();
  await expect(page.locator("#namespaces tr")).toHaveCount(1);
  await expect(page.locator("#namespaces")).toContainText(`/${box}not`);
});

test("without HTTPS, the login says that it will not be kept", async ({ page }) => {
  const notice = page.getByText("your browser will not keep the login");
  for (const path of [`${PRIVATE}/casa`, `${SITE}/.admin`]) {
    await page.goto(path);
    await expect(notice).toBeHidden();
  }
  // As at an address of one's own network.
  await page.addInitScript(() =>
    Object.defineProperty(window, "isSecureContext", { get: () => false }),
  );
  for (const path of [`${PRIVATE}/casa`, `${SITE}/.admin`]) {
    await page.goto(path);
    await expect(notice).toBeVisible();
  }
});

test("the log of an encrypted box has its name and the way back", async ({ page }) => {
  const secret = `correct horse battery log ${Date.now()}`;
  const hash = `#${encodeURIComponent(secret)}`;
  await page.goto(`${SITE}/.e${hash}`);
  await page.getByRole("button", { name: "Access log" }).click();
  const log = await page.getByRole("link", { name: "Full log" }).getAttribute("href");
  await page.goto(log ?? "");
  const back = page.getByRole("link", { name: `/.e#${secret}` });
  await expect(back).toHaveAttribute("href", `/.e${hash}`);
  await back.click();
  await expect(page.getByRole("heading", { name: `/.e#${secret}` })).toBeVisible();
});

test("what another app shared waits for a box to be chosen", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", FORGETS);
  await page.goto(`${SITE}/.licenses`);
  await page.evaluate(async () => {
    const { serviceWorker } = navigator;
    await serviceWorker.register("/sw.js", { scope: "/" });
    await serviceWorker.ready;
    if (!serviceWorker.controller) {
      await new Promise((done) => serviceWorker.addEventListener("controllerchange", done));
    }
    const form = document.createElement("form");
    form.method = "post";
    form.action = "/.share";
    form.enctype = "multipart/form-data";
    form.innerHTML = '<input name="text" value="shared from an app">';
    document.body.append(form);
    form.submit();
  });
  await expect(page.locator("main")).toContainText("shared from an app");
  await shot(page, "share-desktop");
  const box = `shr${Date.now()}`;
  const main = page.locator("main");
  await main.getByLabel("Encrypted").uncheck();
  await main.getByLabel("Box name").fill(box);
  await main.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page).toHaveURL(`${SITE}/${box}`);
  await expect(page.getByRole("dialog").getByRole("textbox").first()).toHaveValue(
    "shared from an app",
  );
});

test("what was shared can be thrown away, and a text sent from its page asks for a box", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", FORGETS);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Chrome only writes down what the Content-Security-Policy blocks.
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) errors.push(message.text());
  });
  const id = "0123456789abcdef0123456789abcdef";
  await page.goto(`${SITE}/.share`);
  await expect(page.getByRole("alert")).toContainText("Nothing to share here");
  await page.evaluate(async (share) => {
    const cache = await caches.open("kurobako-shares");
    const details = { title: "", text: "olha isto", url: "", files: [] };
    await cache.put(`${location.origin}/.share/${share}`, Response.json(details));
  }, id);
  await page.goto(`${SITE}/.share?id=${id}`);
  await expect(page.locator("main")).toContainText("olha isto");
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("status")).toHaveText("Discarded.");
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Nothing to share here");

  const box = `shw${Date.now()}`;
  await page.getByRole("button", { name: "Write" }).click();
  const field = page.getByLabel("Text to send");
  await expect(field).toBeFocused();
  await field.fill("select 1 -- nota");
  await page.getByLabel("Format").selectOption("sql");
  await expect(page.locator("dialog .hljs-keyword")).toHaveText("select");
  // Closed, it keeps what was written.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Write" }).click();
  await expect(field).toHaveValue("select 1 -- nota");
  await page.keyboard.press("Control+Enter");
  const asked = page.getByRole("dialog", { name: "Send to which box?" });
  await asked.getByLabel("Encrypted").uncheck();
  await asked.getByLabel("Box name").fill(box);
  await asked.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(`${SITE}/${box}`);
  await expect(page.locator("main")).toContainText("select 1");
  expect(errors).toEqual([]);
});

test("every page leads to the same for a program", async ({ page }) => {
  const box = `formats-${Date.now().toString(36)}`;
  const data = { headers: { "Content-Type": "text/plain" }, data: "x" };
  await page.request.post(`${SITE}/${box}`, data);
  const share = (await (await page.request.post(`${SITE}/${box}/1/s`)).text()).trim();
  await page.request.post(`${SITE}/${box}`, { ...data, headers: { ...data.headers, Reads: "2" } });
  const shared = new URL(share).pathname;
  for (const viewport of [
    { width: 390, height: 780 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    for (const [path, ...formats] of [
      [`/${box}`, `/${box}.json`, `/${box}.md`],
      [shared, `${shared}.json`, `${shared}.md`],
      [`/${box}.log`, `/${box}.log.json`],
      ["/.protocol", "/.protocol.md"],
      ["/.clients", "/.clients.md"],
      ["/.licenses", "/.licenses.md"],
    ] as [string, ...string[]][]) {
      await page.goto(`${SITE}${path}`);
      const links = page.locator(".formats a");
      await expect(links, path).toHaveCount(formats.length);
      for (const [index, address] of formats.entries()) {
        await expect(links.nth(index)).toBeVisible();
        const href = String(await links.nth(index).getAttribute("href"));
        expect(new URL(href, SITE).pathname).toBe(address);
        expect((await page.request.get(new URL(href, SITE).href)).status(), address).toBe(200);
      }
      if (process.env.SHOTS) {
        const name = path.replace(box, "box").replace(shared, "shared").replace(/\W+/g, "");
        await page.screenshot({ path: `${process.env.SHOTS}/f-${viewport.width}-${name}.png` });
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(`${SITE}/${box}/1`);
  await expect(page.locator(".formats a")).toHaveText([".json"]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-390-limited.png` });
  await page.goto(`${SITE}/#about`);
  // Not ".json": it is what the server says of itself, not the page.
  await expect(page.locator(".formats a")).toHaveText(["server.json", "about.md"]);
  await expect(page.locator(".formats a").first()).toHaveAttribute("href", "/.well-known/kurobako");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-390-home.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator(".formats a").first()).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-1280-home.png` });
});

test("on a desktop, a page's title and its links are on the line of the side's name", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const box = `line-${Date.now().toString(36)}`;
  await page.request.post(`${SITE}/${box}`, {
    headers: { "Content-Type": "text/plain" },
    data: "x",
  });
  const share = (await (await page.request.post(`${SITE}/${box}/1/s`)).text()).trim();
  const middle = async (selector: string) => {
    const place = await page.locator(selector).first().boundingBox();
    return place ? place.y + place.height / 2 : Number.NaN;
  };
  for (const [path, ...parts] of [
    ["/#about", ".formats a"],
    [`/${box}`, "h1", ".formats a"],
    [new URL(share).pathname, "h1", ".formats a"],
    [`/${box}.log`, "h1", ".formats a"],
    ["/.protocol", "h1", ".formats a"],
    ["/.share", "h1"],
    ["/.admin", "h1"],
  ] as [string, ...string[]][]) {
    await page.goto(`${SITE}${path}`);
    await expect(page.locator(".side .mark"), path).toBeVisible();
    for (const part of parts) {
      await expect(page.locator(part).first(), path).toBeVisible();
      const off = Math.abs((await middle(part)) - (await middle(".side .mark")));
      expect(off, `${part} of ${path}`).toBeLessThanOrEqual(1);
    }
  }
});

test("on a phone, what one presses on a short page is by the thumb", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  const box = `low-${Date.now().toString(36)}`;
  await page.request.post(`${SITE}/${box}`, {
    headers: { "Content-Type": "text/plain", Reads: "3" },
    data: "x",
  });
  for (const [address, name] of [
    [`${SITE}/${box}/1`, "Open"],
    [`${SITE}/${box}/1`, "Download"],
    [`${SITE}/${box}/99`, "Open a box"],
    [`${PRIVATE}/`, "Log in"],
    [`${SITE}/.admin`, "Log in"],
  ] as const) {
    await page.goto(address);
    const action = page.locator("main").getByText(name, { exact: true }).last();
    expect((await action.boundingBox())?.y, address).toBeGreaterThan(500);
    expect((await page.locator("h1").boundingBox())?.y).toBeLessThan(60);
    if (process.env.SHOTS) {
      await page.screenshot({ path: `${process.env.SHOTS}/low-${name.replaceAll(" ", "-")}.png` });
    }
  }
});

test("the address of an item that opens once is a page, and only its button spends it", async ({
  page,
}) => {
  const box = `once-${Date.now().toString(36)}`;
  await page.request.post(`${SITE}/${box}`, {
    headers: { "Content-Type": "text/plain", Burn: "1" },
    data: "só uma vez",
  });
  await page.goto(`${SITE}/${box}/1`);
  await page.reload();
  await expect(page.getByText("It opens once, and is then deleted.")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/limited.png` });
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByText("só uma vez")).toBeVisible();
  expect((await page.request.get(`${SITE}/${box}/1`)).status()).toBe(404);
});
