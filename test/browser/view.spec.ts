import { expect, type Page, test } from "@playwright/test";
import { allowClipboard, encryptedLinks, SITE, shot } from "./shared";

/** Longer than what a list has whole. */
const LONG = "# Notes\n".repeat(10_000);

/** A view of a named text and a file, opened on its page. */
const openView = async (page: Page, text = "# Notes"): Promise<{ ns: string; viewUrl: string }> => {
  const ns = `csrc${Date.now()}-${process.env.TEST_PARALLEL_INDEX}`;
  await page.request.post(`${SITE}/${ns}`, {
    headers: { "Content-Type": "text/plain", "Text-Name": "notes.md" },
    data: text,
  });
  await page.request.put(`${SITE}/${ns}/data.bin`, {
    headers: { "Content-Type": "application/octet-stream" },
    data: Buffer.from("binary"),
  });
  const { items } = await (await page.request.get(`${SITE}/${ns}.views`)).json();
  const created = await (
    await page.request.post(`${SITE}/${ns}.views`, {
      headers: { "Content-Type": "application/json" },
      data: {
        viewId: "abcdefghijklmnopqrstuA",
        previousToken: null,
        entries: items.map((item: { id: string }) => ({ id: item.id })),
      },
    })
  ).json();
  await page.goto(created.url);
  await expect(page.locator("main li")).toHaveCount(2);
  return { ns, viewUrl: new URL(created.url).pathname };
};

const copyTo = async (page: Page, name: string, encrypted = false) => {
  await page.getByRole("button", { name: "Copy to a new box" }).click();
  const panel = page.getByRole("dialog", { name: "Copy to a new box" });
  await panel.getByLabel("Box name").fill(name);
  await panel.getByLabel("Encrypted").setChecked(encrypted);
  await panel.getByRole("button", { name: "Copy", exact: true }).click();
  return panel;
};

test("a view shows its box's items, for reading only", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openView(page);
  await expect(page.getByRole("heading", { name: "Shared view", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Paste|Files|Write|Access log)$/ })).toHaveCount(
    0,
  );
  await expect(page.getByRole("link", { name: "Items as JSON" })).toHaveAttribute(
    "href",
    /\/\.v\/[^/]+\.json$/,
  );
  await shot(page, "view-desktop");
  // Held, nothing is chosen: there is nothing to do with several.
  await page.locator("main").getByRole("button", { name: /^Copy/ }).first().click({ delay: 700 });
  await expect(page.getByText(/\d selected/)).toHaveCount(0);
  await page
    .getByRole("button", { name: "More about notes.md" })
    .or(page.getByRole("button", { name: "More about # Notes" }))
    .click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: /Delete|Edit/ })).toHaveCount(0);
  // Each has a link of its own.
  await sheet.getByRole("button", { name: /Share only this/ }).click();
  await expect(sheet).toContainText("/.i/");
  await sheet.getByRole("button", { name: "Close" }).click();
  // On a phone, the bar has its menu.
  await page.setViewportSize({ width: 390, height: 780 });
  await shot(page, "view-phone");
  await page.getByRole("button", { name: "Box", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("Copy to a new box")).toBeVisible();
  expect(errors).toEqual([]);
});

test("what is sent later shows when the view is looked at again", async ({ page, context }) => {
  await allowClipboard(context);
  const { ns } = await openView(page);
  await page.request.post(`${SITE}/${ns}`, {
    headers: { "Content-Type": "text/plain" },
    data: "sent later",
  });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("button", { name: "Copy sent later" })).toBeVisible();

  // A long one comes as its beginning, and is still copied whole.
  const long = "A long line, again and again. ".repeat(200).trim();
  await page.request.post(`${SITE}/${ns}`, {
    headers: { "Content-Type": "text/plain" },
    data: long,
  });
  const [listed] = await Promise.all([
    page.waitForResponse((response) => response.url().endsWith(".json?summary")),
    page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))),
  ]);
  expect(await listed.text()).not.toContain(long);
  await page.getByRole("button", { name: "Copy A long line" }).click();
  await expect(page.getByText("Copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(long);
});

test("an encrypted view opens by its whole link, and copies", async ({ page }) => {
  const { view } = await encryptedLinks(page, "sealed in a view");
  await page.goto(view);
  await expect(page.getByRole("button", { name: "Copy sealed in a view" })).toBeVisible();
  const destination = `cenc${Date.now()}`;
  await expect(await copyTo(page, destination)).toContainText("1 copied, 0 skipped");
  const [copy] = await (await page.request.get(`${SITE}/${destination}.json`)).json();
  expect(copy.text).toBe("sealed in a view");
  await page.goto("about:blank");
  await page.goto(view.replace(/#.*/, ""));
  await expect(page.getByRole("alert")).toContainText("the part after # is missing");
});

test("a view clones into a new plain namespace", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openView(page);
  const destination = `cdst${Date.now()}`;
  const panel = await copyTo(page, destination);
  await expect(panel).toContainText("Done: 2 copied, 0 skipped");
  const listed = await (await page.request.get(`${SITE}/${destination}.json`)).json();
  expect(
    listed.map((item: { name?: string; filename?: string }) => item.name ?? item.filename),
  ).toEqual(["data.bin", "notes.md"]);
  expect(errors).toEqual([]);
});

test("a view clones into a new encrypted namespace", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openView(page);
  const secret = `correct horse battery clone ${Date.now()}`;
  const panel = await copyTo(page, secret, true);
  await expect(panel).toContainText("Done: 2 copied, 0 skipped", {
    timeout: 15_000,
  });
  await panel.getByRole("button", { name: /^Open \/.e#/ }).click();
  await expect(page.getByRole("button", { name: "Copy # Notes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open data.bin" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a clone that fails part way says so and leaves what it copied", async ({ page }) => {
  await openView(page);
  const destination = `cpart${Date.now()}`;
  let sends = 0;
  // The second item's send fails, as a dropped connection would.
  await page.route(`**/${destination}`, (route) =>
    ++sends === 2 ? route.abort("failed") : route.continue(),
  );
  const panel = await copyTo(page, destination);
  await expect(panel).toContainText("Stopped: 1 copied, 0 skipped");
  const listed = await (await page.request.get(`${SITE}/${destination}.json`)).json();
  expect(listed).toHaveLength(1);
});

test("an item changed while it is copied is skipped, not copied half old", async ({ page }) => {
  const { ns, viewUrl } = await openView(page, LONG);
  const view = await (await page.request.get(`${SITE}${viewUrl}.json`)).json();
  const textEntry = view.find((entry: { kind: string }) => entry.kind === "text");
  const [source] = (await (await page.request.get(`${SITE}/${ns}.json`)).json()).filter(
    (item: { kind: string }) => item.kind === "text",
  );
  // The owner edits the text while the clone is reading it.
  await page.route(`**${viewUrl}/${textEntry.id}/c`, async (route) => {
    await page.request.post(`${SITE}/${ns}/${source.id}/e`, {
      headers: { "Content-Type": "text/plain", "If-Match": JSON.stringify(source.createdAt) },
      data: "# Notes, edited",
    });
    await route.continue();
  });
  const destination = `cchg${Date.now()}`;
  const panel = await copyTo(page, destination);
  await expect(panel).toContainText("Done: 1 copied, 1 skipped");
  const listed = await (await page.request.get(`${SITE}/${destination}.json`)).json();
  expect(listed.map((item: { filename?: string }) => item.filename)).toEqual(["data.bin"]);
});

const shareTab = async (page: Page, box: string) => {
  await page.goto(`${SITE}${box}`);
  await page.getByRole("button", { name: "Share this box" }).click();
  await page.getByRole("button", { name: "View only" }).or(page.getByText("View only")).click();
  return page.getByRole("dialog");
};

for (const kind of ["plain", "encrypted"] as const) {
  test(`a view-only link is there again the next time, and another freezes it (${kind})`, async ({
    page,
  }) => {
    const box =
      kind === "plain" ? `/again${Date.now()}` : `/.e#${encodeURIComponent(`again ${Date.now()}`)}`;
    const write = async (text: string) => {
      await page.goto(`${SITE}${box}`);
      await page.getByRole("button", { name: "Write" }).click();
      await page.getByLabel("Text to send").fill(text);
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await expect(page.getByRole("button", { name: `Copy ${text}` })).toBeVisible();
    };
    const linkOf = async (panel: ReturnType<Page["getByRole"]>) =>
      (await panel.getByText(/\/\.v\//).innerText()).trim();
    await write("um");
    let panel = await shareTab(page, box);
    await panel.getByRole("button", { name: "Make a view-only link" }).click();
    const first = await linkOf(panel);
    await expect(panel).toContainText("1 item, and what comes next.");

    await page.reload();
    panel = await shareTab(page, box);
    expect(await linkOf(panel)).toBe(first);
    await panel.getByRole("button", { name: "Make another link" }).click();
    await expect(panel.getByRole("heading", { name: "Other links" })).toBeVisible();
    const second = await linkOf(panel);
    expect(second).not.toBe(first);
    await shot(page, `share-views-${kind}`);

    await page.reload();
    await write("dois");
    await page.reload();
    panel = await shareTab(page, box);
    expect(await linkOf(panel)).toBe(second);
    await expect(panel).toContainText("2 items, and what comes next.");
    await panel.getByRole("button", { name: "1 item, frozen" }).click();
    expect(await linkOf(panel)).toBe(first);
    await expect(panel).toContainText("frozen: what came later is not there.");
    await expect(panel.getByRole("button", { name: "Make another link" })).toHaveCount(0);
    // Its items are as they were frozen.
    const frozen = await page.context().newPage();
    await frozen.goto(first);
    await expect(frozen.getByRole("button", { name: "Copy um" })).toBeVisible();
    await expect(frozen.getByRole("button", { name: "Copy dois" })).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("/.v/");
  });
}
