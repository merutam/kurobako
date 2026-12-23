// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { element, setBusy } from "../../lib/common.js";
import { createComposer } from "./composer.js";
import { createPageTools } from "./page-tools.js";
import { createSendSettings } from "./send-settings.js";
import { createSending } from "./sending.js";
import { createWritingMode } from "./writing-mode.js";

/** A lone address is called by itself, not by its words with the marks taken out. */
const isAddress = (text) => /^\s*https?:\/\/\S+\s*$/i.test(text);

/*
 * What the composer holds decides the send: one text is a text item, files
 * are an item each, anything else one bundle (see protocol/bundle.js).
 * This wires the composer's parts together and owns sending; an item is
 * edited in its own place (item-editor.js).
 */
export const createForms = ({ status, writeHeaders, refreshUnlessLive }) => {
  const sendForm = element("#send-form");
  const sendButton = element("#send-button");
  const summary = element("#send-summary");
  let mode = null;
  let config = null;
  /** This device's push ID, from the page (lib/push.js). */
  let pushSkip = null;

  /** Encrypted files grow a little; the server's limit applies to what it receives. */
  const fileLimit = () => mode.fileLimit(config.maxFileBytes);
  const settings = createSendSettings();

  const part = (id) => element(`#${id}`);
  const { files, text, bundle } = createComposer({
    part,
    status,
    config: () => config,
    limit: fileLimit,
    onChange: () => showSummary(),
  });
  const writing = createWritingMode({
    form: sendForm,
    part,
    ...text.surface,
    close: element("#writing-close"),
    footer: sendForm.querySelector(".form-footer"),
  });
  const sending = createSending({
    status,
    mode: () => mode,
    config: () => config,
    settings: () => ({ ...settings.values(), pushSkip }),
    fileLimit,
  });
  const pageTools = createPageTools({
    status,
    mode: () => mode,
    writeHeaders,
    refreshUnlessLive,
  });

  const sendKind = () => {
    const texts = text.filled().length;
    const count = files.count();
    if (!texts && !count) return null;
    if (texts === 1 && !count) return "text";
    if (!texts) return "files";
    return "bundle";
  };
  const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
  const showSummary = () => {
    const texts = text.filled().length;
    const count = files.count();
    const kind = sendKind();
    summary.textContent =
      kind === "bundle"
        ? `Bundle: ${[texts && plural(texts, "text"), count && plural(count, "file")].filter(Boolean).join(", ")}.`
        : kind === "files" && count > 1
          ? `${plural(count, "file")}, one item each.`
          : "";
  };

  const clearComposer = () => {
    files.clear();
    text.clear();
  };

  /** Nothing is sent until Send. */
  const takeShare = ({ title, text: shared, url, files: sharedFiles }) => {
    const body = url && !shared.includes(url) ? [shared, url].filter(Boolean).join("\n\n") : shared;
    const tab = text.newTab();
    tab.text = body;
    if (title && body) text.rename(tab, title);
    files.set(sharedFiles);
    text.replace([tab], body || !sharedFiles.length ? 0 : "files");
    text.suggestName();
    sendForm.scrollIntoView({ block: "start" });
  };

  const send = async (kind) => {
    if (kind === "text") {
      const [tab] = text.filled();
      const named = !(tab.automatic && isAddress(tab.text));
      return sending.sendText(tab.text, named ? text.fileNameOf(tab) : undefined);
    }
    if (kind === "files") return sending.sendFiles(files.list(), files.set);
    return sending.sendBundle(await bundle());
  };

  sendForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    // What a send says (sent, or why not) shows on the page.
    writing.leave();
    text.save();
    text.suggestName();
    const kind = sendKind();
    if (!kind) {
      status.error("Nothing to send: write a text or add files.");
      return;
    }
    setBusy(sendForm, true);
    try {
      const message = await send(kind);
      clearComposer();
      status.success(message);
    } catch (error) {
      status.error(error.message);
    } finally {
      setBusy(sendForm, false);
      await refreshUnlessLive();
    }
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted && mode) files.show();
  });

  return {
    setMode(value) {
      mode = value;
      sendButton.disabled = false;
    },
    setConfig(value) {
      config = value;
    },
    setPushSkip(value) {
      pushSkip = value;
    },
    showPage() {
      pageTools.showPage();
      // A reload may keep files picked before without saying so.
      files.show();
    },
    takeShare,
  };
};
