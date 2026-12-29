// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import type { Draft } from "../components/writer";
import { readClipboard } from "../lib/clipboard";
import { type SendSettings, sendSettings } from "../lib/send-settings";
import type { Limits } from "../sources/source";
import type { Actions } from "./use-box";
import { usePaste } from "./use-paste";

/** What is sent at once. */
export type Contents = { text: string; files: File[]; settings: SendSettings };

const isEmpty = ({ text, files }: Draft) => !text.trim() && !files.length;

/**
 * Pasting, attaching and writing, by the bar's buttons, by Ctrl V and by dropping. What the writer
 * sends goes on once it is closed: `sending` says how far it is.
 */
export const useSending = ({
  box,
  actions,
  leave,
  limits,
  first,
  ready,
  listens,
  onWriter,
  onSent,
}: {
  /** "" for one still without a name. */
  box: string;
  actions: Pick<Actions, "sendText" | "sendFile"> | null;
  /** Sends all of it from elsewhere, in the place of `actions`. */
  leave?: ((contents: Contents) => Promise<void>) | null;
  /** null from a server that takes no files. */
  limits: Limits | null;
  /** What is already there to send; `goes`: without being asked. */
  first?: Partial<Contents> & { goes?: boolean };
  ready: boolean;
  /** Whether a paste anywhere on the page counts, and its keys. */
  listens: boolean;
  /** Shows the writer. */
  onWriter: () => void;
  /** All of it got there. `written`: from the writer, which has nothing left. */
  onSent?: (written: boolean) => void;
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
  const [draft, showDraft] = useState<Draft | null>(() => {
    const { text = "", files = [], settings = sendSettings(box), goes } = first ?? {};
    // A text alone goes as a pasted one.
    return files.length || (text && !goes) ? newDraft({ text, files, settings }) : null;
  });
  const [pasting, setPasting] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  /** As it is now, for a send that began some drafts ago. */
  const latest = useRef(draft);
  const setDraft = useCallback((next: Draft | null) => {
    latest.current = next;
    showDraft(next);
  }, []);
  const busy = useRef(false);

  const write = useCallback(
    (next: Draft) => {
      setDraft(next);
      onWriter();
    },
    [onWriter, setDraft],
  );
  /** A pasted text goes at once; if it does not get there, it waits in the writer. */
  const sendPasted = useCallback(
    async (text: string, settings = sendSettings(box)) => {
      setPasting(true);
      try {
        if (leave) await leave({ text, files: [], settings });
        else await actions?.sendText(text, settings);
        onSent?.(false);
      } catch (problem) {
        write(newDraft({ text, settings, error: (problem as Error).message }));
      } finally {
        setPasting(false);
      }
    },
    [actions, leave, box, newDraft, write, onSent],
  );
  const send = async (text: string) => {
    const asked = latest.current;
    if (!(actions || leave) || !asked || busy.current || isEmpty({ ...asked, text })) return;
    const { files, settings } = asked;
    if (limits && files.length > limits.items) {
      return setDraft({
        ...asked,
        text,
        error: `A box holds ${limits.items} items: choose fewer files.`,
      });
    }
    busy.current = true;
    setDraft({ ...asked, text, pasting: false, error: undefined });
    /** What went does not go again; what was added meanwhile stays. */
    const drop = (sent: (draft: Draft) => Partial<Draft>) => {
      if (latest.current) setDraft({ ...latest.current, ...sent(latest.current) });
    };
    const parts = files.length + (text.trim() ? 1 : 0);
    const say = (at: number) => setSending(parts > 1 ? `Sending ${at} of ${parts}` : "Sending");
    try {
      if (leave) return await leave({ text, files, settings });
      if (!actions) return;
      for (const [index, file] of files.entries()) {
        say(index + 1);
        await actions.sendFile(file, settings);
        drop((now) => ({ files: now.files.filter((other) => other !== file) }));
      }
      if (text.trim()) {
        say(parts);
        await actions.sendText(text, settings);
        drop((now) => ({ text: now.text === text ? "" : now.text }));
      }
      if (latest.current && !isEmpty(latest.current)) return;
      setDraft(null);
      onSent?.(true);
    } catch (problem) {
      const error = (problem as Error).message;
      setDraft({ ...(latest.current ?? asked), error });
    } finally {
      busy.current = false;
      setSending(null);
    }
  };
  const goes = useRef(Boolean(first?.goes));
  useEffect(() => {
    // Files wait for the listing, which says how large they may be.
    if (!goes.current || !actions || (draft?.files.length && !ready)) return;
    goes.current = false;
    if (!draft) void sendPasted(first?.text ?? "", first?.settings);
    else void send(draft.text).then(() => latest.current && onWriter());
  });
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
  const pasteText = useCallback((text: string) => void sendPasted(text), [sendPasted]);
  usePaste(pasteText, attach, ready && listens);

  return {
    draft,
    setDraft,
    send,
    sending,
    dock: {
      disabled: !ready,
      listens: ready && listens,
      files: Boolean(limits),
      sending: pasting,
      onFiles: attach,
      onPaste: paste,
      onWrite: () => write(draft ? { ...draft, pasting: false } : newDraft()),
    },
  };
};
