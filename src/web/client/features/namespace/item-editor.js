// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Editing an item where it is: its row gives way to a copy of the send
// form's composer, its name where the tabs are, [cancel] and Save under it. What the send
// form holds is left alone. A phone gives the editor the whole screen
// (writing-mode.js), and Back cancels.
import { defaultTextName, suggestedTextFileBase } from "../../../../sdk/k.mjs";
import { element, setBusy } from "../../lib/common.js";
import { confirmAction } from "../../lib/dialog.js";
import { h } from "../../shared/dom.js";
import { openBundle } from "./bundle-compose.js";
import { createComposer } from "./composer.js";
import { checkTextSize } from "./sending.js";
import { createWritingMode } from "./writing-mode.js";

const PREFIX = "edit-";
const REFERENCES = ["for", "aria-controls", "aria-describedby", "aria-labelledby"];

/** The form with its own IDs, without what only sending needs. */
const copyOf = (form) => {
  const copy = form.cloneNode(true);
  copy.querySelector(".form-footer").remove();
  for (const node of [copy, ...copy.querySelectorAll("*")]) {
    if (node.id) node.id = PREFIX + node.id;
    for (const name of REFERENCES) {
      if (node.hasAttribute(name)) node.setAttribute(name, PREFIX + node.getAttribute(name));
    }
  }
  return copy;
};

/**
 * Made before the send form is wired: it copies the server's markup.
 * `onClosed` lets the list render the item again.
 */
export const createItemEditor = ({ status, refreshUnlessLive, onClosed }) => {
  const list = element("#items");
  const template = copyOf(element("#send-form"));
  let mode = null;
  let config = null;
  let parts = null;
  /** The item being edited, and what it was, to save only what changed. */
  let editing = null;
  let opening = false;

  const rowOf = (id) => list.querySelector(`:scope > [data-id="${CSS.escape(id)}"]`);
  const state = () => {
    const { files, text, name } = parts;
    text.save();
    return JSON.stringify([
      name.value.trim(),
      text.contents(),
      files.list().map((file) => [file.name, file.size]),
    ]);
  };
  const changed = () => state() !== editing.before;

  /** A text without a name of its own is called by its first words: the field stays empty. */
  const showName = () => {
    const { name, text } = parts;
    if (!editing?.isText || document.activeElement === name) return;
    const [tab] = text.tabs();
    name.value = tab.automatic && !tab.language ? "" : text.fileNameOf(tab);
  };
  const takeName = () => {
    const { name, text } = parts;
    if (editing?.isText) text.renameShown(name.value);
  };

  const close = ({ back = true } = {}) => {
    const { id } = editing.entry.item;
    const { form, writing, files, text } = parts;
    writing.leave({ back });
    const row = form.parentElement;
    editing = null;
    form.remove();
    row?.classList.remove("editing");
    files.clear();
    text.clear();
    void Promise.resolve(onClosed()).then(() => {
      const shown = rowOf(id);
      shown?.scrollIntoView({ block: "nearest" });
      shown?.querySelector('[data-action="edit"]')?.focus({ preventScroll: true });
    });
  };

  /** Asks only when something would be lost. Whether the editor is free now. */
  const drop = async (options) => {
    if (!editing) return true;
    const current = editing;
    if (
      changed() &&
      !(await confirmAction({
        title: "Drop your changes?",
        subject: current.entry.info.title,
        message: "The item stays as it was.",
        confirm: "Drop",
        destructive: true,
      }))
    )
      return false;
    if (editing === current) close(options);
    return true;
  };

  /** At the version it was opened at, so a concurrent edit is never overwritten. */
  const save = async () => {
    const { text, bundle, name } = parts;
    const { entry, isText, original } = editing;
    const texts = text.filled();
    if (!isText) {
      if (!texts.length) throw new Error("A bundle keeps at least one text.");
      const file = await bundle();
      status.progress("Saving…");
      await mode.editFile(entry.item, file);
      return;
    }
    if (!texts.length) throw new Error("Nothing to save: write a text.");
    const [tab] = texts;
    checkTextSize(tab.text, config.maxTextBytes);
    const shown = name.value.trim() ? text.fileNameOf(tab) : "";
    status.progress("Saving…");
    await mode.editText(entry.item, tab.text, {
      original,
      title: shown === editing.name ? null : shown,
    });
  };

  const create = () => {
    const form = template;
    const part = (id) => form.querySelector(`#${PREFIX}${id}`);
    const cancel = h("button", { type: "button", class: "tertiary footer-start" }, "cancel");
    const name = h("input", {
      type: "text",
      class: "editor-name",
      "aria-label": "Name",
      placeholder: "Name (optional)",
      maxlength: 100,
      spellcheck: "false",
      autocomplete: "off",
    });
    const submit = h("button", { type: "submit", class: "primary" }, "Save");
    const fieldset = form.querySelector("fieldset");
    // Where the send form has its tabs: one text's name looks like the one tab shown.
    const tabs = form.querySelector(".composer-tabs");
    tabs.prepend(name);
    fieldset.append(h("div", { class: "form-footer" }, cancel, submit));

    const { files, text, bundle } = createComposer({
      part,
      status,
      config: () => config,
      limit: () => mode.fileLimit(config.maxFileBytes),
      onChange: showName,
      holdsFiles: () => !editing?.isText,
      remember: false,
    });
    const writing = createWritingMode({
      form,
      part,
      ...text.surface,
      onBack: () => {
        if (!changed()) {
          close({ back: false });
          return;
        }
        // Still here until they say so.
        writing.hold();
        void drop();
      },
    });

    name.addEventListener("focus", text.loadLanguages);
    name.addEventListener("change", takeName);
    name.addEventListener("blur", showName);
    cancel.addEventListener("click", () => void drop());
    form.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (form.querySelector(":popover-open")) return;
      event.preventDefault();
      void drop();
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      takeName();
      text.save();
      if (!changed()) {
        close();
        return;
      }
      setBusy(form, true);
      let saved = false;
      try {
        await save();
        saved = true;
      } catch (error) {
        status.error(error.message);
      }
      setBusy(form, false);
      if (!saved) {
        text.focus({ preventScroll: true });
        return;
      }
      status.success("Saved.");
      close();
      await refreshUnlessLive();
    });
    return { form, files, text, bundle, writing, name, tabs };
  };

  /** What the editor starts from. */
  const read = async ({ item, info }) => {
    const { text } = parts;
    if (info.isBundle) {
      const bundle = openBundle(new Uint8Array(await (await mode.loadBlob(item)).arrayBuffer()));
      return {
        isText: false,
        tabs: bundle.texts.map((held) => text.tabOf(held.path, held.text)),
        files: bundle.files,
      };
    }
    const original = await mode.loadText(item);
    const automatic = info.title === defaultTextName(original);
    const tab = automatic
      ? { base: suggestedTextFileBase(original), language: "", text: original, automatic }
      : text.tabOf(info.title, original);
    return {
      isText: true,
      original,
      name: automatic ? "" : text.fileNameOf(tab),
      tabs: [tab],
      files: [],
    };
  };

  window.addEventListener("beforeunload", (event) => {
    if (editing && changed()) event.preventDefault();
  });

  return {
    setMode(value) {
      mode = value;
    },
    setConfig(value) {
      config = value;
    },
    /** The list keeps this item's row as it is meanwhile. */
    editingId: () => editing?.entry.item.id ?? null,
    async edit(entry) {
      if (opening) return;
      opening = true;
      try {
        parts ??= create();
        if (!(await drop())) return;
        const { tabs, files: held, ...rest } = await read(entry);
        const row = rowOf(entry.item.id);
        if (!row) throw new Error("That item is gone.");
        editing = { entry, ...rest };
        const { form, files, text, writing, name, tabs: bar } = parts;
        name.hidden = !rest.isText;
        bar.role = rest.isText ? "group" : "tablist";
        bar.ariaLabel = rest.isText ? "Text" : "Bundle";
        form.classList.toggle("one-text", rest.isText);
        for (const video of row.querySelectorAll("video, audio")) video.pause();
        row.classList.add("editing");
        row.append(form);
        files.set(held);
        text.replace(tabs);
        showName();
        editing.before = state();
        writing.begin();
        text.focus({ preventScroll: true });
        if (!writing.isOpen()) form.scrollIntoView({ block: "nearest" });
      } catch (error) {
        status.error(error.message);
      } finally {
        opening = false;
      }
    },
  };
};
