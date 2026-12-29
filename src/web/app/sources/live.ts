// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A box's queue as the site's WebSocket tells it, fetched whole only when something was missed.
import { applyQueueChange, type QueueChange } from "../../../protocol/queue";
import { onLeaving } from "../lib/leaving";
import type { Raw, Watch } from "./mode-source";
import { Problem } from "./source";

export type LiveConfig = {
  ping: string;
  pong: string;
  pingSeconds: number;
  hiddenCloseSeconds: number;
};
type Queue = { items: Raw[]; revision: number };
type Message =
  | { type: "ready"; revision: number }
  | ({ type: "change" } & QueueChange<Raw>)
  | { type: "viewers"; count: number };

const RECONNECT_FIRST_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;
/** Still here this long after setting out: nothing took this page's place, as with a download. */
const STAYING_MS = 5_000;

export const watchLive =
  ({
    path,
    request,
    live,
    embedded,
  }: {
    path: string;
    request: (url: string, options?: RequestInit) => Promise<Response>;
    live: LiveConfig;
    /** The queue that came with the page. */
    embedded: Queue | null;
  }): Watch =>
  (onItems, onProblem) => {
    let queue = embedded;
    /** Whether `queue` is what the server has: changes are applied only then. */
    let current = false;
    let pending: QueueChange<Raw>[] = [];
    let status: string | null = null;
    let socket: WebSocket | null = null;
    let pinging: ReturnType<typeof setInterval> | undefined;
    let reconnecting: ReturnType<typeof setTimeout> | undefined;
    let hiding: ReturnType<typeof setTimeout> | undefined;
    let delay = RECONNECT_FIRST_MS;
    let gone = false;
    /** The first of all, asked for beside the socket and not after it. */
    let loading: Promise<void> | null = null;
    /** On the way to another page, or behind it. */
    let away = false;
    let staying: ReturnType<typeof setTimeout> | undefined;

    const tell = () => {
      if (queue && !gone) onItems(queue.items, status);
    };
    const say = (next: string | null) => {
      if (next === status) return;
      status = next;
      tell();
    };
    const settle = (next: Queue) => {
      queue = next;
      current = true;
      const buffered = pending;
      pending = [];
      for (const change of buffered) apply(change);
      tell();
    };
    const load = async () => {
      current = false;
      try {
        const response = await request(`${path}.json?summary`, { cache: "no-store" });
        const revision = Number(response.headers.get("X-Queue-Revision") ?? 0);
        settle({ items: await response.json(), revision });
      } catch (error) {
        if (!gone) onProblem(new Problem((error as Error).message, true));
      }
    };
    const apply = (change: QueueChange<Raw>) => {
      const next = queue && applyQueueChange(queue, change);
      if (next) queue = next;
      else void load();
    };

    const connect = () => {
      clearTimeout(reconnecting);
      clearInterval(pinging);
      socket?.close();
      current = false;
      pending = [];
      const url = new URL(`${path}.live`, window.location.href);
      url.protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const mine = new WebSocket(url);
      socket = mine;
      mine.addEventListener("open", () => {
        delay = RECONNECT_FIRST_MS;
        say(null);
        // Keeps proxies from closing it; answered without waking the server.
        pinging = setInterval(() => {
          if (mine.readyState === WebSocket.OPEN) mine.send(live.ping);
        }, live.pingSeconds * 1000);
      });
      mine.addEventListener("message", ({ data }) => {
        if (data === live.pong || socket !== mine) return;
        let message: Message;
        try {
          message = JSON.parse(data);
        } catch {
          return;
        }
        if (message.type === "ready") {
          const { revision } = message;
          const check = () => {
            if (socket !== mine) return;
            if (queue?.revision === revision) settle(queue);
            else void load();
          };
          if (loading) void loading.then(check);
          else check();
        } else if (message.type === "change") {
          if (!current) pending.push(message);
          else {
            apply(message);
            tell();
          }
        } else if (message.type === "viewers") {
          say(message.count > 1 ? `${message.count} connected` : null);
        }
      });
      mine.addEventListener("close", () => {
        if (socket !== mine || gone || away) return;
        clearInterval(pinging);
        // Hidden pages close theirs, since each costs requests: nothing is wrong then.
        if (document.visibilityState !== "visible") return;
        if (!current) void load();
        say("offline");
        reconnecting = setTimeout(connect, delay);
        delay = Math.min(delay * 2, RECONNECT_MAX_MS);
      });
    };
    const visibility = () => {
      clearTimeout(hiding);
      if (document.visibilityState === "hidden") {
        hiding = setTimeout(
          () => socket?.close(1000, "Tab hidden"),
          live.hiddenCloseSeconds * 1000,
        );
      } else if (!away && (!socket || socket.readyState >= WebSocket.CLOSING)) connect();
    };
    const comeBack = () => {
      if (!away) return;
      away = false;
      clearTimeout(staying);
      if (document.visibilityState === "visible") connect();
    };
    const stopLeaving = onLeaving(() => {
      away = true;
      clearTimeout(reconnecting);
      clearInterval(pinging);
      clearTimeout(staying);
      staying = setTimeout(comeBack, STAYING_MS);
      const last = socket;
      if (!last || last.readyState === WebSocket.CLOSED) return Promise.resolve();
      return new Promise((resolve) => {
        // The browser lets go of it just after it says so.
        last.addEventListener("close", () => setTimeout(resolve), { once: true });
        last.close(1000, "Page left");
      });
    });

    tell();
    connect();
    if (!queue) {
      loading = load().finally(() => {
        loading = null;
      });
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pageshow", comeBack);
    return () => {
      gone = true;
      clearTimeout(hiding);
      clearTimeout(reconnecting);
      clearInterval(pinging);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pageshow", comeBack);
      clearTimeout(staying);
      stopLeaving();
      socket?.close();
    };
  };
