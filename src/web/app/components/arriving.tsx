// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { boxTitle, isEncrypted } from "../lib/places";
import { Title } from "./title";
import { Waiting } from "./waiting";
import css from "./waiting.module.css";

/** A box on its way, in the place of the words of a page that is not one (home.tsx). */
export const Arriving = ({ box }: { box: string }) => (
  <>
    <div class="top">
      <Title name={boxTitle(box)} locked={isEncrypted(box)} listing={null} />
    </div>
    <main class={`main ${css.main}`}>
      <Waiting name={boxTitle(box)} />
    </main>
  </>
);
