// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A select's list drawn by the site instead of the system: a word in brackets
// that opens a popup of ruled rows. The select stays, unseen: it holds the
// options and the value, tells of a pick with its own "change", and is what
// shows without this script.
import { h } from "../shared/dom.js";

let pickers = 0;

/** `onOpen` runs as the list opens. Call `sync` after changing the select from a script. */
export const createPicker = (select, { onOpen = () => {} } = {}) => {
  const id = `picker-${++pickers}`;
  const label = select.labels[0];
  const name =
    select.getAttribute("aria-label") ?? label?.firstChild?.textContent.trim() ?? "Options";
  const list = h("div", {
    id: `${id}-list`,
    class: "picker-list",
    role: "listbox",
    popover: "auto",
    "aria-label": name,
  });
  const button = h("button", {
    id,
    type: "button",
    class: "tertiary picker",
    title: name,
    "aria-haspopup": "listbox",
    "aria-expanded": "false",
  });
  button.popoverTargetElement = list;
  // Where anchoring is unknown, the list stays centered.
  button.style.setProperty("anchor-name", `--${id}`);
  list.style.setProperty("position-anchor", `--${id}`);

  const isOpen = () => list.matches(":popover-open");
  const chosen = () => list.querySelector('[aria-selected="true"]') ?? list.firstElementChild;
  const focus = (option) => {
    option?.focus();
    option?.scrollIntoView({ block: "nearest" });
  };

  const showOptions = () => {
    list.replaceChildren(
      ...[...select.options].map((option) =>
        h(
          "button",
          {
            type: "button",
            class: "picker-option",
            role: "option",
            tabindex: -1,
            "data-value": option.value,
            "aria-selected": String(option.selected),
          },
          option.textContent,
        ),
      ),
    );
  };
  const sync = () => {
    const value = select.selectedOptions[0]?.textContent.trim() ?? "";
    if (button.textContent !== value) button.textContent = value;
    button.setAttribute("aria-label", `${name}: ${value}`);
    button.disabled = select.disabled;
    if (!isOpen()) return;
    showOptions();
    focus(chosen());
  };

  list.addEventListener("beforetoggle", (event) => {
    if (event.newState !== "open") return;
    showOptions();
    onOpen();
  });
  list.addEventListener("toggle", () => {
    button.setAttribute("aria-expanded", String(isOpen()));
    if (isOpen()) focus(chosen());
  });
  list.addEventListener("click", (event) => {
    const option = event.target.closest("[data-value]");
    if (!option) return;
    list.hidePopover();
    button.focus();
    if (option.dataset.value === select.value) return;
    select.value = option.dataset.value;
    sync();
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });

  let typed = "";
  let typedAt = 0;
  /** As in the system's own list: what is typed finds the option that starts so. */
  const find = (options, at, key) => {
    const now = Date.now();
    typed = now - typedAt > 700 ? key : typed + key;
    typedAt = now;
    const order = [...options.slice(at + (typed.length === 1 ? 1 : 0)), ...options];
    return order.find((option) => option.textContent.toLowerCase().startsWith(typed));
  };
  list.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const options = [...list.children];
    const at = options.indexOf(document.activeElement);
    const next = {
      ArrowDown: options[Math.min(at + 1, options.length - 1)],
      ArrowUp: options[Math.max(at - 1, 0)],
      Home: options[0],
      End: options.at(-1),
    }[event.key];
    if (next) focus(next);
    // A space picks, unless it is part of what is being typed.
    else if (event.key.length === 1 && (event.key !== " " || Date.now() - typedAt < 700))
      focus(find(options, at, event.key.toLowerCase()));
    else if (event.key === "Tab") list.hidePopover();
    else return;
    if (event.key !== "Tab") event.preventDefault();
  });
  button.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    list.showPopover();
  });

  if (label) label.htmlFor = id;
  select.hidden = true;
  select.after(button, list);
  select.addEventListener("change", sync);
  // A page brought back from history may keep what was picked before.
  window.addEventListener("pageshow", sync);
  sync();
  return { sync };
};
