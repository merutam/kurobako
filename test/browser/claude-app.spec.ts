// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The app inside Claude (dist-claude), over the test server's own connector (/k/mcp).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

const PAGE = "https://artifact.test/";
const DIST = join(process.cwd(), "dist-claude");
const TYPES: Record<string, string> = { html: "text/html", js: "text/javascript", css: "text/css" };
const SERVER = "http://127.0.0.1:33110";
/** Pages open only https links. */
const SHOWN = "https://kurobako.test";
const PHONE = { width: 390, height: 780 };
const DESKTOP = { width: 1200, height: 800 };

const connector = async (name: string, args: object) => {
  const response = await fetch(`${SERVER}/k/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const { result } = JSON.parse((await response.text()).replaceAll(SERVER, SHOWN));
  return result;
};
type Args = { box: string; [name: string]: unknown };
const put = async (tool: string, args: Args) =>
  (await connector(tool, args)).structuredContent.item as { id: string };
const itemsOf = async (box: string) =>
  (await connector("list_items", { box })).structuredContent.items as Record<string, unknown>[];
let boxes = 0;
const fresh = () => `app-${Date.now().toString(36)}-${boxes++}`;

type Setup = {
  box?: string;
  known?: string[];
  /** Every call fails with this code. */
  fail?: string;
  clipboard?: boolean;
  /** A server from before files, links and the log. */
  old?: boolean;
  onCall?: (call: string) => void;
};
type Fake = { fail?: string; copied: string[]; kept?: () => unknown };

const open = async (page: Page, { box, known, onCall, ...setup }: Setup = {}) => {
  // Its typeface comes from the network: a test must not wait for it.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  await page.route(`${PAGE}**`, async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1) || "index.html";
    await route.fulfill({
      body: await readFile(join(DIST, path)),
      contentType: TYPES[path.split(".").pop() ?? ""],
    });
  });
  await page.exposeFunction("connector", (tool: string, input: object) => {
    onCall?.(`${tool} ${JSON.stringify(input)}`);
    return connector(tool, input);
  });
  await page.addInitScript(
    ({ boxes, fail, clipboard = false, old = false }) => {
      if (!localStorage.getItem("kurobako-boxes"))
        localStorage.setItem("kurobako-boxes", JSON.stringify(boxes));
      const state: Fake = { fail, copied: [] };
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => void state.copied.push(text),
          readText: async () => {
            // As inside Claude, unless the test says otherwise.
            if (!clipboard) throw new DOMException("Blocked", "NotAllowedError");
            return "from the clipboard";
          },
        },
      });
      type Result = { isError?: boolean; structuredContent?: object; content?: { text: string }[] };
      const { connector } = window as unknown as {
        connector: (tool: string, input: object) => Promise<Result>;
      };
      const callTool = async (_: string, tool: string, input: object) => {
        if (state.fail) throw { code: state.fail, message: "" };
        const result = await connector(tool, input);
        if (result.isError) throw { code: "tool_error", message: result.content?.[0]?.text };
        const payload = { ...result.structuredContent } as { limits?: object };
        if (old) delete payload.limits;
        return { payload, content: result.content };
      };
      Object.assign(window, {
        fake: state,
        claude: {
          hot: {
            snapshot: (take: () => unknown) => {
              state.kept = take;
            },
          },
          use: async () => ({
            callTool,
            watchTool: (
              server: string,
              tool: string,
              input: object,
              on: (event: object) => void,
            ) => {
              callTool(server, tool, input).then(
                (result) => on({ type: "data", result }),
                (error) => on({ type: "error", error }),
              );
              return () => {};
            },
            invalidate: async () => {},
          }),
        },
      });
    },
    { boxes: known ?? (box ? [box, "trabalho"] : []), ...setup },
  );
  await page.goto(PAGE);
};

const copied = (page: Page) =>
  page.evaluate(() => (window as unknown as { fake: Fake }).fake.copied);
const setFail = (page: Page, code?: string) =>
  page.evaluate((fail) => {
    (window as unknown as { fake: Fake }).fake.fail = fail;
  }, code);
const paste = (page: Page, text: string) =>
  page.evaluate((contents) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", contents);
    (document.activeElement ?? document.body).dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
    );
  }, text);
const button = (page: Page, name: string, exact = false) =>
  page.getByRole("button", { name, exact });
/** Noise does not compress: a photo of real weight. */
const photo = async (page: Page, side: number) => {
  const base64 = await page.evaluate((size) => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d") as CanvasRenderingContext2D;
    const image = context.createImageData(size, size);
    for (let i = 0; i < image.data.length; i++)
      image.data[i] = i % 4 === 3 ? 255 : (i * 7919) % 251;
    context.putImageData(image, 0, 0);
    return canvas.toDataURL("image/jpeg", 1).split(",")[1] as string;
  }, side);
  return Buffer.from(base64, "base64");
};
const attach = async (
  page: Page,
  name: string,
  files: Parameters<ReturnType<Page["locator"]>["setInputFiles"]>[0],
) => page.getByLabel(name, { exact: true }).setInputFiles(files);

for (const [device, viewport] of [
  ["phone", PHONE],
  ["desktop", DESKTOP],
] as const) {
  test.describe(`on a ${device}`, () => {
    test.use({ viewport });

    test("a tap copies a text, and nothing is wider than the screen", async ({ page }) => {
      const box = fresh();
      await put("send_text", { box, text: "x".repeat(3_000), name: "text.sql" });
      await put("send_text", { box, text: "wifi: girassol-42" });
      await open(page, { box });
      await expect(page.getByRole("heading", { name: `/${box}` })).toBeVisible();
      await button(page, "Copy wifi").click();
      await expect(page.getByText("Copied")).toBeVisible();
      expect(await copied(page)).toEqual(["wifi: girassol-42"]);
      await expect(page.getByText("Copied")).toBeHidden();
      const menu = device === "phone" ? "Box" : "Open a box";
      for (const name of ["More about wifi", "More about xxx", menu, "Write"]) {
        await button(page, name).click();
        expect(
          await page.evaluate(() =>
            [document.documentElement, ...document.querySelectorAll("dialog, dialog *")]
              .filter((node) => node.scrollWidth > window.innerWidth)
              .map((node) => node.className),
          ),
          name,
        ).toEqual([]);
        await page.keyboard.press("Escape");
      }
    });

    test("writes with a format, an expiry and one read", async ({ page }) => {
      const box = fresh();
      await open(page, { box });
      await expect(page.getByText("An empty box.")).toBeVisible();
      await button(page, "Write").click();
      // At once, as someone fast would.
      await page.keyboard.type("select 1");
      await page.getByLabel("Format").selectOption("SQL");
      await page.getByLabel("Expires after").selectOption({ index: 1 });
      await button(page, "Send", true).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(button(page, "Copy select 1")).toBeVisible();
      const [item] = await itemsOf(box);
      expect(item?.name).toBe("text.sql");
      expect(item?.expiresAt).toBeTruthy();
      await button(page, "More about select 1").click();
      await expect(page.locator(".hljs-keyword")).toHaveText("select");
      await page.keyboard.press("Escape");

      await button(page, "Write").click();
      await page.keyboard.type("segredo");
      await page.getByLabel("Delete after first open").check();
      await button(page, "Send", true).click();
      await button(page, "Open Opens once").click();
      await expect(page.getByText("Opening it uses it up")).toBeVisible();
      expect((await itemsOf(box))[0]?.burn).toBe(true);
    });
  });
}

test.describe("on a phone", () => {
  test.use({ viewport: PHONE });

  test("every action is in the thumb's reach, and the newest item too", async ({ page }) => {
    const box = fresh();
    for (let i = 1; i <= 9; i++) await put("send_text", { box, text: `texto ${i}` });
    await open(page, { box });
    const reach = PHONE.height / 2;
    const top = async (name: string) => (await button(page, name).boundingBox())?.y ?? 0;
    for (const name of ["Copy texto 9", "Box", "Write", "Paste"]) {
      expect(await top(name), name).toBeGreaterThan(reach);
    }
    await button(page, "Box").click();
    expect(await top("Close")).toBeGreaterThan(reach);
    // What only Claude has is together, above Theme: the rest is in the site's order.
    const menu = page.getByRole("dialog").locator("button, a");
    expect((await menu.allInnerTexts()).slice(0, 7)).toEqual([
      expect.stringContaining("Share this box"),
      "Access log",
      "Send settings",
      "Backup, JSON",
      "Refresh",
      "Open on the site",
      "Theme",
    ]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/claude-menu.png` });
    for (const [name, back] of [
      ["Share this box", "Back"],
      ["Access log", "Back"],
      ["Send settings", "Back"],
      ["Theme", "Back"],
    ] as const) {
      await button(page, name).click();
      expect(await top(back), name).toBeGreaterThan(reach);
      await button(page, back).click();
    }
  });

  test("sends photos, smaller when they must be, and shows them", async ({ page }) => {
    const box = fresh();
    await open(page, { box });
    await expect(page.getByText("An empty box.")).toBeVisible();
    const large = await photo(page, 1_800);
    expect(large.byteLength).toBeGreaterThan(1_000_000);
    await attach(page, "Photo", [
      { name: "praia.jpg", mimeType: "image/jpeg", buffer: large },
      { name: "sol.jpg", mimeType: "image/jpeg", buffer: await photo(page, 200) },
    ]);
    await expect(page.getByRole("img", { name: "praia.jpg" })).toBeVisible();
    await button(page, "Send", true).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const items = await itemsOf(box);
    expect(items.map(({ filename }) => filename)).toEqual(["sol.jpg", "praia.jpg"]);
    expect(items[1]?.size).toBeLessThanOrEqual(1_000_000);
    await expect(page.locator("li img")).toHaveCount(2);
    await button(page, "Open sol.jpg").click();
    const shown = page.getByRole("img", { name: "sol.jpg" });
    await expect(shown).toBeVisible();
    expect(await shown.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(200);
    await expect(page.getByRole("link", { name: "Download" })).toHaveAttribute(
      "href",
      `${SHOWN}/${box}/${items[0]?.id}/d`,
    );
  });

  test("what does not fit stays in the writer; what went is not sent twice", async ({ page }) => {
    const box = fresh();
    await open(page, { box });
    await button(page, "Write").click();
    await attach(page, "File", [
      { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("pequeno") },
      { name: "b.bin", mimeType: "application/zip", buffer: Buffer.alloc(1_100_000, 7) },
    ]);
    await button(page, "Send", true).click();
    await expect(page.getByRole("alert")).toContainText("b.bin is larger than");
    await expect(button(page, "Remove a.txt")).toHaveCount(0);
    await button(page, "Remove b.bin").click();
    await button(page, "Cancel").click();
    expect(await itemsOf(box)).toHaveLength(1);
  });

  test("copies a long text whole, shares it and deletes it", async ({ page }) => {
    const box = fresh();
    const text = "Um texto muito longo. ".repeat(400);
    await put("send_text", { box, text });
    await open(page, { box });
    // Its own start, which the server names it by, has no extension.
    await expect(page.getByRole("listitem")).toHaveText(/(now|\d+ s)$/);
    await button(page, "Open Um texto").click();
    await button(page, "Copy", true).click();
    expect(await copied(page)).toEqual([text]);
    await button(page, "Share only this").click();
    await expect(page.getByRole("img", { name: "QR code of the link" })).toBeVisible();
    await button(page, "Copy link").click();
    const link = (await copied(page))[1] as string;
    expect(link).toContain(`${SHOWN}/i/`);
    expect(await (await fetch(`${link.replace(SHOWN, SERVER)}/c`)).text()).toBe(text);
    await button(page, "Delete").click();
    expect(await itemsOf(box)).toHaveLength(1);
    await button(page, "Tap again to delete it for everyone").click();
    await expect(page.getByText("An empty box.")).toBeVisible();
    expect(await itemsOf(box)).toEqual([]);
  });

  test("shares the box, for sending or for reading only", async ({ page }) => {
    const box = fresh();
    await put("send_text", { box, text: "para todos" });
    await open(page, { box });
    await button(page, "Box").click();
    await button(page, "Share this box").click();
    await expect(page.getByText(`${SHOWN}/${box}`, { exact: true })).toBeVisible();
    await button(page, "View only").click();
    await button(page, "Make a view-only link").click();
    await button(page, "Copy link").click();
    const [link] = await copied(page);
    const seen = await fetch(`${link?.replace(SHOWN, SERVER)}/ls`);
    expect(((await seen.json()) as { text: string }[])[0]?.text).toBe("para todos");
  });

  test("shows the access log", async ({ page }) => {
    const box = fresh();
    await put("send_text", { box, text: "x" });
    await open(page, { box });
    await button(page, "Box").click();
    await button(page, "Access log").click();
    await expect(page.getByRole("dialog").getByText(/\d+ requests?/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Full log" })).toHaveAttribute(
      "href",
      `${SHOWN}/${box}/log`,
    );
  });

  test("a box's send settings hold for Paste too, and a theme stays", async ({ page }) => {
    const box = fresh();
    await open(page, { box, clipboard: true });
    await button(page, "Box").click();
    await button(page, "Send settings").click();
    await page.getByLabel("Format").selectOption("Markdown");
    await button(page, "Back", true).click();
    await button(page, "Theme").click();
    await button(page, "Momiji").click();
    await button(page, "Dark").click();
    const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(await ground()).toBe("rgb(29, 18, 22)");
    await page.reload();
    expect(await ground()).toBe("rgb(29, 18, 22)");
    await button(page, "Paste").click();
    await expect(button(page, "Copy from the clipboard")).toBeVisible();
    expect((await itemsOf(box))[0]?.name).toBe("text.md");
  });

  test("an older server still lists and takes texts, and the rest says why not", async ({
    page,
  }) => {
    const box = fresh();
    await put("send_text", { box, text: "antigo" });
    await open(page, { box, old: true });
    await expect(button(page, "Copy antigo")).toBeVisible();
    await expect(page.getByLabel("Photo")).toBeDisabled();
    await button(page, "Write").click();
    await expect(page.getByLabel("Format")).toHaveCount(0);
    await page.keyboard.type("novo");
    await button(page, "Send", true).click();
    await expect(button(page, "Copy novo")).toBeVisible();
    await button(page, "Box").click();
    await expect(button(page, "Access log")).toBeDisabled();
    await expect(page.getByText("works once this Kurobako server")).toBeVisible();
  });
});

test("Paste asks for the paste where the clipboard is closed, and sends it at once", async ({
  page,
}) => {
  await open(page, { box: fresh() });
  await button(page, "Paste").click();
  await expect(page.getByPlaceholder("Hold here, then tap Paste")).toBeFocused();
  await paste(page, "colado");
  await expect(button(page, "Copy colado")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a paste anywhere sends; one that fails waits in the writer", async ({ page }) => {
  await open(page, { box: fresh() });
  await expect(page.getByText("An empty box.")).toBeVisible();
  await paste(page, "direto");
  await expect(button(page, "Copy direto")).toBeVisible();
  await setFail(page, "server_unavailable");
  await paste(page, "não se perde");
  await expect(page.getByRole("alert")).toContainText("Kurobako did not answer.");
  await expect(page.getByRole("textbox", { name: "Text to send" })).toHaveValue("não se perde");
  await setFail(page);
  await button(page, "Send", true).click();
  await expect(button(page, "Copy não se perde")).toBeVisible();
});

test("changes box, opens a new one and forgets another", async ({ page }) => {
  const [first, second] = [fresh(), fresh()];
  await open(page, { box: first });
  await button(page, "Open a box").click();
  await page.getByRole("textbox", { name: "Box name" }).fill("ação!");
  await button(page, "Open", true).click();
  await expect(page.getByRole("alert")).toContainText("Use letters without accents");
  await page.getByRole("textbox", { name: "Box name" }).fill(`/${second.toUpperCase()}`);
  await button(page, "Open", true).click();
  await expect(page.getByRole("heading", { name: `/${second}` })).toBeVisible();
  await button(page, "Remove /trabalho from this list").click();
  await expect(button(page, "/trabalho", true)).toHaveCount(0);
  await button(page, `/${first}`, true).click();
  await expect(page.getByRole("heading", { name: `/${first}` })).toBeVisible();
});

test("edits a text through the connector", async ({ page }) => {
  const box = fresh();
  await put("send_text", { box, text: "lista", name: "text.md" });
  await open(page, { box });
  await button(page, "More about lista").click();
  await button(page, "Edit").click();
  await page.keyboard.type(" de compras");
  await button(page, "Save").click();
  await expect(button(page, "Copy lista de compras")).toBeVisible();
  expect((await itemsOf(box))[0]).toMatchObject({ text: "lista de compras", name: "text.md" });
});

test("opens an encrypted box in the page: the connector sees neither its name nor its items", async ({
  page,
}) => {
  const calls: string[] = [];
  await open(page, { box: fresh(), onCall: (call) => calls.push(call) });
  await button(page, "Open a box").click();
  await page.getByRole("checkbox", { name: "Encrypted" }).check();
  await button(page, "Random name").click();
  const secret = await page.getByLabel("Box name").inputValue();
  await button(page, "Open", true).click();
  await expect(page.getByRole("heading", { name: `/e#${secret}` })).toBeVisible();
  await expect(page.getByText("An empty box.")).toBeVisible();
  await button(page, "Write").click();
  await page.keyboard.type("diário secreto");
  await button(page, "Send", true).click();
  await expect(button(page, "Copy diário secreto")).toBeVisible();
  await attach(page, "Files", {
    name: "foto.jpg",
    mimeType: "image/jpeg",
    buffer: await photo(page, 200),
  });
  await button(page, "Send", true).click();
  await expect(page.locator("li img")).toHaveCount(1);
  await button(page, "More about diário").click();
  await button(page, "Edit").click();
  await page.keyboard.type("!");
  await button(page, "Save").click();
  await expect(button(page, "Copy diário secreto!")).toBeVisible();
  await button(page, "Share this box").click();
  await button(page, "Copy link").click();
  expect(await copied(page)).toEqual([`${SHOWN}/e#${secret}`]);
  await button(page, "Back", true).click();
  // The site itself opens what was sent from here.
  await page.goto(`${SERVER}/e#${secret}`);
  await expect(page.getByRole("button", { name: "Copy diário secreto!" })).toBeVisible();
  expect(calls.length).toBeGreaterThan(3);
  for (const call of calls) {
    expect(call).not.toContain(secret);
    expect(call).not.toContain("secreto");
  }
});

test("asks for a box the first time", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("heading", { name: "Which box?" })).toBeVisible();
  const box = fresh();
  await page.getByRole("textbox", { name: "Box name" }).fill(box);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: `/${box}` })).toBeVisible();
});

test("says how to connect, and tries again", async ({ page }) => {
  const box = fresh();
  await put("send_text", { box, text: "aqui" });
  await open(page, { box, fail: "server_not_connected" });
  await expect(page.getByRole("alert")).toContainText("Connect Kurobako in Claude");
  await setFail(page);
  await button(page, "Try again").click();
  await expect(button(page, "Copy aqui")).toBeVisible();
});

test("a reload brings a draft back, but Claude is given nothing of an encrypted box", async ({
  page,
}) => {
  const box = fresh();
  await open(page, { box });
  const kept = () => page.evaluate(() => (window as unknown as { fake: Fake }).fake.kept?.());
  const write = async (text: string) => {
    await button(page, "Write", true).click();
    await page.getByRole("dialog").getByRole("textbox").first().fill(text);
  };
  await write("a plain draft");
  await expect.poll(kept).toEqual({ box, text: "a plain draft" });
  await page.reload();
  await page.setViewportSize({ width: 390, height: 780 });
  await button(page, "Box", true).click();
  await page.getByLabel("Box name").fill("a long secret name of mine");
  await page.getByRole("checkbox", { name: "Encrypted" }).check();
  await button(page, "Open", true).click();
  await expect(page.getByRole("heading", { name: /^\/e#/ })).toBeVisible();
  await expect(button(page, "Write", true)).toBeEnabled();
  await write("a sealed draft");
  await expect.poll(kept).toEqual({ box: null, text: "" });
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain("secret");
});

test("an encrypted box's view-only link is made here, and shows what comes next", async ({
  page,
}) => {
  await open(page, { box: fresh() });
  await button(page, "Open a box").click();
  await page.getByRole("checkbox", { name: "Encrypted" }).check();
  await button(page, "Random name").click();
  const secret = await page.getByLabel("Box name").inputValue();
  await button(page, "Open", true).click();
  const write = async (text: string) => {
    await button(page, "Write").click();
    await page.keyboard.type(text);
    await button(page, "Send", true).click();
    await expect(button(page, `Copy ${text}`)).toBeVisible();
  };
  await write("antes");
  await button(page, "Share this box").click();
  await button(page, "View only").click();
  await button(page, "Make a view-only link").click();
  await button(page, "Copy link").click();
  const [link = ""] = await copied(page);
  expect(link).toMatch(/\/v\/[0-9a-z]{5}(-[0-9a-z]{5}){2}#[\w-]{22}$/);
  await button(page, "Back", true).click();
  await write("depois");

  await page.goto(link.replace(SHOWN, SERVER));
  await expect(button(page, "Copy antes")).toBeVisible();
  await expect(button(page, "Copy depois")).toBeVisible();
  await expect(button(page, "Write")).toHaveCount(0);
  expect(await page.content()).not.toContain(secret);
});

test("a photo that Claude does not bring keeps its name over its blur", async ({ page }) => {
  const box = fresh();
  const data =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const thumbhash = "1QcSHQRnh493V4dIh4eXh1h4kJUI";
  await put("send_file", { box, filename: "praia.png", data, thumbhash });
  await open(page, {
    box,
    onCall: (call) => {
      if (call.startsWith("read_item")) throw new Error("Not now");
    },
  });
  await expect(page.locator("li [style*='data:image/png']")).toHaveCount(1);
  await expect(page.locator("li").getByText("praia.png")).toHaveCSS("opacity", "1");
});
