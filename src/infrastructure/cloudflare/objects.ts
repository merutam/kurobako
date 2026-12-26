// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { DurableObject } from "cloudflare:workers";
import { loadConfig } from "../../config";
import { DomainError, domainFailure } from "../../domain/errors";
import type { Sql, SqlValue } from "../../domain/host";
import { HUB_METHODS, type HubApi, HubCore } from "../../domain/hub";
import { logError } from "../../domain/log";
import { objectName } from "../../domain/model";
import { LIVE, NAMESPACE_METHODS, NamespaceCore } from "../../domain/namespace";
import type { AccessEvent } from "../../domain/visits";
import { pushSender } from "../push";
import { CLOUDFLARE_LIMITS } from "./limits";
import { r2Store } from "./r2";

export const HUB_NAME = "hub";
/** A live upgrade's visit travels to the object in this header. */
export const VISIT_HEADER = "x-kurobako-visit";
/** Headers are ASCII, and a city may not be (São Paulo): JSON's own escapes, which its reader undoes. */
export const visitHeader = (visit: AccessEvent) =>
  JSON.stringify(visit).replace(
    /[^ -~]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );

const sqlOf = (storage: DurableObjectStorage): Sql => ({
  exec: <T>(query: string, ...params: SqlValue[]) =>
    storage.sql.exec(query, ...params).toArray() as T[],
});

export const hubOf = (env: Env) => env.HUB.getByName(HUB_NAME) as unknown as HubApi;

// biome-ignore lint/suspicious/noUnsafeDeclarationMerging: the interface below declares what expose() defines.
export class NamespaceObject extends DurableObject<Env> {
  readonly core: NamespaceCore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(LIVE.ping, LIVE.pong));
    const sql = sqlOf(ctx.storage);
    const config = loadConfig(env, CLOUDFLARE_LIMITS);
    this.core = new NamespaceCore(config, {
      hasStorage: () =>
        sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'meta'").length > 0,
      sql: () => sql,
      deleteStorage: () => ctx.storage.deleteAll(),
      setAlarm: (time) => (time === null ? ctx.storage.deleteAlarm() : ctx.storage.setAlarm(time)),
      sockets: () => ctx.getWebSockets(),
      blobs: r2Store(env.BUCKET),
      hub: () => hubOf(env),
      later: (work) =>
        ctx.waitUntil(work.catch((error) => logError("Background work failed", error))),
      sendPush: pushSender(config.push),
    });
  }

  alarm() {
    return this.core.alarm();
  }

  /** Sockets hibernate between changes, so idle viewers cost nothing. */
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("upgrade") !== "websocket") {
      return new Response("Expected a WebSocket upgrade.", { status: 426 });
    }
    if (!this.core.canWatch()) {
      return Response.json(
        { error: "Too many live connections. Try again later." },
        { status: 503 },
      );
    }
    const url = new URL(request.url);
    const ref = { space: url.searchParams.get("space"), name: url.searchParams.get("name") };
    if ((ref.space !== "plain" && ref.space !== "sealed") || !ref.name) {
      return new Response("Missing namespace.", { status: 400 });
    }
    const visit = request.headers.get(VISIT_HEADER);
    const snapshot = await this.core.watch(visit ? (JSON.parse(visit) as AccessEvent) : undefined);
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.send(snapshot);
    // The socket is accepted: a hub outage must not turn it into a 500 (as on Bun).
    await this.reportWatchers();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketClose(socket: WebSocket, code: number, reason: string): Promise<void> {
    // 1005 and 1006 describe a close; they cannot be sent.
    try {
      socket.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {}
    await this.reportWatchers(socket);
  }

  /** A socket that fails gets no close event: count it out here. */
  async webSocketError(socket: WebSocket): Promise<void> {
    try {
      socket.close(1011, "WebSocket error");
    } catch {}
    await this.reportWatchers(socket);
  }

  private async reportWatchers(closing?: WebSocket): Promise<void> {
    try {
      await this.core.watchersChanged(closing);
    } catch (error) {
      logError("Live update failed", error);
    }
  }
}

// biome-ignore lint/suspicious/noUnsafeDeclarationMerging: the interface below declares what expose() defines.
export class HubObject extends DurableObject<Env> {
  readonly core: HubCore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.core = new HubCore(loadConfig(env, CLOUDFLARE_LIMITS), {
      sql: sqlOf(ctx.storage),
      ensureAlarm: async (time) => {
        if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(time);
      },
      setAlarm: (time) => ctx.storage.setAlarm(time),
      cleanUpNamespace: (ref) => env.NAMESPACES.getByName(objectName(ref)).cleanUpIfEmpty(ref),
    });
  }

  alarm() {
    return this.core.alarm();
  }
}

/** Only the listed methods are exposed over RPC. */
const expose = (object: { prototype: object }, methods: readonly string[]) => {
  for (const method of methods) {
    Object.defineProperty(object.prototype, method, {
      async value(
        this: { core: Record<string, (...args: unknown[]) => unknown> },
        ...args: unknown[]
      ) {
        try {
          return await this.core[method]?.(...args);
        } catch (error) {
          if (error instanceof DomainError) return domainFailure(error);
          throw error;
        }
      },
      writable: true,
      configurable: true,
    });
  }
};
expose(NamespaceObject, NAMESPACE_METHODS);
expose(HubObject, HUB_METHODS);

// For the types of the objects' RPC stubs.
export interface NamespaceObject extends Pick<NamespaceCore, (typeof NAMESPACE_METHODS)[number]> {}
export interface HubObject extends Pick<HubCore, (typeof HUB_METHODS)[number]> {}
