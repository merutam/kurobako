// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { Harness } from "./index";
import { LIMIT_TEST_MS, type Tools } from "./tools";

const MODERN = "2026-07-28";
type Reply = {
  id?: number;
  result?: Record<string, unknown> & {
    isError?: boolean;
    tools?: { name: string }[];
    content?: { text: string; type?: string; data?: string; mimeType?: string }[];
    structuredContent?: {
      items: Record<string, unknown>[];
      item: Record<string, unknown>;
      [key: string]: unknown;
    };
  };
  error?: { code: number; data?: { supported: string[] } };
};

export const mcpTests = (harness: Harness, tools: Tools) => {
  const { describe, test, expect, call, config, limitWindow, origin } = harness;
  const { fresh, freshSealedSpace, sendText, json } = tools;

  const post = (message: unknown, headers: Record<string, string> = {}) =>
    call("/.mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...headers,
      },
      body: JSON.stringify(message),
    });
  const legacy = async (method: string, params: object = {}, headers = {}) =>
    (await (await post({ jsonrpc: "2.0", id: 1, method, params }, headers)).json()) as Reply;
  const modern = (method: string, params: object = {}, headers: Record<string, string> = {}) =>
    post(
      {
        jsonrpc: "2.0",
        id: 1,
        method,
        params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": MODERN } },
      },
      { "mcp-protocol-version": MODERN, "mcp-method": method, ...headers },
    );
  const tool = async (name: string, args: object, headers = {}) =>
    (await legacy("tools/call", { name, arguments: args }, headers)).result;

  describe("MCP", () => {
    test("shakes hands with earlier clients", async () => {
      const { result } = await legacy("initialize", { protocolVersion: "2025-06-18" });
      expect(result?.protocolVersion).toBe("2025-06-18");
      const other = await legacy("initialize", { protocolVersion: "1999-01-01" });
      expect(other.result?.protocolVersion).toBe("2025-11-25");
      const noted = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
      expect(noted.status).toBe(202);
      expect((await legacy("nothing")).error?.code).toBe(-32601);
    });

    test("speaks the stateless revision", async () => {
      const discovered = (await (await modern("server/discover")).json()) as Reply;
      expect(discovered.result?.supportedVersions).toContain(MODERN);
      expect(discovered.result?.resultType).toBe("complete");
      const listed = (await (await modern("tools/list")).json()) as Reply;
      expect(listed.result?.tools?.map(({ name }) => name)).toEqual([
        "list_items",
        "read_item",
        "send_text",
        "send_file",
        "edit_item",
        "delete_item",
        "share_item",
        "share_box",
        "list_views",
        "access_log",
        "encrypted_box",
      ]);
      expect((await modern("nothing")).status).toBe(404);

      const params = { name: "list_items", arguments: { box: fresh() } };
      const named = await modern("tools/call", params, { "mcp-name": "list_items" });
      expect(((await named.json()) as Reply).result?.structuredContent?.items).toEqual([]);
      const unnamed = await modern("tools/call", params);
      expect(unnamed.status).toBe(400);
      expect(((await unnamed.json()) as Reply).error?.code).toBe(-32020);

      const future = await post(
        { jsonrpc: "2.0", id: 1, method: "tools/list" },
        { "mcp-protocol-version": "2999-01-01" },
      );
      expect(future.status).toBe(400);
      const { error } = (await future.json()) as Reply;
      expect(error?.code).toBe(-32022);
      expect(error?.data?.supported).toContain(MODERN);
    });

    test("sends to and lists the same boxes as the site", async () => {
      const box = fresh();
      const sent = await tool("send_text", { box: `/${box}`, text: "olá, João" });
      const item = sent?.structuredContent?.item;
      expect(item?.text).toBe("olá, João");
      expect(await (await call(`/${box}/1`)).text()).toBe("olá, João");
      expect(await (await call(new URL(String(item?.url)).pathname)).text()).toBe("olá, João");

      await sendText(box, "from the site");
      const listed = await tool("list_items", { box });
      expect(listed?.structuredContent?.items.map(({ text }) => text)).toEqual([
        "from the site",
        "olá, João",
      ]);
      expect(JSON.parse(listed?.content?.[0]?.text ?? "")).toEqual(listed?.structuredContent);
    });

    test("a long text is stored whole and listed as a preview", async () => {
      const box = fresh();
      const text = "é".repeat(config.inlineTextBytes);
      await tool("send_text", { box, text });
      expect(await (await call(`/${box}/1`)).text()).toBe(text);
      const [item] = (await tool("list_items", { box }))?.structuredContent?.items ?? [];
      expect(item?.text).toBeUndefined();
      expect(String(item?.preview).length).toBeLessThan(1_000);
    });

    test("sends an image, and shows it again", async () => {
      const box = fresh();
      const png =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
      const thumbhash = "1QcSHQRnh493V4dIh4eXh1h4kJUI";
      const sent = await tool("send_file", { box, filename: "praia.png", data: png, thumbhash });
      const item = sent?.structuredContent?.item;
      expect(item?.kind).toBe("image");
      expect(item?.filename).toBe("praia.png");
      expect(item).toMatchObject({ thumbhash });
      const wrong = { box, filename: "x.png", data: png, thumbhash: "?" };
      expect((await tool("send_file", wrong))?.isError).toBe(true);
      const read = await tool("read_item", { box, id: item?.id });
      expect(read?.content?.[1]).toEqual({ type: "image", data: png, mimeType: "image/png" });
      expect(JSON.stringify(read?.structuredContent)).not.toContain(png);
      expect((await call(`/${box}/1`)).headers.get("content-type")).toBe("image/png");
      for (const data of ["", "not base64!", "A".repeat(1_400_000)]) {
        expect((await tool("send_file", { box, filename: "x", data }))?.isError).toBe(true);
      }
    });

    test("a text takes a name, an expiry and one read", async () => {
      const box = fresh();
      const named = await tool("send_text", {
        box,
        text: "select 1",
        name: "query.sql",
        expiresInSeconds: 60,
      });
      const item = named?.structuredContent?.item;
      expect(item?.name).toBe("query.sql");
      const left = Date.parse(String(item?.expiresAt)) - Date.now();
      expect(left > 0 && left <= 60_000).toBe(true);
      const once = await tool("send_text", { box, text: "secret", name: "a.md", burn: true });
      expect(once?.structuredContent?.item.burn).toBe(true);
      expect(JSON.stringify(once)).not.toContain("a.md");
      for (const expiresInSeconds of [0, 1.5, "60", 1e12]) {
        const refused = await tool("send_text", { box, text: "x", expiresInSeconds });
        expect(refused?.isError).toBe(true);
      }
    });

    test("reads a long text whole, and refuses a limited one", async () => {
      const box = fresh();
      const text = "é".repeat(config.inlineTextBytes);
      const long = await tool("send_text", { box, text });
      const read = await tool("read_item", { box, id: long?.structuredContent?.item.id });
      expect(read?.structuredContent?.text).toBe(text);
      const once = await tool("send_text", { box, text: "only once", burn: true });
      const id = once?.structuredContent?.item.id;
      expect((await tool("read_item", { box, id }))?.isError).toBe(true);
      expect(await (await call(`/${box}/1/c`)).text()).toBe("only once");
    });

    test("shares one item or the box, without telling the box's name", async () => {
      const box = fresh();
      expect((await tool("share_box", { box }))?.isError).toBe(true);
      const sent = await tool("send_text", { box, text: "para todos" });
      const id = sent?.structuredContent?.item.id;
      const link = String((await tool("share_item", { box, id }))?.structuredContent?.url);
      expect(link).not.toContain(box);
      expect(await (await call(`${new URL(link).pathname}/c`)).text()).toBe("para todos");
      const first = String((await tool("share_box", { box }))?.structuredContent?.url);
      const view = String((await tool("share_box", { box }))?.structuredContent?.url);
      expect(view).not.toBe(first);
      expect(view).not.toContain(box);
      await tool("send_text", { box, text: "depois" });
      const views = (await tool("list_views", { box }))?.structuredContent?.views;
      expect(views).toMatchObject([
        { url: view, active: true, items: 2 },
        { url: first, active: false, items: 1 },
      ]);
      const shown = (await json(`${new URL(view).pathname}.json`)) as { text: string }[];
      expect(shown.map((item) => item.text)).toEqual(["depois", "para todos"]);
    });

    test("edits a text and names it, but not over someone else's change", async () => {
      const box = fresh();
      const sent = (await tool("send_text", { box, text: "um" }))?.structuredContent?.item;
      const { id, createdAt: version } = sent as { id: string; createdAt: string };
      const edited = await tool("edit_item", { box, id, version, text: "dois", name: "x.sql" });
      expect(edited?.structuredContent?.item).toMatchObject({ id, text: "dois", name: "x.sql" });
      const late = await tool("edit_item", { box, id, version, text: "tarde" });
      expect(late?.isError).toBe(true);
      expect(await (await call(`/${box}/${id}`)).text()).toBe("dois");
      const updatedAt = edited?.structuredContent?.item.updatedAt;
      const long = "longo ".repeat(4_000);
      const again = await tool("edit_item", { box, id, version: updatedAt, text: long });
      expect(again?.structuredContent?.item.name).toBe("x.sql");
      expect(await (await call(`/${box}/${id}`)).text()).toBe(long);
      for (const args of [{}, { text: "" }, { version: undefined, name: "y" }]) {
        const refused = await tool("edit_item", { box, id, version: updatedAt, ...args });
        expect(refused?.isError, JSON.stringify(args)).toBe(true);
      }
    });

    test("carries what a page encrypted, and only to encrypted boxes", async () => {
      const space = await freshSealedSpace();
      const ask = (method: string, path: string, more: object = {}) =>
        tool("encrypted_box", { id: space.id, method, path, ...more });
      const bytes = new TextEncoder().encode("segredo");
      const { header, body } = await space.sealItem(bytes, { kind: "text", title: "", size: 7 });
      const sealed = {
        body: Buffer.from(body).toString("base64"),
        headers: { "X-Sealed-Metadata": header },
      };
      expect((await ask("POST", "", sealed))?.isError).toBe(true);
      const headers = { ...sealed.headers, "Write-Key": space.writeKey };
      const sent = (await ask("POST", "", { ...sealed, headers }))?.structuredContent;
      expect(sent?.status).toBe(201);
      const listed = (await ask("GET", ".json"))?.structuredContent;
      const [item] = JSON.parse(Buffer.from(String(listed?.body), "base64").toString());
      const got = (await ask("GET", `/${item.id}/c`))?.structuredContent;
      const opened = await space.openItem(item.metadata, item.size);
      const contents = await opened.open(new Uint8Array(Buffer.from(String(got?.body), "base64")));
      expect(new TextDecoder().decode(contents)).toBe("segredo");
      for (const [method, path] of [
        ["GET", "/../../.stats.json"],
        ["GET", ".zip"],
        ["PUT", "/x"],
      ] as const) {
        expect((await ask(method, path))?.isError, path).toBe(true);
      }
      expect((await ask("GET", ".json", { id: "casa" }))?.isError).toBe(true);
    });

    test("deletes by ID alone, and says who opened the box", async () => {
      const box = fresh();
      const sent = await tool("send_text", { box, text: "fora" });
      expect((await tool("delete_item", { box, id: "1" }))?.isError).toBe(true);
      const id = sent?.structuredContent?.item.id;
      expect((await tool("delete_item", { box, id }))?.structuredContent?.deleted).toBe(id);
      expect((await tool("delete_item", { box, id }))?.isError).toBe(true);
      expect(await json(`/${box}.json`)).toEqual([]);
      const log = (await tool("access_log", { box }))?.structuredContent;
      expect(log?.entries).toContainEqual(expect.objectContaining({ lastMethod: "POST", hits: 1 }));
    });

    test("a limited read is neither shown nor spent", async () => {
      const box = fresh();
      await sendText(box, "only once", { burn: "1" });
      const listed = await tool("list_items", { box });
      expect(JSON.stringify(listed)).not.toContain("only once");
      expect(await (await call(`/${box}/1/c`)).text()).toBe("only once");
    });

    test("explains what it refuses", async () => {
      for (const [name, args] of [
        ["list_items", { box: "a b" }],
        ["list_items", {}],
        ["send_text", { box: ".e#secret", text: "x" }],
        ["send_text", { box: fresh(), text: "" }],
        ["send_text", { box: fresh(), text: "x".repeat(config.maxTextBytes + 1) }],
      ] as const) {
        expect((await tool(name, args))?.isError, JSON.stringify(args).slice(0, 60)).toBe(true);
      }
      expect((await legacy("tools/call", { name: "toString" })).error?.code).toBe(-32602);
      expect((await call("/.mcp")).status).toBe(405);
      expect((await post([])).status).toBe(400);
    });

    test("other sites' pages may not call it", async () => {
      const box = fresh();
      const message = {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "send_text", arguments: { box, text: "x" } },
      };
      expect((await post(message, { origin: "https://evil.example" })).status).toBe(403);
      expect(await json(`/${box}.json`)).toEqual([]);
      expect((await post(message, { origin: "https://claude.ai" })).status).toBe(200);
      expect((await post(message, { origin })).status).toBe(200);
    });

    test(
      "guessing names and sending count toward the site's limits",
      async () => {
        await limitWindow();
        const from = (ip: string) => ({ "cf-connecting-ip": ip });
        const guesser = from("203.0.113.71");
        for (let i = 0; i <= config.missesPerMinute; i++) {
          await tool("list_items", { box: fresh() }, guesser);
        }
        const box = fresh();
        await sendText(box, "there");
        expect((await tool("list_items", { box }, guesser))?.isError).toBe(true);

        const sender = from("203.0.113.72");
        let refused = false;
        for (let i = 0; i <= config.sendsPerMinute && !refused; i++) {
          refused = (await tool("send_text", { box, text: `n ${i}` }, sender))?.isError === true;
        }
        expect(refused).toBe(true);
      },
      LIMIT_TEST_MS,
    );
  });
};
