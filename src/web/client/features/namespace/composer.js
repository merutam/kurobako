// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Texts and files being written: the send form's, and an item's while it is
// edited (item-editor.js), which works on a copy of the same markup.
import { ASSETS } from "../../../../protocol/bundle.js";
import { buildBundle } from "./bundle-compose.js";
import { createComposerFiles } from "./composer-files.js";
import { createTextComposer } from "./composer-text.js";

/**
 * `part(id)` finds a control by its name in the send form. `holdsFiles`:
 * whether pasted and dropped files are taken now. `remember`: the language
 * picked becomes this device's.
 */
export const createComposer = ({
  part,
  status,
  config,
  limit,
  onChange,
  holdsFiles = () => true,
  remember = true,
}) => {
  // Constructed first: the texts' tabs count the files from the start.
  const files = createComposerFiles({
    part,
    status,
    limit,
    onChange: () => {
      text.refreshPreview();
      text.showTabs();
      onChange();
    },
  });

  /** In a Markdown text, each also leaves its reference at the caret. */
  const takeFiles = (picked) => {
    if (!holdsFiles()) {
      status.error("This item is one text: send files on their own.");
      return;
    }
    const added = files.add(picked);
    const what = added.length === 1 ? added[0].name : `${added.length} files`;
    if (text.markdownShown()) {
      text.insert(
        added
          .map((file) =>
            file.type.startsWith("image/")
              ? `![](${ASSETS}${file.name})`
              : `[${file.name}](${ASSETS}${file.name})`,
          )
          .join("\n"),
      );
      status.success(`${what} added to files, and referenced in the text.`);
      return;
    }
    status.success(`${what} added to files.`);
  };

  const text = createTextComposer({
    part,
    config,
    files: files.list,
    fileCount: files.count,
    onFiles: takeFiles,
    onChange: () => onChange(),
    remember,
  });

  return {
    files,
    text,
    bundle: () =>
      buildBundle({
        texts: text.filled().map((tab) => ({ name: text.fileNameOf(tab), text: tab.text })),
        files: files.list(),
        limit: limit(),
      }),
  };
};
