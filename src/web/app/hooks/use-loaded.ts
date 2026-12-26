// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useState } from "preact/hooks";

/** What `load` brings, once: undefined until then. The component is keyed by what it loads. */
export const useLoaded = <T>(load: (() => Promise<T>) | null) => {
  const [value, setValue] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    load?.().then(
      (loaded) => !gone && setValue(loaded),
      (problem: Error) => !gone && setError(problem.message),
    );
    return () => {
      gone = true;
    };
  }, []);
  return { value, error };
};
