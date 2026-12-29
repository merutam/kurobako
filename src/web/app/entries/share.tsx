// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Where Android's Share menu leads (src/web/server/share.tsx).
import { render } from "preact";
import "../fonts.css";
import "../tokens.css";
import "../layout.css";
import "../controls.css";
import "../pages.css";
import { Share } from "../components/share";
import { drawSide } from "../side";

drawSide();
render(<Share />, document.getElementById("share") as HTMLElement);
