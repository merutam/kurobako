// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useState } from "preact/hooks";
import { imageAddress, isShownImage } from "../../client/lib/addresses.js";
import { downloadBlob } from "../../client/lib/items.js";
import { copyText } from "../lib/clipboard";
import type { Entry } from "../sources/source";
import css from "./bundle.module.css";
import { Button } from "./button";

const nameOf = ({ path }: Entry) => path.replace(/^assets\//, "");
const blobOf = ({ bytes, type }: Entry) => new Blob([bytes as BlobPart], { type });

const Part = ({ entry }: { entry: Entry }) => {
  const [said, setSaid] = useState("Copy");
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    if (!entry.text && isShownImage(entry.type)) void imageAddress(blobOf(entry)).then(setImage);
  }, [entry]);
  const text = entry.text ? new TextDecoder().decode(entry.bytes) : null;
  return (
    <li>
      {text !== null && <p class={css.text}>{text}</p>}
      {image && <img src={image} alt={nameOf(entry)} />}
      <div class={css.foot}>
        <span>{nameOf(entry)}</span>
        {text !== null ? (
          <Button onClick={async () => setSaid((await copyText(text)) ? "Copied" : "Not copied")}>
            {said}
          </Button>
        ) : (
          <Button onClick={() => downloadBlob(blobOf(entry), nameOf(entry))}>Save</Button>
        )}
      </div>
    </li>
  );
};

/** Texts and files that came as one item. New ones are not made here: each file is its own item. */
export const Bundle = ({ entries }: { entries: Entry[] }) => (
  <ul class={css.parts}>
    {entries.map((entry) => (
      <Part key={entry.path} entry={entry} />
    ))}
  </ul>
);
