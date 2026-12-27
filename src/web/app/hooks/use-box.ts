// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { fitting } from "../lib/files";
import { type SendSettings, textName } from "../lib/send-settings";
import type {
  Abilities,
  Change,
  Contents,
  Item,
  Listing,
  Problem,
  Source,
} from "../sources/source";

type State = { listing: Listing | null; problem: Problem | null };
const EMPTY: State = { listing: null, problem: null };

const withItem = ({ listing }: State, item: Item): State => ({
  listing: listing && {
    ...listing,
    items: [item, ...listing.items.filter(({ id }) => id !== item.id)],
  },
  problem: null,
});

const NOTHING: Abilities = { near: false, opens: false };

/**
 * Asked once for each item, so that two taps spend one read. Far ones one at a time: a wall of
 * photos would ask an MCP connector for all at once.
 */
const createReader = (source: Source, box: string, near: boolean) => {
  const known = new Map<string, Promise<Contents>>();
  let last: Promise<unknown> = Promise.resolve();
  return (item: Item) => {
    const key = `${item.id} ${item.updatedAt ?? ""}`;
    const found = known.get(key);
    if (found) return found;
    const reading = (near ? Promise.resolve() : last).then(() => source.read(box, item));
    known.set(key, reading);
    last = reading.catch(() => known.delete(key));
    return reading;
  };
};
export type Reader = ReturnType<typeof createReader>;

/** A box's items, kept current, and what can be done with them. */
export const useBox = (source: Source | null | undefined, box: string | null) => {
  const [state, setState] = useState<State>(() =>
    source?.first ? { listing: source.first, problem: null } : EMPTY,
  );

  const onList = useCallback((listing: Listing) => setState({ listing, problem: null }), []);
  /** A passing problem keeps what is on screen; any other takes it away. */
  const onProblem = useCallback(
    (problem: Problem) =>
      setState(({ listing }) => ({ listing: problem.passing ? listing : null, problem })),
    [],
  );

  useEffect(() => {
    // What came with the page stays while it is asked whether it is still so.
    if (!source?.first) setState(EMPTY);
    if (source && box) return source.watch(box, onList, onProblem);
  }, [source, box, onList, onProblem]);

  const refresh = useCallback(async () => {
    if (!source || !box) return;
    try {
      onList(await source.list(box));
    } catch (error) {
      onProblem(error as Problem);
    }
  }, [source, box, onList, onProblem]);

  const abilities = useMemo(() => (source && box ? source.abilities(box) : NOTHING), [source, box]);
  const { near } = abilities;
  const fileBytes = state.listing?.limits?.fileBytes ?? 0;
  /** These reject with a Problem. */
  const actions = useMemo(() => {
    if (!source || !box) return null;
    return {
      read: createReader(source, box, near),
      sendText: async (text: string, settings: SendSettings) => {
        const item = await source.sendText(box, text, textName(settings), settings);
        setState((before) => withItem(before, item));
      },
      sendFile: async (file: File, settings: SendSettings) => {
        const item = await source.sendFile(box, await fitting(file, fileBytes, !near), settings);
        setState((before) => withItem(before, item));
      },
      edit: async (item: Item, change: Change) => {
        const edited = await source.edit(box, item, change);
        setState(({ listing, problem }) => ({
          listing: listing && {
            ...listing,
            items: listing.items.map((other) => (other.id === edited.id ? edited : other)),
          },
          problem,
        }));
      },
      remove: async (item: Item) => {
        await source.remove(box, item.id);
        setState(({ listing, problem }) => ({
          listing: listing && {
            ...listing,
            items: listing.items.filter(({ id }) => id !== item.id),
          },
          problem,
        }));
      },
      shareItem: (item: Item) => source.shareItem(box, item.id),
      shareBox: () => source.shareBox(box),
      views: () => source.views(box),
      visitors: () => source.visitors(box),
    };
  }, [source, box, fileBytes, near]);

  return { ...state, refresh, actions, abilities };
};
export type Actions = NonNullable<ReturnType<typeof useBox>["actions"]>;
