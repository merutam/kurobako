// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { h } from "../shared/dom.js";
import { highlighter, withHighlighter } from "./highlight.js";
import { highlightedCode, MAX_HIGHLIGHT_CHARACTERS } from "./items.js";
import { addressAt, markAddresses } from "./links.js";

// The textarea keeps selection, forms and accessibility; a copy below only
// paints colors. As in GNOME's Text Editor: no line numbers, every line
// wraps, and the box grows with the text up to its CSS max-height.

const PREFERRED_EXTENSIONS = {
  bash: "sh",
  csharp: "cs",
  javascript: "js",
  kotlin: "kt",
  markdown: "md",
  objectivec: "m",
  perl: "pl",
  python: "py",
  ruby: "rb",
  rust: "rs",
  typescript: "ts",
  vbnet: "vb",
  xml: "html",
  yaml: "yml",
};

export { MAX_HIGHLIGHT_CHARACTERS };

const languageOptions = (selected) => {
  const hljs = highlighter();
  const options = [h("option", { value: "" }, "Plain text")];
  for (const language of hljs?.listLanguages() ?? []) {
    // Already first, above.
    if (language === "plaintext") continue;
    const details = hljs.getLanguage(language);
    const extension = PREFERRED_EXTENSIONS[language] ?? language;
    // The name alone: the tab's file name already shows the extension.
    options.push(h("option", { value: extension }, details?.name ?? language));
  }
  if (selected && !options.some((option) => option.value === selected)) {
    // Before the highlighter loads, the server's own name for the default.
    const name = hljs?.getLanguage(selected)?.name ?? (selected === "md" ? "Markdown" : null);
    options.splice(1, 0, h("option", { value: selected }, name ?? `.${selected}`));
  }
  return options;
};

/**
 * Returns what loads the whole list, for when someone opens the picker: it
 * needs highlight.js, so until then it holds Plain text and the chosen language.
 */
export const fillLanguages = (select, selected, onFill) => {
  // Later fills keep what has been picked since.
  let first = true;
  const fill = () => {
    const value = first ? selected : select.value || selected;
    first = false;
    select.replaceChildren(...languageOptions(selected));
    select.value = value;
  };
  fill();
  let whole = Boolean(highlighter());
  return () => {
    if (whole) return;
    withHighlighter(() => {
      if (whole) return;
      whole = true;
      fill();
      onFill();
    });
  };
};

/** The textarea's letters are transparent, so the copy must follow every keystroke. */
export const createTextEditor = (textarea, { title = () => "" } = {}) => {
  const highlight = h("pre", { class: "text-editor-highlight", "aria-hidden": "true" });
  const emptySelection = h("div", { class: "text-editor-selection", "aria-hidden": "true" });
  const editor = h("div", { class: "text-editor" }, highlight, textarea, emptySelection);
  const position = h("span", { class: "text-editor-position", "aria-hidden": "true" });
  let lineStarts = [0];
  let large = false;
  let colorTimer = null;
  let frame = null;
  let positionFrame = null;
  /** Expensive coloring waits until typing pauses. */
  let slow = false;

  // The contents, not their <pre>: its scrollTop would clamp before the textarea's.
  const syncScroll = () => {
    const code = highlight.firstElementChild;
    if (code) code.style.transform = `translateY(${-textarea.scrollTop}px)`;
  };
  // The textarea's scrollbar narrows its text, so the copy wraps at its width.
  const measureTextWidth = () => {
    const style = getComputedStyle(textarea);
    const width =
      textarea.clientWidth -
      Number.parseFloat(style.paddingLeft) -
      Number.parseFloat(style.paddingRight);
    editor.style.setProperty("--text-width", `${width}px`);
  };

  /**
   * As tall as the text, between the CSS min-height and max-height. Measured
   * on the colored copy, so the page never shrinks under the reader to measure.
   * A filled editor (`.fill`) takes the height its parent gives it.
   */
  const fitHeight = () => {
    if (editor.classList.contains("fill") || editor.hidden) {
      editor.style.height = "";
      return;
    }
    const style = getComputedStyle(textarea);
    const padding = Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom);
    const code = highlight.firstElementChild;
    const content = large || !code ? textarea.scrollHeight : code.offsetHeight + padding;
    const frameHeight = editor.offsetHeight - editor.clientHeight;
    editor.style.height = `${Math.ceil(content + frameHeight)}px`;
  };

  const paint = (colored) => {
    const text = textarea.value;
    if (large) {
      highlight.replaceChildren();
      fitHeight();
      return;
    }
    const source = title();
    let code;
    if (colored && source) {
      const started = performance.now();
      code = highlightedCode(text, source, markAddresses);
      slow = performance.now() - started > 12;
    } else {
      code = h("code", { class: "hljs" }, text);
      markAddresses(code);
    }
    // Keeps the last empty line visible when the textarea scrolls to the bottom.
    if (text.endsWith("\n") || !text) code.append(" ");
    highlight.replaceChildren(code);
    syncScroll();
    fitHeight();
  };

  const refresh = ({ immediate = false } = {}) => {
    const text = textarea.value;
    const starts = [0];
    for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) {
      starts.push(at + 1);
    }
    lineStarts = starts;
    large = text.length > MAX_HIGHLIGHT_CHARACTERS;
    editor.classList.toggle("large-text", large);
    measureTextWidth();
    clearTimeout(colorTimer);
    if (immediate) {
      cancelAnimationFrame(frame);
      frame = null;
      paint(true);
      updatePosition();
      return;
    }
    if (frame === null) {
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!slow) {
          paint(true);
          return;
        }
        paint(false);
        colorTimer = setTimeout(() => paint(true), 400);
      });
    }
    updatePosition();
  };

  const lineAt = (offset) => {
    let low = 0;
    let high = lineStarts.length;
    while (low + 1 < high) {
      const middle = Math.floor((low + high) / 2);
      if (lineStarts[middle] <= offset) low = middle;
      else high = middle;
    }
    return low;
  };

  /** Each offset's place in the copy's text nodes, found in one walk. */
  const pointsAt = (offsets) => {
    const code = highlight.firstElementChild;
    if (!code) return [];
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
    const points = [];
    let passed = 0;
    let index = 0;
    for (let node = walker.nextNode(); node && index < offsets.length; node = walker.nextNode()) {
      const length = node.data.length;
      while (index < offsets.length && offsets[index] < passed + length) {
        points.push([node, offsets[index] - passed]);
        index += 1;
      }
      passed += length;
    }
    return points;
  };
  // Browsers paint no selection on an empty line; with the letters hidden,
  // a selected blank line would look unselected. The copy shows where it is.
  const showEmptySelection = () => {
    const { selectionStart: start, selectionEnd: end } = textarea;
    if (start === end || large || document.activeElement !== textarea) {
      emptySelection.replaceChildren();
      return;
    }
    const offsets = [];
    const last = Math.min(lineAt(end), lineStarts.length - 2);
    for (let row = lineAt(start); row <= last && offsets.length < 500; row += 1) {
      const newline = lineStarts[row];
      if (lineStarts[row + 1] === newline + 1 && newline >= start && newline < end) {
        offsets.push(newline);
      }
    }
    const style = getComputedStyle(textarea);
    const lineHeight = Number.parseFloat(style.lineHeight);
    const box = editor.getBoundingClientRect();
    const left = Number.parseFloat(style.paddingLeft);
    const range = document.createRange();
    const markers = [];
    for (const [node, offset] of pointsAt(offsets)) {
      // The line's own newline: a collapsed range there measures nothing.
      range.setStart(node, offset);
      range.setEnd(node, offset + 1);
      const glyph = range.getBoundingClientRect();
      // As tall as the letters, centered in its line.
      const top = glyph.top + glyph.height / 2 - lineHeight / 2 - box.top - editor.clientTop;
      if (top + lineHeight < 0 || top > editor.clientHeight) continue;
      const marker = h("span", { class: "text-editor-selected-empty-line" });
      marker.style.top = `${top}px`;
      marker.style.left = `${left}px`;
      marker.style.height = `${lineHeight}px`;
      markers.push(marker);
    }
    emptySelection.replaceChildren(...markers);
  };
  const showPosition = () => {
    positionFrame = null;
    const { selectionStart: start, selectionEnd: end } = textarea;
    const caret = textarea.selectionDirection === "backward" ? start : end;
    const index = lineAt(caret);
    const line = index + 1;
    const column = caret - lineStarts[index] + 1;
    const selected = end - start;
    position.textContent = `Ln ${line}, Col ${column}${selected ? ` (${selected})` : ""}`;
    position.title = `Line ${line}, column ${column}${selected ? `, ${selected} selected` : ""}`;
    showEmptySelection();
  };
  const updatePosition = () => {
    if (positionFrame === null) positionFrame = requestAnimationFrame(showPosition);
  };

  textarea.spellcheck = false;
  textarea.setAttribute("wrap", "soft");
  textarea.addEventListener("input", () => refresh());
  // A new width rewraps every line, and the scrollbar coming or going changes it.
  let width = 0;
  new ResizeObserver(() => {
    if (textarea.clientWidth === width) return;
    width = textarea.clientWidth;
    refresh();
  }).observe(textarea);
  textarea.addEventListener("scroll", () => {
    syncScroll();
    updatePosition();
  });
  // Phone keyboards compose before telling the page: the textarea shows its own
  // letters meanwhile, since the colored copy cannot follow.
  textarea.addEventListener("compositionstart", () => editor.classList.add("composing"));
  textarea.addEventListener("compositionupdate", () => refresh());
  textarea.addEventListener("compositionend", () => {
    editor.classList.remove("composing");
    refresh({ immediate: true });
  });
  for (const type of ["input", "click", "keyup", "select", "focus", "blur"]) {
    textarea.addEventListener(type, updatePosition);
  }
  document.addEventListener("selectionchange", () => {
    if (document.activeElement === textarea) updatePosition();
  });
  // As in code editors: a plain click must still place the caret.
  textarea.addEventListener("click", (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    const caret = textarea.selectionStart;
    const start = lineStarts[lineAt(caret)];
    const end = textarea.value.indexOf("\n", start);
    const line = textarea.value.slice(start, end === -1 ? undefined : end);
    const href = addressAt(line, caret - start);
    if (href) window.open(href, "_blank", "noopener,noreferrer");
  });
  textarea.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      textarea.form?.requestSubmit();
    }
  });
  refresh({ immediate: true });
  showPosition();
  return {
    editor,
    refresh,
    position,
    /** Fills its parent (true) or grows with its text (false). */
    setFill(fill) {
      editor.classList.toggle("fill", fill);
      fitHeight();
    },
  };
};
