// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Actions } from "../hooks/use-box";
import { extensionOf, kindOf } from "../lib/item";
import type { SendSettings } from "../lib/send-settings";
import type { Limits } from "../sources/source";
import { Button, FileButton } from "./button";
import { Icon } from "./icon";
import { Keys } from "./keys";
import { Panel } from "./panel";
import { SendOptions } from "./send-options";
import { loadEditor, TextField } from "./text-field";
import tile from "./tile.module.css";
import css from "./writer.module.css";

export type Draft = {
  text: string;
  files: File[];
  settings: SendSettings;
  pasting: boolean;
  /** Why the last try to send it failed. */
  error?: string;
};

const Attached = ({ file, onRemove }: { file: File; onRemove: () => void }) => {
  const picture = useMemo(
    () => (file.type.startsWith("image/") ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(
    () => () => {
      if (picture) URL.revokeObjectURL(picture);
    },
    [picture],
  );
  return (
    // The color it will have in the box.
    <li class={tile[kindOf(file)]}>
      {picture ? (
        <img src={picture} alt={file.name} />
      ) : (
        <span>
          <b>{extensionOf(file.name) || "file"}</b>
          {file.name}
        </span>
      )}
      <button type="button" aria-label={`Remove ${file.name}`} onClick={onRemove}>
        <Icon name="x" size={16} />
      </button>
    </li>
  );
};

/**
 * Where a send is put together. `pasting` is for a page that may not read the
 * clipboard: the person's own paste sends at once.
 */
export const Writer = ({
  draft,
  limits,
  actions,
  onChange,
  onClose,
}: {
  draft: Draft;
  limits: Limits | null;
  actions: Pick<Actions, "sendText" | "sendFile">;
  onChange: (draft: Draft | null) => void;
  /** Closes and keeps the draft. */
  onClose: () => void;
}) => {
  const { text, files, settings, pasting, error } = draft;
  const field = useRef<HTMLTextAreaElement>(null);
  const [sending, setSending] = useState<string | null>(null);
  // Photos come from their own button: no keyboard then.
  useLayoutEffect(() => {
    if (!files.length) field.current?.focus();
  }, []);
  useEffect(() => {
    loadEditor().catch(() => {});
  }, []);
  const change = (part: Partial<Draft>) => onChange({ ...draft, error: undefined, ...part });

  const send = async (contents: string) => {
    if (sending || !(contents.trim() || files.length)) return;
    if (limits && files.length > limits.items) {
      return change({ error: `A box holds ${limits.items} items: choose fewer files.` });
    }
    let left = { ...draft, text: contents, pasting: false };
    try {
      for (const [index, file] of files.entries()) {
        setSending(files.length > 1 ? `Sending ${index + 1} of ${files.length}` : "Sending");
        await actions.sendFile(file, settings);
        // What went does not go again.
        left = { ...left, files: left.files.filter((other) => other !== file) };
      }
      setSending("Sending");
      if (contents.trim()) await actions.sendText(contents, settings);
      onChange(null);
    } catch (problem) {
      onChange({ ...left, error: (problem as Error).message });
      setSending(null);
    }
  };
  const attach = (more: File[]) => change({ files: [...files, ...more], pasting: false });

  return (
    <Panel
      label={pasting ? "Paste to send" : "New"}
      tall
      onClose={onClose}
      foot={
        <>
          {(text || files.length > 0) && (
            <Button
              round
              aria-label="Discard"
              disabled={Boolean(sending)}
              onClick={() => onChange(null)}
            >
              <Icon name="trash" />
            </Button>
          )}
          <FileButton disabled={!limits || Boolean(sending)} onFiles={attach}>
            <Icon name="file" />
            File
          </FileButton>
          <Button
            main
            disabled={Boolean(sending) || !(text.trim() || files.length)}
            onClick={() => send(text)}
          >
            {sending ?? "Send"}
            {!sending && <Keys mod>↵</Keys>}
          </Button>
        </>
      }
    >
      <div class={css.writer}>
        <TextField
          field={field}
          className={css.field}
          extension={settings.burn ? "" : settings.format}
          aria-label="Text to send"
          placeholder={
            pasting ? "Hold here, then tap Paste. It sends right away." : "Write something"
          }
          value={text}
          onInput={(event) => change({ text: event.currentTarget.value })}
          onPaste={(event) => {
            const pictures = [...(event.clipboardData?.files ?? [])];
            const pasted = event.clipboardData?.getData("text/plain");
            if (!pasted && pictures.length && limits) {
              event.preventDefault();
              attach(pictures);
            } else if (pasting && !text && pasted) {
              event.preventDefault();
              send(pasted);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) send(text);
          }}
        />
        {files.length > 0 && (
          <ul class={css.files}>
            {files.map((file, index) => (
              <Attached
                key={`${file.name} ${index}`}
                file={file}
                onRemove={() => change({ files: files.filter((other) => other !== file) })}
              />
            ))}
          </ul>
        )}
        {error && (
          <p class={css.error} role="alert">
            {error}
          </p>
        )}
        {limits && (
          <SendOptions
            value={settings}
            limits={limits}
            text={!files.length || Boolean(text)}
            onChange={(next) => change({ settings: next })}
          />
        )}
      </div>
    </Panel>
  );
};
