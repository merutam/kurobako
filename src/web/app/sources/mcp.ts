// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The boxes through the viewer's Kurobako connector (src/http/mcp.ts on the server).
import { base64Of } from "../lib/files";
import { isEncrypted } from "../lib/places";
import { looksOf } from "../lib/thumbhash";
import { encryptedBoxes } from "./mcp-encrypted";
import type { CallOptions, Mcp, McpError, ToolResult } from "./mcp-host";
import {
  type Item,
  type Listing,
  Problem,
  type SendOptions,
  type SharedView,
  type Source,
  type Visitor,
} from "./source";

/** The connector's name in the viewer's settings; the page's declaration says the same. */
export const SERVER = "Kurobako";
/** The least the host allows. */
export const POLL_MS = 30_000;

const CONNECT = "Connect Kurobako in the settings of your assistant. Then come back here.";
const PROBLEMS: Record<string, [message: string, passing: boolean]> = {
  needs_reauth: [CONNECT, false],
  server_not_connected: [CONNECT, false],
  server_not_found: [CONNECT, false],
  selection_required: [
    "You have two connectors named Kurobako. Choose one in your assistant.",
    false,
  ],
  approval_required: ["Your assistant needs your approval to open this box.", false],
  consent_required: ["Your assistant needs your approval to open this box.", false],
  not_in_manifest: ["This page is not allowed to use Kurobako.", false],
  blocked_by_policy: ["This action is turned off for the Kurobako connector.", false],
  tool_not_found: ["Kurobako does not do this yet. Its server needs the newest version.", true],
  server_unavailable: ["Kurobako did not answer.", true],
  rate_limited: ["Too many requests. Wait a few seconds.", true],
};

const problemOf = (error: unknown) => {
  if (error instanceof Problem) return error;
  const { code = "", message = "" } = (error ?? {}) as Partial<McpError>;
  // The server's own words: an invalid name, a text too long.
  if (code === "tool_error" && message) return new Problem(message, true);
  const [text, passing] = PROBLEMS[code] ?? [
    "Something went wrong between your assistant and Kurobako.",
    true,
  ];
  return new Problem(text, passing);
};

export const UNEXPECTED = "Kurobako answered something unexpected.";

const listingOf = (result: ToolResult): Listing => {
  const { items, url, limits } = (result.payload ?? {}) as Partial<Listing>;
  if (!Array.isArray(items) || !url) throw new Problem(UNEXPECTED, true);
  const links = {
    log: `${url}.log`,
    json: `${url}.json`,
    markdown: `${url}.md`,
    backup: `${url}.zip`,
  };
  return { items, url, limits: limits ?? null, links };
};

const IMAGES = /^image\/(png|jpeg|gif|webp)$/;
const imageOf = ({ content }: ToolResult) => {
  const block = content?.find(({ type }) => type === "image");
  return block?.data && IMAGES.test(block.mimeType ?? "")
    ? `data:${block.mimeType};base64,${block.data}`
    : undefined;
};

/** What was not asked for is left out: an older server knows only the text. */
const asked = ({ burn, expiresInSeconds }: SendOptions) => ({
  ...(burn ? { burn } : {}),
  ...(expiresInSeconds ? { expiresInSeconds } : {}),
});

export type Call = (tool: string, input: object, options?: CallOptions) => Promise<ToolResult>;

/** Rejects with a Problem. */
const callOf =
  (mcp: Mcp): Call =>
  async (tool, input, options) => {
    try {
      return await mcp.callTool(SERVER, tool, input, options);
    } catch (error) {
      throw problemOf(error);
    }
  };

/** Every kind of box: an encrypted one is opened here, in the page. */
export const connectorSource = (mcp: Mcp): Source => {
  const plain = plainSource(mcp);
  const encrypted = encryptedBoxes(callOf(mcp));
  const of = async (box: string) => (isEncrypted(box) ? encrypted(box) : plain);
  return {
    list: async (box) => (await of(box)).list(box),
    watch(box, onList, onProblem) {
      let stop: (() => void) | null = null;
      let gone = false;
      of(box).then(
        (source) => {
          if (!gone) stop = source.watch(box, onList, onProblem);
        },
        (error) => gone || onProblem(problemOf(error)),
      );
      return () => {
        gone = true;
        stop?.();
      };
    },
    sendText: async (box, ...rest) => (await of(box)).sendText(box, ...rest),
    sendFile: async (box, ...rest) => (await of(box)).sendFile(box, ...rest),
    edit: async (box, ...rest) => (await of(box)).edit(box, ...rest),
    read: async (box, item) => (await of(box)).read(box, item),
    remove: async (box, id) => (await of(box)).remove(box, id),
    shareItem: async (box, id) => (await of(box)).shareItem(box, id),
    shareBox: async (box) => (await of(box)).shareBox(box),
    views: async (box) => (await of(box)).views(box),
    visitors: async (box) => (await of(box)).visitors(box),
    abilities: (box) => ({ near: false, opens: isEncrypted(box) }),
  };
};

const plainSource = (mcp: Mcp): Source => {
  const call = callOf(mcp);
  /** Without waiting: what changed is already known. */
  const changed = (box: string) => {
    mcp.invalidate(SERVER, "list_items", { box }).catch(() => {});
  };
  const itemOf = (box: string, { payload }: ToolResult) => {
    changed(box);
    const { item } = (payload ?? {}) as { item?: Item };
    if (!item) throw new Problem(UNEXPECTED, true);
    return item;
  };
  const linkOf = ({ payload }: ToolResult) => {
    const { url } = (payload ?? {}) as { url?: string };
    if (!url) throw new Problem(UNEXPECTED, true);
    return url;
  };

  return {
    list: async (box) => listingOf(await call("list_items", { box }, { cache: { refresh: true } })),
    watch: (box, onList, onProblem) =>
      mcp.watchTool(
        SERVER,
        "list_items",
        { box },
        (event) => {
          if (event.type === "error") return onProblem(problemOf(event.error));
          try {
            onList(listingOf(event.result));
          } catch (error) {
            onProblem(problemOf(error));
          }
        },
        { refetchInterval: POLL_MS },
      ),
    async sendText(box, text, name, options) {
      const input = { box, text, ...(name ? { name } : {}), ...asked(options) };
      return itemOf(box, await call("send_text", input));
    },
    async sendFile(box, file, options) {
      const input = {
        box,
        filename: file.name,
        data: await base64Of(file),
        ...(await looksOf(file, options)),
        ...asked(options),
      };
      return itemOf(box, await call("send_file", input));
    },
    async edit(box, item, change) {
      const input = { box, id: item.id, version: item.updatedAt ?? item.createdAt, ...change };
      return itemOf(box, await call("edit_item", input));
    },
    async read(box, { id }) {
      const result = await call("read_item", { box, id });
      return { text: (result.payload as { text?: string })?.text, image: imageOf(result) };
    },
    async remove(box, id) {
      await call("delete_item", { box, id });
      changed(box);
    },
    shareItem: async (box, id) => linkOf(await call("share_item", { box, id })),
    shareBox: async (box) => linkOf(await call("share_box", { box })),
    async views(box) {
      const { payload } = await call("list_views", { box }, { cache: { refresh: true } });
      return (payload as { views?: SharedView[] })?.views ?? [];
    },
    async visitors(box) {
      const { payload } = await call("access_log", { box }, { cache: { refresh: true } });
      return (payload as { entries?: Visitor[] })?.entries ?? [];
    },
    abilities: () => ({ near: false, opens: false }),
  };
};
