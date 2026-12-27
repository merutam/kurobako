// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The MCP app (dist-mcp), over a server's own connector (/.mcp).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { SITE } from "./shared";

const PAGE = "https://artifact.test/";
const DIST = join(process.cwd(), "dist-mcp");
const TYPES: Record<string, string> = { html: "text/html", js: "text/javascript", css: "text/css" };
/** Pages open only https links. */
export const SHOWN = "https://kurobako.test";

export const connector = async (name: string, args: object, server = SITE) => {
  const response = await fetch(`${server}/.mcp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const { result } = JSON.parse((await response.text()).replaceAll(server, SHOWN));
  return result;
};
type Setup = {
  box?: string;
  known?: string[];
  /** Every call fails with this code. */
  fail?: string;
  clipboard?: boolean;
  /** A server from before files, links and the log. */
  old?: boolean;
  onCall?: (call: string) => void;
  /** Whose boxes: the tests' own server, unless said. */
  server?: string;
};
export type Fake = { fail?: string; copied: string[]; kept?: () => unknown };

export const open = async (page: Page, { box, known, onCall, server, ...setup }: Setup = {}) => {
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
    return connector(tool, input, server);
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
            // As inside an assistant, unless the test says otherwise.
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
        // The host's own name for it (src/web/app/sources/mcp-host.ts).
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
