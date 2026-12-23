// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { readBundle } from "../../../protocol/bundle.js";
import { h } from "../shared/dom.js";
import { formatBytes } from "../shared/format.js";
import { objectAddress, SVG_TYPE, svgAddress } from "./addresses.js";
import { highlightedText } from "./items.js";
import { isMarkdown, loadMarkdown } from "./markdown.js";

const decoder = new TextDecoder();

/** Panels are made on first showing, so unseen tabs cost nothing. */
const tabbed = (tabs, { label }) => {
  const panels = new Map();
  const panel = h("div", { class: "tab-panel", role: tabs.length > 1 ? "tabpanel" : undefined });
  const buttons = tabs.map(([name], index) =>
    h("button", { type: "button", role: "tab", "aria-selected": "false", "data-tab": index }, name),
  );
  const show = (index) => {
    for (const [other, button] of buttons.entries()) {
      button.setAttribute("aria-selected", String(other === index));
      button.tabIndex = other === index ? 0 : -1;
    }
    if (!panels.has(index)) panels.set(index, tabs[index][1]());
    panel.replaceChildren(panels.get(index));
  };
  for (const [index, button] of buttons.entries()) {
    button.addEventListener("click", () => show(index));
    button.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      const next = (index + step + buttons.length) % buttons.length;
      buttons[next].focus();
      show(next);
    });
  }
  show(0);
  return h(
    "div",
    { class: "tabbed" },
    tabs.length > 1
      ? h("div", { class: "tabs", role: "tablist", "aria-label": label }, buttons)
      : null,
    panel,
  );
};

/** Text that Markdown would show otherwise than as written. */
const MARKDOWN = /^ {0,3}(?:#{1,6} |[-*+] |\d+[.)] |> |```|\|.*\|)|\*\*\S|\]\(|`[^`\n]+`/m;

/**
 * A text to read, whole: Markdown also rendered, one press away (`rendered`:
 * at first), and one taller than its box can be opened to its full height.
 */
export const textView = (
  text,
  name,
  { resolve = () => null, onError = () => {}, rendered = false } = {},
) => {
  const holder = h("div", { class: "text-holder" });
  const whole = h(
    "button",
    { type: "button", class: "tertiary", "aria-pressed": "false", hidden: true },
    "show all",
  );
  whole.addEventListener("click", () => {
    const all = holder.classList.toggle("whole");
    whole.textContent = all ? "show less" : "show all";
    whole.setAttribute("aria-pressed", String(all));
    if (!all) holder.scrollIntoView({ block: "nearest" });
  });
  // Offered only when some of it is out of sight; measured again as widths change.
  new ResizeObserver(() => {
    const box = holder.querySelector(".text-box");
    if (!holder.classList.contains("whole"))
      whole.hidden = !box || box.scrollHeight <= box.clientHeight + 1;
  }).observe(holder);

  let source = null;
  const showSource = () => {
    source ??= highlightedText(text, name);
    holder.replaceChildren(source);
  };
  let page = null;
  const showPage = () => {
    if (page) {
      holder.replaceChildren(page);
      return;
    }
    loadMarkdown().then(
      (renderMarkdown) => {
        page = renderMarkdown(text, { resolve });
        if (rendered) showPage();
      },
      // Unrendered, it still reads.
      (error) => {
        showSource();
        onError(error.message);
      },
    );
  };

  const tools = h("p", { class: "text-tools" });
  if (isMarkdown(name) && (rendered || MARKDOWN.test(text))) {
    const label = rendered ? "source" : "preview";
    const toggle = h(
      "button",
      { type: "button", class: "tertiary", "aria-pressed": "false" },
      label,
    );
    toggle.addEventListener("click", () => {
      rendered = !rendered;
      toggle.setAttribute("aria-pressed", String(toggle.getAttribute("aria-pressed") !== "true"));
      if (rendered) showPage();
      else showSource();
    });
    tools.append(toggle);
  }
  tools.append(whole);
  if (rendered) showPage();
  else showSource();
  return h("div", { class: "text-view" }, holder, tools);
};

/** The caller frees the file addresses along with its own. */
export const bundleView = (bytes, { objectUrl = objectAddress, onError = () => {} } = {}) => {
  const { main, entries } = readBundle(bytes);
  const urls = new Map();
  const urlOf = (entry) => {
    if (!urls.has(entry.path)) {
      urls.set(
        entry.path,
        entry.type === SVG_TYPE
          ? svgAddress(entry.bytes)
          : objectUrl(new Blob([entry.bytes], { type: entry.type })),
      );
    }
    return urls.get(entry.path);
  };
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));
  // Only by path, so this shows what any Markdown viewer shows once the tar is extracted.
  const resolve = (path) => {
    const entry = byPath.get(path);
    return entry ? { url: urlOf(entry), type: entry.type, name: entry.path } : null;
  };

  const texts = entries.filter((entry) => entry.text);
  texts.sort((a, b) => (a.path === main ? -1 : b.path === main ? 1 : 0));
  const files = entries.filter((entry) => !entry.text);

  const tabs = texts.map((entry) => [
    entry.path,
    () => {
      const text = decoder.decode(entry.bytes);
      return textView(text, entry.path, { resolve, onError, rendered: isMarkdown(entry.path) });
    },
  ]);
  if (files.length) {
    tabs.push([
      `files (${files.length})`,
      () =>
        h(
          "ul",
          { class: "file-list bundle-files" },
          files.map((entry) =>
            h(
              "li",
              {},
              h(
                "a",
                { class: "file-name", href: urlOf(entry), download: entry.path.split("/").pop() },
                entry.path,
              ),
              h("span", { class: "file-size" }, formatBytes(entry.bytes.length)),
            ),
          ),
        ),
    ]);
  }
  return h("div", { class: "bundle" }, tabbed(tabs, { label: "Bundle contents" }));
};
