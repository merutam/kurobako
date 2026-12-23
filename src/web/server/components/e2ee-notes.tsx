// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { Heading } from "./layout";

/** Where each part of an encrypted namespace lives, row by row. */
const FACTS = [
  ["This device", "encrypts every item before it is sent, and decrypts it when opened."],
  ["The server", "stores only ciphertext: it cannot read names or contents."],
  [
    "The key",
    "is the secret name after the #. It never reaches the server, and kurobako does not save it; the browser's history may.",
  ],
  ["The full link", "lets anyone holding it read the items. Without the name, they are lost."],
] as const;

/**
 * What end-to-end encryption means here, opened from the E2EE word beside a
 * namespace field (home, share and clone). The same notes wherever it opens.
 */
export const E2eeNotes = ({ id, titleId }: { id: string; titleId: string }) => (
  <dialog id={id} class="dialog e2ee-notes" aria-labelledby={titleId}>
    <Heading id={titleId} jp="端から端まで暗号化">
      End-to-end encryption
    </Heading>
    <dl class="ruled-rows">
      {FACTS.map(([who, what]) => (
        <div class="ruled-row">
          <dt>{who}</dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
    <form method="dialog" class="dialog-actions">
      <button type="submit">Close</button>
    </form>
  </dialog>
);
