// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useCallback, useState } from "preact/hooks";
import type { Draft } from "../components/writer";
import { readClipboard } from "../lib/clipboard";
import { sendSettings } from "../lib/send-settings";
import type { Limits } from "../sources/source";
import type { Actions } from "./use-box";
import { usePaste } from "./use-paste";

/** Pasting, attaching and writing, by the bar's buttons, by Ctrl V and by dropping. */
export const useSending = ({
  box,
  actions,
  limits,
  first,
  ready,
  listens,
  onWriter,
  onSent,
}: {
  /** "" for one still without a name. */
  box: string;
  actions: Pick<Actions, "sendText"> | null;
  /** null from a server that takes no files. */
  limits: Limits | null;
  /** What is already there to send. */
  first?: { text?: string; files?: File[] };
  ready: boolean;
  /** Whether a paste anywhere on the page counts, and its keys. */
  listens: boolean;
  /** Shows the writer. */
  onWriter: () => void;
  /** A pasted text got there. */
  onSent?: () => void;
}) => {
  const newDraft = useCallback(
    (part: Partial<Draft> = {}): Draft => ({
      text: "",
      files: [],
      settings: sendSettings(box),
      pasting: false,
      ...part,
    }),
    [box],
  );
  const [draft, setDraft] = useState<Draft | null>(() =>
    first?.text || first?.files?.length
      ? newDraft({ text: first.text ?? "", files: first.files ?? [] })
      : null,
  );
  const [sending, setSending] = useState(false);

  const write = useCallback(
    (next: Draft) => {
      setDraft(next);
      onWriter();
    },
    [onWriter],
  );
  /** A pasted text goes at once; if it does not get there, it waits in the writer. */
  const sendPasted = useCallback(
    async (text: string) => {
      setSending(true);
      try {
        await actions?.sendText(text, sendSettings(box));
        onSent?.();
      } catch (problem) {
        write(newDraft({ text, error: (problem as Error).message }));
      } finally {
        setSending(false);
      }
    },
    [actions, box, newDraft, write, onSent],
  );
  const attach = useCallback(
    (files: File[]) => {
      const before = draft ?? newDraft();
      if (limits) write({ ...before, files: [...before.files, ...files], pasting: false });
    },
    [limits, draft, newDraft, write],
  );
  const paste = async () => {
    const pasted = await readClipboard();
    if (Array.isArray(pasted)) attach(pasted);
    else if (pasted) await sendPasted(pasted);
    else write(draft?.text || draft?.files.length ? draft : newDraft({ pasting: true }));
  };
  usePaste(sendPasted, attach, ready && listens);

  return {
    draft,
    setDraft,
    dock: {
      disabled: !ready,
      listens: ready && listens,
      files: Boolean(limits),
      sending,
      onFiles: attach,
      onPaste: paste,
      onWrite: () => write(draft ? { ...draft, pasting: false } : newDraft()),
    },
  };
};
