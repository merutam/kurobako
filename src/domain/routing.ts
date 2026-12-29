// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Each namespace belongs to one of SLOT_COUNT slots, and each slot to one
// server, which keeps everything about it. A share token starts with its slot
// (tokens.ts), so a link reaches the right server without asking anyone.

import { type NamespaceRef, objectName, plainName, sealedName } from "./model";
import { readShareToken, tokenSlot } from "./tokens";

/** Fixed, whatever the base path, so clients can find any server. */
export const WELL_KNOWN_PATH = "/.well-known/kurobako";
/*
 * Three kinds of address, told apart by their first part: "/.x" is the server's own, "/ns.x" is about
 * a namespace, whose name never has a dot, and "/ns/x" is always an item.
 */
export const PROTOCOL_PATH = "/.protocol";
export const CLIENTS_PATH = "/.clients";
export const LICENSES_PATH = "/.licenses";
export const ABOUT_TEXT_PATH = "/.about.md";
/** Encrypted namespaces, by their public ID; shared items; shared views. */
export const SEALED_PATH = "/.e";
export const SHARED_PATH = "/.i";
export const VIEW_PATH = "/.v";
/** A client of another version cannot open this server's encrypted items (k.mjs: PROTOCOL). */
export const PROTOCOL_VERSION = 10;
/** What search engines may list. The rest is what people keep here, or the same for a program. */
export const INDEXED_PATHS: readonly string[] = ["/", PROTOCOL_PATH, CLIENTS_PATH, LICENSES_PATH];
/** These are not part of the protocol. */
export const ADMIN_PATH = "/.admin";
export const MCP_PATH = "/.mcp";
export const LOGIN_PATH = "/.login";
export const LOGOUT_PATH = "/.logout";
export const SHARE_PATH = "/.share";
export const HEALTH_PATH = "/.healthz";
export const STATS_PATH = "/.stats.json";
export const CLIENT_PATH = "/k.mjs";

/** The well-known description is answered at the domain's root too. */
export const sitePath = (base: string, pathname: string): string | null => {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (!base) return path;
  if (path === base || path.startsWith(`${base}/`)) return path.slice(base.length) || "/";
  return path === WELL_KNOWN_PATH ? path : null;
};

export const SLOT_COUNT = 4096;

/** Small and well mixed, so a router in any language can compute the same. */
const hash32 = (text: string) => {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
};

export const slotOfKey = (key: string) => hash32(key) % SLOT_COUNT;

export const slotOf = (ref: NamespaceRef) => slotOfKey(objectName(ref));

/** What can follow a namespace's address (src/http/namespaces.tsx, items.ts, views.tsx, archives.ts). */
const SUFFIX = /\.(?:json|md|log|log\.json|live|push|views|zip|tar|import)$/;

/** Null when any server can answer it. */
export const routeOf = (pathname: string): number | null => {
  const [first = "", second = ""] = pathname.split("/").slice(1);
  const top = `/${first}`;
  if (top === SEALED_PATH) {
    const name = sealedName(second.replace(SUFFIX, ""));
    return name ? slotOf({ space: "sealed", name }) : null;
  }
  if (top === SHARED_PATH || top === VIEW_PATH) {
    const token = readShareToken(/^[A-Za-z0-9_-]+/.exec(second)?.[0] ?? "");
    return token ? tokenSlot(token) : null;
  }
  const name = plainName(decodeURIComponent(first).replace(SUFFIX, ""));
  return name ? slotOf({ space: "plain", name }) : null;
};

/** Rendezvous hashing: adding a server moves only about 1/n of the slots. */
export const slotOwners = (servers: string[]): string[] =>
  Array.from({ length: SLOT_COUNT }, (_, slot) => {
    let best = servers[0] ?? "";
    let bestScore = -1;
    for (const server of servers) {
      const score = hash32(`${slot}@${server}`);
      if (score > bestScore) {
        best = server;
        bestScore = score;
      }
    }
    return best;
  });
