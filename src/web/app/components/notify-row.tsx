// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useState } from "preact/hooks";
import { useTask } from "../hooks/use-task";
import type { Abilities } from "../sources/source";
import { Problem } from "./problem";
import { Row } from "./row";

export const NotifyRow = ({ follow }: { follow: NonNullable<Abilities["follow"]> }) => {
  const [on, setOn] = useState<boolean | null>(null);
  const { busy, error, run } = useTask();
  useEffect(() => {
    follow.on().then(setOn, () => setOn(false));
  }, [follow]);
  return (
    <>
      <Row
        icon="bell"
        note={on === null ? "" : on ? "on" : "off"}
        disabled={busy || on === null}
        onClick={() =>
          run(async () => {
            await follow.set(!on);
            setOn(!on);
          })
        }
      >
        Notify this device
      </Row>
      {error && <Problem>{error}</Problem>}
    </>
  );
};
