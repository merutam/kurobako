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
    content?: { text: string }[];
    structuredContent?: { items: Record<string, unknown>[]; item: Record<string, unknown> };
  };
  error?: { code: number; data?: { supported: string[] } };
};

export const mcpTests = (harness: Harness, tools: Tools) => {
  const { describe, test, expect, call, config, limitWindow, origin } = harness;
  const { fresh, sendText, json } = tools;

  const post = (message: unknown, headers: Record<string, string> = {}) =>
    call("/k/mcp", {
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
      expect(listed.result?.tools?.map(({ name }) => name)).toEqual(["list_items", "send_text"]);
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

    test("a limited read is neither shown nor spent", async () => {
      const box = fresh();
      await sendText(box, "only once", { burn: "1" });
      const listed = await tool("list_items", { box });
      expect(JSON.stringify(listed)).not.toContain("only once");
      expect(await (await call(`/${box}/1`)).text()).toBe("only once");
    });

    test("explains what it refuses", async () => {
      for (const [name, args] of [
        ["list_items", { box: "e" }],
        ["list_items", {}],
        ["send_text", { box: "e#secret", text: "x" }],
        ["send_text", { box: fresh(), text: "" }],
        ["send_text", { box: fresh(), text: "x".repeat(config.maxTextBytes + 1) }],
      ] as const) {
        expect((await tool(name, args))?.isError, JSON.stringify(args).slice(0, 60)).toBe(true);
      }
      expect((await legacy("tools/call", { name: "toString" })).error?.code).toBe(-32602);
      expect((await call("/k/mcp")).status).toBe(405);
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
      expect(await json(`/${box}/ls`)).toEqual([]);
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
