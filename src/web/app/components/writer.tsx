// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { formatBytes } from "../../client/shared/format.js";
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
  const [broken, setBroken] = useState(false);
  const shown = picture && !broken;
  return (
    // The color it will have in the box; not under a picture, where it would flash until it is drawn.
    <li class={shown ? css.picture : tile[kindOf(file)]}>
      {shown ? (
        // Some kinds, as a phone's HEIC, no browser may draw: then its name.
        <img src={picture} alt={file.name} onError={() => setBroken(true)} />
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

const encoder = new TextEncoder();
/** Only native code goes over the text: some 2 ms for the longest one, far less for any other. */
const bytesOf = (text: string) => encoder.encode(text).byteLength;

/** How much of a text's limit is taken, always there so that nothing moves with the first letter. */
const Room = ({ used, most }: { used: number; most: number }) => (
  <p class={used > most ? `${css.room} ${css.over}` : css.room}>
    {used > most
      ? `${formatBytes(used - most)} over ${formatBytes(most)}`
      : `${formatBytes(used)} / ${formatBytes(most)}`}
  </p>
);

/**
 * Where a send is put together. `pasting` is for a page that may not read the
 * clipboard: the person's own paste sends at once.
 */
export const Writer = ({
  draft,
  limits,
  sending,
  onSend,
  onChange,
  onClose,
}: {
  draft: Draft;
  limits: Limits | null;
  /** How far the send is, "Sending 1 of 3"; it goes on once this is closed (hooks/use-sending.ts). */
  sending: string | null;
  onSend: (text: string) => void;
  onChange: (draft: Draft | null) => void;
  /** Closes and keeps the draft. */
  onClose: () => void;
}) => {
  const { text, files, settings, pasting, error } = draft;
  const field = useRef<HTMLTextAreaElement>(null);
  const used = useMemo(() => bytesOf(text), [text]);
  const fits = !limits || used <= limits.textBytes;
  // Photos come from their own button: no keyboard then.
  useLayoutEffect(() => {
    if (!files.length) field.current?.focus();
  }, []);
  useEffect(() => {
    loadEditor().catch(() => {});
  }, []);
  const change = (part: Partial<Draft>) => onChange({ ...draft, error: undefined, ...part });

  const ready = !sending && fits && Boolean(text.trim() || files.length);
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
          <Button main disabled={!ready} onClick={() => onSend(text)}>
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
              onSend(pasted);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && ready) onSend(text);
          }}
        />
        {limits && <Room used={used} most={limits.textBytes} />}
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
