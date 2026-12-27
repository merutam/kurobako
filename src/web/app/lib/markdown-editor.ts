// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// biome-ignore-all lint/style/noNonNullAssertion: places in its own lines, which are there.

// Writing Markdown: the line under the cursor (or the lines of the selection) shows as it is written,
// the others as they will look. The <textarea> stays the one with the text: whoever has it reads it
// there, and hears its "input". It is out of sight, and what focuses it lands here.
// Typing, Enter, deleting, pasting and undo are done here on the plain text; what a phone's keyboard
// composes (suggestions, accents) the browser writes, and it is read back.
//
// From yami (its social/markdown/editor.ts), without the marks of its own. It loads apart, with the
// first text to write in Markdown (components/text-field.tsx).
type Snap = { v: string; a: number; b: number };
type Ed = HTMLDivElement & {
  _ta: HTMLTextAreaElement;
  _L: string[];
  _u: Snap[];
  _r: Snap[];
  _act: string | null;
  _lk?: string;
  _lt?: number;
  _comp?: boolean;
  _done?: boolean;
  /** Ends what listens to its textarea. */
  _end: AbortController;
};
type Ta = HTMLTextAreaElement & { _ed?: Ed };

/** Which lines are what, and their HTML (markdown.ts): given, so that a page has them once. */
type Language = {
  kindsOf: (lines: readonly string[]) => string[];
  lineHtml: (line: string, kind: string) => string;
};
let language: Language;
const state = { src: false, drag: false };
const ZW = /​/g;

// Position in a formatted line -> position in its Markdown: the visible letters are matched to the source's, in order.
function rawCol(raw: string, vis: string, k: number): number {
  if (k <= 0) return 0;
  if (k >= vis.length) return raw.length;
  let j = 0;
  let last = 0;
  for (let n = 0; n < k; n++) {
    let f = raw.indexOf(vis[n]!, j);
    if (f < 0 || f - j > 12) f = -1;
    if (f >= 0) {
      last = f;
      j = f + 1;
    } else last = j ? j - 1 : 0;
  }
  return last + 1;
}

const isEd = (el: unknown): el is Ed =>
  el instanceof HTMLElement && el.classList.contains("md-editor");
const lineRaw = (ed: Ed, el: Element) =>
  el.classList.contains("raw")
    ? (el.textContent ?? "").replace(ZW, "")
    : (ed._L[+(el as HTMLElement).dataset.i!] ?? el.textContent ?? "");

function lineStart(ed: Ed, i: number): number {
  let s = 0;
  for (let j = 0; j < i; j++) s += lineRaw(ed, ed.children[j]!).length + 1;
  return s;
}

function render(ed: Ed, keepSel?: boolean, blurred?: boolean) {
  const ta = ed._ta;
  const v = ta.value;
  const lines = v.split("\n");
  const kinds = language.kindsOf(lines);
  const focused = !blurred && document.activeElement === ed;
  let la = -1;
  let lb = -1;
  if (focused) {
    la = v.slice(0, ta.selectionStart).split("\n").length - 1;
    lb = v.slice(0, ta.selectionEnd).split("\n").length - 1;
  }
  ed._L = lines;
  ed._act = focused ? `${la}:${lb}` : null;
  ed.innerHTML = lines
    .map((l, i) => {
      const raw = state.src || (i >= la && i <= lb);
      const k = kinds[i]!;
      return `<div class="md-line${k ? ` ${k}` : ""}${raw ? " raw" : ""}" data-i="${i}">${raw ? language.lineHtml(l, "code") : language.lineHtml(l, k)}</div>`;
    })
    .join("");
  ed.classList.toggle("empty", !v);
  ed.classList.toggle("source", state.src);
  if (keepSel && focused) setSel(ed, ta.selectionStart, ta.selectionEnd);
}

function pos(ed: Ed, node: Node, off: number): number {
  if (node === ed) {
    const n = ed.children.length;
    if (!n) return 0;
    return off >= n ? ed._ta.value.length : lineStart(ed, off);
  }
  let el: Node | null = node.nodeType === 1 ? node : node.parentNode;
  while (el && el.parentNode !== ed) el = el.parentNode;
  if (!el) return 0;
  const line = el as Element;
  const i = Array.prototype.indexOf.call(ed.children, line);
  const r = document.createRange();
  r.setStart(line, 0);
  r.setEnd(node, off);
  const k = r.toString().replace(ZW, "").length;
  const raw = lineRaw(ed, line);
  return (
    lineStart(ed, i) +
    (line.classList.contains("raw")
      ? Math.min(k, raw.length)
      : rawCol(raw, line.textContent ?? "", k))
  );
}

function getSel(ed: Ed): [number, number] | null {
  const s = getSelection();
  if (!s?.rangeCount || !s.anchorNode || !ed.contains(s.anchorNode)) return null;
  const a = pos(ed, s.anchorNode, s.anchorOffset);
  const b = pos(ed, s.focusNode!, s.focusOffset);
  return [Math.min(a, b), Math.max(a, b)];
}

function point(ed: Ed, p: number): [Node, number] {
  const ch = ed.children;
  let i = 0;
  for (; i < ch.length - 1; i++) {
    const n = lineRaw(ed, ch[i]!).length;
    if (p <= n) break;
    p -= n + 1;
  }
  const el = ch[i];
  if (!el) return [ed, 0];
  // A formatted line is only reached with focus elsewhere: its start is close enough.
  if (!el.classList.contains("raw")) return [el, 0];
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode() as Text | null; t; t = w.nextNode() as Text | null) {
    if (p <= t.length) return [t, p];
    p -= t.length;
  }
  return [el, el.lastChild?.nodeName === "BR" ? 0 : el.childNodes.length];
}

function setSel(ed: Ed, a: number, b: number) {
  if (document.activeElement !== ed) return;
  const [n1, o1] = point(ed, a);
  const [n2, o2] = point(ed, b);
  try {
    getSelection()?.setBaseAndExtent(n1, o1, n2, o2);
  } catch {
    // a point that moved during a re-render: the next selectionchange settles it
  }
  const el = (n2.nodeType === 1 ? (n2 as Element) : n2.parentElement)?.closest(".md-line");
  if (el) {
    const r = el.getBoundingClientRect();
    const E = ed.getBoundingClientRect();
    if (r.bottom > E.bottom) ed.scrollTop += r.bottom - E.bottom;
    else if (r.top < E.top) ed.scrollTop -= E.top - r.top;
  }
}

/** The textarea changed outside the editor: tell the form (counter, draft). */
function notify(ta: HTMLTextAreaElement) {
  const ev = new Event("input", { bubbles: true }) as Event & { _fromEd?: boolean };
  ev._fromEd = true;
  ta.dispatchEvent(ev);
}

function set(ed: Ed, v: string, a: number, b: number) {
  const ta = ed._ta;
  ta.value = v;
  ta.setSelectionRange(a, b);
  render(ed, true);
  notify(ta);
}

// Typing in a row joins one undo step; anything else is a step of its own.
function commit(ed: Ed, v: string, a: number, b = a, kind = "x") {
  const ta = ed._ta;
  const now = Date.now();
  if (!(kind === "t" && ed._lk === "t" && now - (ed._lt ?? 0) < 1200))
    ed._u.push({ v: ta.value, a: ta.selectionStart, b: ta.selectionEnd });
  if (ed._u.length > 200) ed._u.shift();
  ed._r = [];
  ed._lk = kind;
  ed._lt = now;
  set(ed, v, a, b);
}

function readBack(ed: Ed, rerender: boolean) {
  const ta = ed._ta;
  const parts: string[] = [];
  for (const el of Array.from(ed.childNodes)) {
    parts.push(
      el.nodeType === 1 && (el as Element).classList.contains("md-line")
        ? lineRaw(ed, el as Element)
        : (el.textContent ?? "").replace(ZW, ""),
    );
  }
  const v = parts.join("\n");
  const s = getSel(ed);
  if (v !== ta.value) {
    ed._u.push({ v: ta.value, a: ta.selectionStart, b: ta.selectionEnd });
    ed._lk = "c";
  }
  ed._L = parts;
  ta.value = v;
  if (s) ta.setSelectionRange(s[0], s[1]);
  if (rerender) render(ed, true);
  notify(ta);
}

function history(ed: Ed, undo: boolean) {
  const ta = ed._ta;
  const from = undo ? ed._u : ed._r;
  const to = undo ? ed._r : ed._u;
  const s = from.pop();
  if (!s) return;
  to.push({ v: ta.value, a: ta.selectionStart, b: ta.selectionEnd });
  ed._lk = "";
  set(ed, s.v, s.a, s.b);
}

function beforeInput(ed: Ed, e: InputEvent) {
  if (e.isComposing || ed._comp || !e.cancelable) return;
  const ta = ed._ta;
  const v = ta.value;
  const [a, b] = getSel(ed) ?? [ta.selectionStart, ta.selectionEnd];
  const t = e.inputType;
  const put = (str: string, kind: string) => {
    e.preventDefault();
    ed._done = true;
    commit(ed, v.slice(0, a) + str + v.slice(b), a + str.length, a + str.length, kind);
  };
  const del = (x: number, y: number) => {
    e.preventDefault();
    ed._done = true;
    if (x !== y) commit(ed, v.slice(0, x) + v.slice(y), x, x, "d");
  };
  const l0 = v.lastIndexOf("\n", a - 1) + 1;
  const le = ((i) => (i < 0 ? v.length : i))(v.indexOf("\n", b));

  if (t === "insertText" || t === "insertReplacementText") {
    const d = e.data ?? e.dataTransfer?.getData("text/plain") ?? "";
    return put(d, t === "insertText" && a === b && d.length === 1 ? "t" : "x");
  }
  if (t === "insertFromPaste" || t === "insertFromDrop" || t === "insertFromYank") {
    return put((e.dataTransfer?.getData("text/plain") ?? "").replace(/\r/g, ""), "x");
  }
  if (t === "insertParagraph" || t === "insertLineBreak") {
    // Enter in a list or quote continues it; Enter on an empty item ends it.
    const line = v.slice(l0, a);
    const m = /^(\s*)([-*+]|\d+[.)]|>)(\s+)(\[[ xX]\]\s+)?/.exec(line);
    if (m && a === b) {
      if (line.length === m[0].length && v.slice(a, le).trim() === "") {
        e.preventDefault();
        ed._done = true;
        return commit(ed, v.slice(0, l0) + v.slice(a), l0, l0);
      }
      const next = /\d/.test(m[2]!) ? `${parseInt(m[2]!, 10) + 1}${m[2]!.slice(-1)}` : m[2]!;
      return put(`\n${m[1]}${next}${m[3]}${m[4] ? "[ ] " : ""}`, "x");
    }
    return put("\n", "x");
  }
  if (t === "deleteContentBackward") {
    if (a !== b) return del(a, b);
    if (!a) return del(0, 0);
    const c = v.charCodeAt(a - 1);
    return del(a - (c >= 0xdc00 && c <= 0xdfff && a > 1 ? 2 : 1), a);
  }
  if (t === "deleteContentForward") {
    if (a !== b) return del(a, b);
    const c = v.charCodeAt(a);
    return del(a, Math.min(v.length, a + (c >= 0xd800 && c <= 0xdbff ? 2 : 1)));
  }
  if (t === "deleteWordBackward") {
    if (a !== b) return del(a, b);
    const m = /(\s*\S+\s*|\s+)$/.exec(v.slice(l0 === a ? Math.max(0, a - 1) : l0, a));
    return del(Math.max(0, a - (m ? m[0].length : 1)), a);
  }
  if (t === "deleteWordForward") {
    if (a !== b) return del(a, b);
    const m = /^(\s*\S+|\s+)/.exec(v.slice(a, le === a ? a + 1 : le));
    return del(a, a + (m ? m[0].length : 1));
  }
  if (t === "deleteSoftLineBackward" || t === "deleteHardLineBackward")
    return a !== b ? del(a, b) : del(l0 === a ? Math.max(0, a - 1) : l0, a);
  if (t === "deleteSoftLineForward" || t === "deleteHardLineForward")
    return a !== b ? del(a, b) : del(a, le === a ? Math.min(v.length, a + 1) : le);
  if (t.startsWith("delete")) return del(a, b);
  if (t === "formatBold" || t === "formatItalic") {
    e.preventDefault();
    ta.setSelectionRange(a, b);
    return applyFormat(ta, t === "formatBold" ? "bold" : "italic");
  }
  if (t === "historyUndo" || t === "historyRedo") {
    e.preventDefault();
    return history(ed, t === "historyUndo");
  }
  e.preventDefault();
}

function copy(ed: Ed, e: ClipboardEvent) {
  const s = getSel(ed);
  if (!s || s[0] === s[1]) return;
  e.preventDefault();
  e.clipboardData?.setData("text/plain", ed._ta.value.slice(s[0], s[1]));
  if (e.type === "cut") {
    const v = ed._ta.value;
    commit(ed, v.slice(0, s[0]) + v.slice(s[1]), s[0], s[0]);
  }
}

function focusEd(ed: Ed) {
  const ta = ed._ta;
  ed.focus({ preventScroll: true });
  render(ed);
  setSel(ed, ta.selectionStart, ta.selectionEnd);
}

/** Puts the editor in a textarea's place, with its text, its cursor and its focus. */
export const mountEditor = (textarea: HTMLTextAreaElement, words: Language) => {
  language = words;
  const ta = textarea as Ta;
  if (ta._ed) return;
  const ed = document.createElement("div") as Ed;
  const end = new AbortController();
  const { signal } = end;
  ed._end = end;
  ed.className = "md-editor";
  ed.contentEditable = "true";
  ed.spellcheck = true;
  ed.tabIndex = 0;
  ed.setAttribute("role", "textbox");
  ed.setAttribute("aria-multiline", "true");
  // One field, for who asks for it by its name.
  ed.setAttribute("aria-label", ta.getAttribute("aria-label") ?? "");
  ta.removeAttribute("aria-label");
  ed.setAttribute("autocapitalize", "sentences");
  ed.dataset.placeholder = ta.placeholder;
  ta.tabIndex = -1;
  ta.setAttribute("aria-hidden", "true");
  ta.after(ed);
  ta.classList.add("md-under");
  ta._ed = ed;
  ed._ta = ta;
  ed._u = [];
  ed._r = [];
  ed._L = [];
  ed._act = null;
  ta.addEventListener("focus", () => focusEd(ed), { signal });
  ta.addEventListener(
    "input",
    (e) => {
      if (!(e as Event & { _fromEd?: boolean })._fromEd) render(ed, true);
    },
    { signal },
  );
  ed.addEventListener("beforeinput", (e) => beforeInput(ed, e));
  ed.addEventListener("input", () => {
    if (ed._done) {
      ed._done = false;
      return;
    }
    readBack(ed, !ed._comp);
  });
  ed.addEventListener("compositionstart", () => {
    ed._comp = true;
  });
  ed.addEventListener("compositionend", () => {
    ed._comp = false;
    setTimeout(() => ta._ed === ed && readBack(ed, true), 0);
  });
  ed.addEventListener("focus", () => render(ed, true));
  ed.addEventListener("blur", () => {
    if (ta._ed !== ed) return;
    ed._act = null;
    render(ed, false, true);
  });
  ed.addEventListener("copy", (e) => copy(ed, e));
  ed.addEventListener("cut", (e) => copy(ed, e));
  render(ed, false, true);
  if (document.activeElement === ta) focusEd(ed);
};

/** The textarea as it was, where the text is no longer Markdown. */
export const unmountEditor = (textarea: HTMLTextAreaElement) => {
  const ta = textarea as Ta;
  const ed = ta._ed;
  if (!ed) return;
  const focused = document.activeElement === ed;
  ed._end.abort();
  delete ta._ed;
  ta.setAttribute("aria-label", ed.getAttribute("aria-label") ?? "");
  ta.removeAttribute("aria-hidden");
  ta.removeAttribute("tabindex");
  ta.classList.remove("md-under");
  if (focused) ta.focus({ preventScroll: true });
  ed.remove();
};

/** After its text was changed by whoever has it, and not by typing. */
export const refreshEditor = (textarea: HTMLTextAreaElement) => {
  const ed = (textarea as Ta)._ed;
  if (ed && ed._L.join("\n") !== textarea.value) render(ed, true);
};

/** Whether every line shows as it is written. */
export const showsSource = () => state.src;

/** Shows every line as plain Markdown, or goes back to the live preview. */
export function setSource(on: boolean) {
  state.src = on;
  for (const ed of document.querySelectorAll<Ed>(".md-editor")) render(ed, true);
}

export type Format =
  | "bold"
  | "italic"
  | "strike"
  | "code"
  | "link"
  | "heading"
  | "quote"
  | "list"
  | "ordered"
  | "task"
  | "block";

/** Writes the Markdown for a formatting button around the selection (or a placeholder to type over). */
export function applyFormat(ta: HTMLTextAreaElement, k: Format) {
  const v = ta.value;
  const a = ta.selectionStart;
  const b = ta.selectionEnd;
  const sel = v.slice(a, b);
  const wrap = (l: string, r: string, ph: string) => {
    const t = sel || ph;
    ta.setRangeText(l + t + r, a, b, "end");
    ta.setSelectionRange(a + l.length, a + l.length + t.length);
  };
  const lines = (f: (x: string, i: number) => string, ph: string) => {
    const s = v.lastIndexOf("\n", a - 1) + 1;
    const ei = v.indexOf("\n", b);
    const e = ei < 0 ? v.length : ei;
    const out = (v.slice(s, e) || ph).split("\n").map(f).join("\n");
    ta.setRangeText(out, s, e, "end");
    if (!v.slice(s, e)) ta.setSelectionRange(s + out.length - ph.length, s + out.length);
  };
  const actions: Record<Format, () => void> = {
    bold: () => wrap("**", "**", "bold"),
    italic: () => wrap("*", "*", "italic"),
    strike: () => wrap("~~", "~~", "strikethrough"),
    code: () => wrap("`", "`", "code"),
    link: () => {
      const t = sel || "text";
      ta.setRangeText(`[${t}](https://)`, a, b, "end");
      const st = a + t.length + 3;
      ta.setSelectionRange(st, st + 8);
    },
    // Each press goes one level down (# -> ## -> ###); the fourth takes it off.
    heading: () => {
      const s0 = v.lastIndexOf("\n", a - 1) + 1;
      const n = (/^(#{1,6})\s/.exec(v.slice(s0))?.[1] ?? "").length;
      const nx = n >= 3 ? 0 : n + 1;
      lines((x) => (nx ? `${"#".repeat(nx)} ` : "") + x.replace(/^#{1,6}\s+/, ""), "Heading");
    },
    quote: () => lines((x) => `> ${x}`, "quote"),
    list: () => lines((x) => `- ${x}`, "item"),
    ordered: () => lines((x, i) => `${i + 1}. ${x.replace(/^([-*+]|\d+[.)])\s+/, "")}`, "item"),
    task: () => lines((x) => `- [ ] ${x.replace(/^[-*+]\s+(\[[ xX]\]\s+)?/, "")}`, "task"),
    block: () => {
      const t = sel || "code";
      const pre = a > 0 && v[a - 1] !== "\n" ? "\n" : "";
      ta.setRangeText(`${pre}\`\`\`\n${t}\n\`\`\`\n`, a, b, "end");
      const st = a + pre.length + 4;
      ta.setSelectionRange(st, st + t.length);
    },
  };
  const ed = (ta as Ta)._ed;
  if (ed) ed._u.push({ v, a, b });
  actions[k]();
  ta.focus();
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

// Document-wide listeners, set once with the module.

// The cursor moved to another line: render again, so that line shows as Markdown.
document.addEventListener("selectionchange", () => {
  const ed = document.activeElement;
  if (!isEd(ed) || ed._comp || state.drag) return;
  const s = getSel(ed);
  if (!s) return;
  const ta = ed._ta;
  const v = ta.value;
  ta.setSelectionRange(s[0], s[1]);
  const act = `${v.slice(0, s[0]).split("\n").length - 1}:${v.slice(0, s[1]).split("\n").length - 1}`;
  if (act !== ed._act) render(ed, true);
});

// A tap that left no cursor inside the editor (the composer grows as it opens) puts it at the end.
const ensure = () => {
  const ed = document.activeElement;
  if (!isEd(ed) || getSel(ed)) return;
  const n = ed._ta.value.length;
  ed._ta.setSelectionRange(n, n);
  render(ed, true);
};
document.addEventListener(
  "pointerdown",
  (e) => {
    if ((e.target as Element).closest?.(".md-editor")) state.drag = true;
  },
  true,
);
document.addEventListener(
  "pointerup",
  () => {
    if (!state.drag) return;
    state.drag = false;
    setTimeout(() => {
      ensure();
      document.dispatchEvent(new Event("selectionchange"));
    }, 0);
  },
  true,
);
document.addEventListener("pointercancel", () => (state.drag = false), true);

// A task's box toggles on tap, leaving the cursor where it was.
document.addEventListener(
  "pointerdown",
  (e) => {
    const k = (e.target as Element).closest?.(".md-editor .md-check");
    if (!k) return;
    e.preventDefault();
    e.stopPropagation();
    const ed = k.closest(".md-editor") as Ed;
    const el = k.closest(".md-line") as HTMLElement;
    const i = Array.prototype.indexOf.call(ed.children, el);
    const ta = ed._ta;
    const v = ta.value;
    const m = /^([-*+]\s+\[)([ xX])/.exec(ed._L[+el.dataset.i!] ?? "");
    if (!m) return;
    const p = lineStart(ed, i) + m[1]!.length;
    const a = ta.selectionStart;
    const b = ta.selectionEnd;
    if (document.activeElement !== ed) ed.focus({ preventScroll: true });
    commit(ed, v.slice(0, p) + (m[2] === " " ? "x" : " ") + v.slice(p + 1), a, b);
  },
  true,
);

// Undo, redo, bold and italic by keyboard, also where the browser sends no beforeinput for them.
document.addEventListener("keydown", (e) => {
  const ed = (e.target as Element).closest?.(".md-editor") as Ed | null;
  if (!ed) return;
  ensure();
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === "z" || k === "y") {
    e.preventDefault();
    history(ed, k === "z" && !e.shiftKey);
  } else if (k === "b" || k === "i") {
    e.preventDefault();
    const s = getSel(ed);
    if (s) ed._ta.setSelectionRange(s[0], s[1]);
    applyFormat(ed._ta, k === "b" ? "bold" : "italic");
  }
});
