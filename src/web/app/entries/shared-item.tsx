// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// One shared item (src/web/server/shared-item.tsx), whose page has it readable without a script.
import { render } from "preact";
import "../fonts.css";
import "../tokens.css";
import "../layout.css";
import "../controls.css";
import "../pages.css";
import { readConfig } from "../../client/lib/common.js";
import { SharedItem } from "../components/shared-item";
import { drawSide } from "../side";
import type { Raw } from "../sources/mode-source";
import { sharedSource } from "../sources/shared";

drawSide();
const root = document.getElementById("item") as HTMLElement;
const path = window.location.pathname.replace(/\/$/, "");
const token = path.slice(path.lastIndexOf("/") + 1);
const item: Omit<Raw, "id"> = JSON.parse(document.getElementById("item-data")?.textContent ?? "");
const items = [{ ...item, id: token }];
sharedSource({ path, one: true, items, config: readConfig() }).then((source) => {
  root.replaceChildren();
  render(<SharedItem source={source} token={token} />, root);
});
// Another key.
window.addEventListener("hashchange", () => window.location.reload());
