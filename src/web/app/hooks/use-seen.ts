// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { RefObject } from "preact";
import { useEffect, useState } from "preact/hooks";

/** A little before: a full box is little more than a phone's screen. */
const MARGIN = "200px 0px";

/** Whether an element has come near the screen; true from then on. */
export const useSeen = (place: RefObject<Element | null>) => {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !place.current) return;
    // scrollMargin, where there is one, counts for what scrolls inside the page too.
    const options = { rootMargin: MARGIN, scrollMargin: MARGIN };
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(({ isIntersecting }) => isIntersecting)) setSeen(true);
    }, options);
    observer.observe(place.current);
    return () => observer.disconnect();
  }, [place, seen]);
  return seen;
};
