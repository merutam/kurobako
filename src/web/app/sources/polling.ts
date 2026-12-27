// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Items asked for again and again, where no WebSocket tells of changes.
import type { Raw, Watch } from "./mode-source";
import { Problem } from "./source";

export const watchPolling =
  ({
    request,
    path,
    every,
    embedded,
  }: {
    request: (url: string) => Promise<Response>;
    path: string;
    every: number;
    /** Those that came with the page. */
    embedded?: Raw[];
  }): Watch =>
  (onItems, onProblem) => {
    let gone = false;
    const look = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const items: Raw[] = await (await request(`${path}.json?summary`)).json();
        if (!gone) onItems(items, null);
      } catch (error) {
        const { message } = error as Error;
        if (!gone) onProblem(error instanceof Problem ? error : new Problem(message, true));
      }
    };
    if (embedded) onItems(embedded, null);
    else void look();
    const timer = setInterval(look, every);
    document.addEventListener("visibilitychange", look);
    return () => {
      gone = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  };
