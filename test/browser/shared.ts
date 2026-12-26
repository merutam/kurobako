import type { BrowserContext, Page } from "@playwright/test";

export const SITE = "http://127.0.0.1:33110";
/** Another, which asks for a key. */
export const PRIVATE = "http://127.0.0.1:33111";
export const ADMIN_KEY = "an admin key only for these tests";
export const ACCESS_KEY = "an access key only for tests";

/** The same every time (still-server.ts), for pictures: only to look at. */
export const STILL = "http://127.0.0.1:33112";
export const STILL_ADMIN = "http://127.0.0.1:33113";
/** Says where there is something to see, once there is. */
export const STILL_LINKS = "http://127.0.0.1:33114/";
export const STILL_NOW = Date.UTC(2026, 4, 14, 15, 30);
export const SECRET = "girassol azul no quintal 42";
export type Links = {
  /** Each item of the box "casa" by its name or its text, shared by itself. */
  items: Record<string, string>;
  view: string;
  secretItem: string;
  secretView: string;
};

/** Firefox has no such permission to give: playwright.config.ts opens its clipboard. */
export const allowClipboard = async (context: BrowserContext) => {
  if (context.browser()?.browserType().name() !== "chromium") return;
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: SITE });
};

export const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

/** A text sent to a new encrypted box by its page, and the links to it and to a view of its box. */
export const encryptedLinks = async (page: Page, text: string) => {
  const secret = `correct horse battery ${Date.now()} ${Math.floor(Math.random() * 1000)}`;
  await page.goto(`${SITE}/e#${encodeURIComponent(secret)}`);
  return page.evaluate(
    async ([secret, text, origin]) => {
      // The address as a value: the server's own, not a module of the tests.
      const address = "/k.mjs";
      const { openSealedSpace, newViewId } = await import(address);
      const space = await openSealedSpace(secret);
      const headers = { "Write-Key": space.writeKey };
      const bytes = new TextEncoder().encode(text);
      const metadata = { kind: "text", title: text, size: bytes.byteLength };
      const { header, body, keyText } = await space.sealItem(bytes, metadata);
      const box = `/e/${space.id}`;
      const sent = await fetch(`${box}/new`, {
        method: "POST",
        headers: { ...headers, "X-Sealed-Metadata": header },
        body,
      });
      const { id } = (await sent.json()) as { id: string };
      const link = (
        await (await fetch(`${box}/${id}/s`, { method: "POST", headers })).text()
      ).trim();
      const viewId = newViewId();
      const envelope = await space.sealViewEntry(viewId, keyText);
      const made = await fetch(`${box}/views`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ viewId, previousToken: null, entries: [{ id, envelope }] }),
      });
      const { url } = (await made.json()) as { url: string };
      return {
        item: `${origin}${new URL(link).pathname}#${keyText}`,
        view: `${origin}${url}#${await space.viewKey(viewId)}`,
      };
    },
    [secret, text, SITE] as const,
  );
};
