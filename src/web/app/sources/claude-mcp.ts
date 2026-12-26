// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

/** The part of an artifact's `mcp` capability this app uses. */
export type ToolResult = {
  /** The tool's JSON. */
  payload?: unknown;
  /** All it answered: an image is only here. */
  content?: Block[];
};
type Block = { type: string; data?: string; mimeType?: string };
export type McpError = { code: string; message: string };
export type CallOptions = { cache?: { refresh?: boolean } };
export type Mcp = {
  callTool(
    server: string,
    tool: string,
    input: unknown,
    options?: CallOptions,
  ): Promise<ToolResult>;
  watchTool(
    server: string,
    tool: string,
    input: unknown,
    handler: (
      event: { type: "data"; result: ToolResult } | { type: "error"; error: McpError },
    ) => void,
    options?: { refetchInterval?: number },
  ): () => void;
  invalidate(server: string, tool: string, input: unknown): Promise<void>;
};

type Hot = {
  data?: unknown;
  snapshot(take: () => unknown): void;
  ready?(start: (data: unknown) => void): void;
};
declare global {
  interface Window {
    claude?: { use(name: "mcp"): Promise<Mcp | null>; hot?: Hot };
  }
}
