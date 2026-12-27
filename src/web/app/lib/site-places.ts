// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { SEALED_PATH } from "../../../domain/routing";
import { SITE } from "../../client/lib/common.js";
import { forgetNamespace, recentNamespaces, rememberNamespace } from "../../client/lib/recent.js";
import { goTo } from "./leaving";
import { isEncrypted, type Places, secretOf } from "./places";

export const pathOf = (box: string) =>
  isEncrypted(box)
    ? `${SITE}${SEALED_PATH}#${encodeURIComponent(secretOf(box))}`
    : `${SITE}/${encodeURIComponent(box)}`;
const urlOf = (box: string) => `${window.location.origin}${pathOf(box)}`;

/** The list the share page offers too. */
export const sitePlaces: Places = {
  known: () => recentNamespaces().map(({ title }: { title: string }) => title.replace(/^\//, "")),
  remember: (box) => rememberNamespace({ url: urlOf(box), title: `/${box}` }),
  forget(box) {
    forgetNamespace(urlOf(box));
    return sitePlaces.known();
  },
  go: (box) => void goTo(pathOf(box), box),
  // Without the #, it would open the last box (client/head/parts/last-box.js).
  home: `${SITE}/#about`,
};
