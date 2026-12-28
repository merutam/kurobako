// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { Icon } from "./icon";
import css from "./sending-bar.module.css";

/** A send that goes on while the writer is closed, or that failed there: a tap opens it again. */
export const SendingBar = ({
  sending,
  error,
  onOpen,
}: {
  sending: string | null;
  error?: string;
  onOpen: () => void;
}) =>
  sending || error ? (
    // Around the button and not in it: what is in a button is only its name.
    <div role="status">
      <button
        type="button"
        class={sending ? css.bar : `${css.bar} ${css.failed}`}
        title={sending ? undefined : error}
        onClick={onOpen}
      >
        {sending ? <i class={css.turning} /> : <Icon name="refresh" size={20} />}
        <span>
          {sending ?? `Not sent. ${error}`}
          {sending && <small>Don't close this box</small>}
        </span>
      </button>
    </div>
  ) : null;
