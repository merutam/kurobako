// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// How every page and panel looks, against the pictures this machine kept (.checks/screens):
//
//   bun run test:screens                      what changed, with a picture of the difference
//   bun run test:screens --update-snapshots   keeps those of now
//   bun run test:screens -g "phone menu"      only some
//
// The first time there is nothing to compare with: it keeps what it sees, and says so by failing.
// The boxes are still-server.ts's, the same every time. Nothing is written here but where said.
import { expect, type Page, test } from "@playwright/test";
import manifest from "../../package.json" with { type: "json" };
import { open } from "./claude";
import {
  ADMIN_KEY,
  type Links,
  PRIVATE,
  SECRET,
  STILL,
  STILL_ADMIN,
  STILL_LINKS,
  STILL_NOW,
} from "./shared";

const DEVICES = {
  phone: { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true },
  /** On its side, there is little height for a panel. */
  turned: { viewport: { width: 780, height: 360 }, hasTouch: true, isMobile: true },
  tablet: { viewport: { width: 820, height: 1100 } },
  desktop: { viewport: { width: 1280, height: 800 } },
} as const;
type Device = keyof typeof DEVICES;
const BOTH: Device[] = ["phone", "desktop"];
const ALL = Object.keys(DEVICES) as Device[];

type Screen = {
  name: string;
  /** An address, how to find it, or what the app opens inside Claude. */
  at: string | ((links: Links, device: Device) => string) | NonNullable<Parameters<typeof open>[1]>;
  devices?: Device[];
  /** "sakura-dark"; light paper when there is none. */
  looks?: string[];
  /** All of the page, not what fits the screen. */
  whole?: boolean;
  /** What is done before the picture. */
  act?: (page: Page, device: Device) => Promise<unknown>;
};

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
/** On a phone, what a desktop has at its side is in the menu. */
const tool = async (page: Page, device: Device, name: string) => {
  if (device === "phone" || device === "turned") await button(page, "Box").click();
  await page.getByRole("button", { name }).last().click();
};
const panel = (name: string) => (page: Page, device: Device) => tool(page, device, name);
const press =
  (...names: string[]) =>
  async (page: Page) => {
    for (const name of names) await page.getByRole("button", { name }).last().click();
  };
const write = (text: string) => async (page: Page) => {
  await button(page, "Write").click();
  await page.getByLabel("Text to send").fill(text);
};
const seen = (name: string) => (page: Page) =>
  expect(page.getByRole("button", { name })).toBeVisible();
const CASA = `${STILL}/casa`;
const EVERY_LOOK = ["light", "dark", "sakura-light", "sakura-dark", "momiji-light", "momiji-dark"];
const TWO = ["light", "dark"];
const SQL = "select nome\nfrom pessoas\nwhere idade > 30 -- por enquanto";

const SCREENS: Screen[] = [
  // Pages.
  { name: "home", at: `${STILL}/#about`, devices: ALL, looks: TWO, whole: true },
  { name: "box", at: CASA, devices: ALL, looks: EVERY_LOOK },
  { name: "box whole", at: CASA, devices: BOTH, whole: true },
  { name: "box empty", at: `${STILL}/ninguem` },
  { name: "box encrypted", at: `${STILL}/e#${encodeURIComponent(SECRET)}`, looks: TWO },
  { name: "box without its name", at: `${STILL}/e` },
  { name: "view", at: ({ view }) => STILL + view },
  { name: "view encrypted", at: ({ secretView }) => STILL + secretView },
  { name: "log", at: `${CASA}/log`, looks: TWO },
  { name: "documents clients", at: `${STILL}/k/clients`, whole: true },
  { name: "documents protocol", at: `${STILL}/k/protocol`, whole: true, looks: TWO },
  { name: "documents licenses", at: `${STILL}/k/licenses` },
  { name: "share without anything", at: `${STILL}/k/share` },
  { name: "login", at: `${PRIVATE}/casa`, looks: TWO },
  { name: "admin login", at: `${STILL_ADMIN}/k/a` },
  {
    name: "admin",
    at: `${STILL_ADMIN}/k/a`,
    whole: true,
    looks: TWO,
    act: async (page) => {
      await page.getByLabel("Admin key").fill(ADMIN_KEY);
      await button(page, "Log in").click();
      await expect(page.locator("#namespaces tr")).toHaveCount(3);
    },
  },
  { name: "missing", at: `${STILL}/a/b/c/d` },

  // One shared item, each kind on its page.
  ...[
    "wifi: girassol-42",
    "consulta.sql",
    "obra.md",
    "opens once",
    "praia.png",
    "recado.wav",
    "conta de luz.pdf",
    "junto.tar",
    "dados.bin",
  ].map((name) => ({
    name: `shared ${name.replace(/[^\w.]+/g, "-")}`,
    at: ({ items }: Links) => STILL + items[name],
  })),
  { name: "shared encrypted", at: ({ secretItem }) => STILL + secretItem },
  {
    name: "shared encrypted without its key",
    at: ({ secretItem }) => STILL + secretItem.split("#")[0],
  },

  // What opens over a box.
  { name: "menu", at: CASA, devices: ["phone", "turned"], looks: TWO, act: press("Box") },
  { name: "panel theme", at: CASA, looks: TWO, act: panel("Theme") },
  { name: "panel share", at: CASA, looks: TWO, act: panel("Share this box") },
  {
    name: "panel share for reading",
    at: CASA,
    act: async (page, device) => {
      await tool(page, device, "Share this box");
      await button(page, "View only").click();
    },
  },
  { name: "panel log", at: CASA, act: panel("Access log") },
  { name: "panel settings", at: CASA, act: panel("Send settings") },
  { name: "panel backup", at: CASA, act: panel("Backup, JSON") },
  { name: "panel another box", at: CASA, devices: ["desktop"], act: press("Open a box") },
  {
    name: "panel another box wrong",
    at: CASA,
    act: async (page, device) => {
      if (device === "phone") await button(page, "Box").click();
      else await button(page, "Open a box").click();
      await page.getByLabel("Box name").fill("um nome que não serve");
      await page.getByRole("dialog").getByRole("button", { name: "Open", exact: true }).click();
    },
  },
  { name: "panel copy", at: ({ view }) => STILL + view, act: panel("Copy to a new box") },
  {
    name: "panel home",
    at: `${STILL}/#about`,
    act: (page, d) => press(d === "phone" ? "Box" : "Open a box")(page),
  },
  { name: "writer", at: CASA, devices: ["phone", "turned", "desktop"], looks: TWO, act: write("") },
  {
    name: "writer with code",
    at: CASA,
    act: async (page) => {
      await write(SQL)(page);
      await page.getByLabel("Format").selectOption("sql");
      await expect(page.locator("dialog [class*=hljs]").first()).toBeAttached();
    },
  },
  {
    name: "writer with files",
    at: CASA,
    act: async (page) => {
      await button(page, "Write").click();
      await page
        .getByRole("dialog")
        .locator('input[type="file"]')
        .setInputFiles([
          { name: "lista.txt", mimeType: "text/plain", buffer: Buffer.from("pão") },
          {
            name: "um nome de arquivo bem comprido mesmo.pdf",
            mimeType: "application/pdf",
            buffer: Buffer.from("%PDF"),
          },
        ]);
    },
  },
  {
    name: "writer refused",
    at: CASA,
    act: async (page) => {
      await page.route(`${CASA}/new`, (route) =>
        route.fulfill({ status: 503, json: { error: "This server is full." } }),
      );
      await write("não vai")(page);
      await button(page, "Send").click();
      await expect(page.getByRole("alert")).toBeVisible();
    },
  },

  // An item, and what can be done with it.
  { name: "item text", at: CASA, looks: TWO, act: press("More about wifi") },
  { name: "item long text", at: CASA, act: press("More about # Obra") },
  {
    name: "item code",
    at: CASA,
    looks: TWO,
    act: async (page) => {
      await press("More about select")(page);
      await expect(page.locator("dialog [class*=hljs]").first()).toBeAttached();
    },
  },
  { name: "item link", at: CASA, act: press("More about https") },
  { name: "item once", at: CASA, act: press("Open Opens once") },
  {
    name: "item once opened",
    at: (_, device) => `${STILL}/uma-vez-${device}`,
    act: async (page) => {
      await press("Open Opens once", "Open it")(page);
      await expect(page.getByRole("dialog")).toContainText("armário");
    },
  },
  { name: "item sound", at: CASA, act: press("Open recado") },
  { name: "item pdf", at: CASA, act: press("Open conta") },
  { name: "item bundle", at: CASA, act: press("Open junto") },
  { name: "item file", at: CASA, act: press("Open dados") },
  { name: "item shared", at: CASA, looks: TWO, act: press("More about wifi", "Share only this") },
  { name: "item to rename", at: CASA, act: press("Open dados", "Rename") },
  { name: "item to delete", at: CASA, act: press("More about wifi", "Delete") },
  { name: "item edited", at: CASA, act: press("More about wifi", "Edit") },
  {
    name: "item edited and left",
    at: CASA,
    act: async (page) => {
      await press("More about wifi", "Edit")(page);
      await page.getByRole("textbox", { name: "Text" }).fill("wifi: outro");
      await button(page, "Close").click();
    },
  },
  { name: "item copied", at: CASA, act: press("Copy wifi") },
  { name: "photo", at: CASA, devices: ["phone", "turned", "desktop"], act: press("Open praia") },
  { name: "photo more", at: CASA, act: press("Open praia", "More") },
  { name: "video that does not play", at: CASA, act: press("Open onda") },
  {
    name: "player",
    at: CASA,
    looks: TWO,
    act: async (page) => {
      await press("Open recado")(page);
      await page.locator("dialog audio").evaluate(async (node: HTMLAudioElement) => {
        node.loop = true;
        await node.play();
      });
      await button(page, "Close").click();
      await button(page, "Pause").click();
    },
  },

  // The same app inside Claude, with what only it has.
  { name: "claude", at: { box: "casa" }, looks: TWO, act: seen("Copy wifi") },
  { name: "claude menu", at: { box: "casa" }, devices: ["phone"], act: press("Box") },
  { name: "claude item", at: { box: "casa" }, act: press("More about wifi") },
  { name: "claude first time", at: {} },
  { name: "claude not connected", at: { box: "casa", fail: "server_not_connected" } },
  { name: "claude older server", at: { box: "casa", old: true }, act: seen("Copy wifi") },
];

/** What changes by itself: how many look at a box now, and which version this is. */
const alone = (page: Page) =>
  page.routeWebSocket(/./, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      socket.send(String(message).replace(/"count":\d+/, '"count":1'));
    });
  });
const unversioned = (page: Page) =>
  page.evaluate((version) => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const { currentNode: node } = texts;
      node.nodeValue = (node.nodeValue ?? "")
        .replaceAll(version, "0.0.0")
        .replace(/\(build \w+\)/, "(build)");
    }
  }, manifest.version);

let links: Links;
test.beforeAll(async () => {
  links = await (await fetch(STILL_LINKS)).json();
});

for (const { name, at, devices = BOTH, looks = ["light"], whole, act } of SCREENS) {
  for (const device of devices) {
    for (const look of looks) {
      test(`${device} ${name} ${look}`, async ({ browser }) => {
        const [mode, theme = "paper"] = look.split("-").reverse();
        const context = await browser.newContext({
          ...DEVICES[device],
          colorScheme: mode as "light" | "dark",
          reducedMotion: "reduce",
          // What goes through it is out of the reach of page.route.
          serviceWorkers: "block",
          locale: "en-US",
          timezoneId: "UTC",
        });
        await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: STILL });
        await context.addInitScript((theme) => {
          if (theme !== "paper") localStorage.setItem("kurobako-look", JSON.stringify(theme));
          const known = ["casa", "trabalho", "receitas"];
          const recent = known.map((box) => ({ url: `${origin}/${box}`, title: `/${box}`, at: 0 }));
          if (location.pathname !== "/" && !location.hostname.endsWith(".test")) {
            localStorage.setItem("kurobako-recent", JSON.stringify(recent));
          }
        }, theme);
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("pageerror", ({ message }) => errors.push(message));
        await page.clock.setFixedTime(STILL_NOW);
        if (typeof at !== "object") await alone(page);
        if (typeof at === "object") await open(page, { server: STILL, ...at });
        else await page.goto(typeof at === "function" ? at(links, device) : at);
        await act?.(page, device);
        await page.waitForLoadState("networkidle");
        // Off what was pressed last: what is under a mouse is lit.
        await page.mouse.move(0, 0);
        await unversioned(page);
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
        });
        await expect(page).toHaveScreenshot(`${name.replaceAll(" ", "-")}-${device}-${look}.png`, {
          fullPage: whole,
        });
        expect(errors).toEqual([]);
        await context.close();
      });
    }
  }
}
