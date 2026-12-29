// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A page of the site becomes a box without going to another: what one was sending is still in memory,
// whatever its size, and goes from the box. It is the app of the box's own page (entries/box.tsx),
// which a reload brings. Loaded only once something is sent.
import { render } from "preact";
import { App, type Start } from "./app";
import { marked, resumesStepping, stopsStepping } from "./lib/back";
import type { SiteConfig } from "./lib/site-config";
import { pathOf, sitePlaces } from "./lib/site-places";
import { siteSource } from "./sources/site";

const addressHere = () => window.location.href.slice(window.location.origin.length);

/** Once the page is itself again, forward leads to the box: its own page, from the server. */
let forward = () => {};

/** The box's styles beside the page's own, which are the ones in use until `use`. */
const boxStyles = async (href: string) => {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.media = "not all";
  link.href = href;
  await new Promise((resolve, reject) => {
    link.onload = resolve;
    link.onerror = () => {
      link.remove();
      reject(new Error("The box's styles did not load."));
    };
    document.head.append(link);
  });
  const own = [...document.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")].filter(
    (other) => other !== link && other.media !== "not all",
  );
  return {
    use() {
      link.media = "all";
      for (const other of own) other.media = "not all";
    },
    leave() {
      for (const other of own) other.media = "all";
      link.remove();
    },
  };
};

/** `leaves` and `returns` take the page's own part away and draw it again, for Back. */
export const becomeBox = async (
  { box, config, start }: { box: string; config: SiteConfig; start: Start },
  page: { styles: string; leaves: () => void; returns: () => void },
) => {
  const styles = await boxStyles(page.styles);
  // The question that was open steps back in the history: not after the box is in it.
  await stopsStepping();
  const before = addressHere();
  const title = document.title;
  const { className } = document.body;
  const scrolled = window.scrollY;
  const root = document.createElement("div");
  root.id = "app";

  window.removeEventListener("popstate", forward);
  page.leaves();
  const nodes = [...document.body.childNodes];
  if (marked()) window.history.replaceState(null, "", pathOf(box));
  else window.history.pushState(null, "", pathOf(box));
  const address = addressHere();
  document.body.replaceChildren(root);
  document.body.className = "";
  document.title = `/${box} · Kurobako`;
  styles.use();
  window.scrollTo(0, 0);
  resumesStepping();
  sitePlaces.remember(box);

  let gone = false;
  const moved = () => {
    const now = addressHere();
    if (now === address) return;
    // Another box's secret name, written in the address, or forward to a box one came back from.
    if (now !== before) return window.location.reload();
    gone = true;
    window.removeEventListener("popstate", moved);
    render(null, root);
    document.body.replaceChildren(...nodes);
    document.body.className = className;
    document.title = title;
    styles.leave();
    window.scrollTo(0, scrolled);
    forward = () => {
      if (addressHere() !== before) window.location.reload();
    };
    window.addEventListener("popstate", forward);
    page.returns();
  };
  window.addEventListener("popstate", moved);

  const draw = (source: Awaited<ReturnType<typeof siteSource>> | null | undefined, absent = "") => {
    if (!gone) {
      render(
        <App source={source} absent={absent} places={sitePlaces} start={{ ...start, box }} />,
        root,
      );
    }
  };
  draw(undefined);
  siteSource(box, config, null).then(draw, (error: Error) => draw(null, error.message));
};
