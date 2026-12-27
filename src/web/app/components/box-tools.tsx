// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentProps } from "preact";
import { isEncrypted } from "../lib/places";
import type { Abilities, Listing } from "../sources/source";
import css from "./box-tools.module.css";
import { NotifyRow } from "./notify-row";
import { RememberRow } from "./remember-row";
import { LinkRow, Row } from "./row";
import { type SitePanel, SiteTools } from "./site-tools";

export type Page = SitePanel | "share" | "log" | "settings" | "backup" | "clone";

/** What there is to do with a box besides sending to it, and what every page offers. */
export const BoxTools = ({
  listing,
  abilities,
  onPage,
  onRefresh,
  onSelect,
  ...site
}: Omit<ComponentProps<typeof SiteTools>, "onPage" | "children"> & {
  /** null until it is known. */
  listing: Listing | null;
  abilities: Abilities;
  onPage: (page: Page) => void;
  onRefresh: () => void;
  /** Several items at once; null where nothing can be done with them. */
  onSelect: (() => void) | null;
}) => {
  /** Whether the server does all that is offered here. */
  const current = Boolean(listing?.limits);
  const shared = Boolean(listing?.shared);
  return (
    <SiteTools {...site} onPage={onPage}>
      <Row icon="share" note="QR code" disabled={!listing} onClick={() => onPage("share")}>
        {shared ? "Share this view" : "Share this box"}
      </Row>
      {abilities.clone && (
        <Row icon="copy" disabled={!listing} onClick={() => onPage("clone")}>
          Copy to a new box
        </Row>
      )}
      {onSelect && (
        <Row icon="task" onClick={onSelect}>
          Select items
        </Row>
      )}
      {!shared && (
        <Row icon="log" disabled={!current} onClick={() => onPage("log")}>
          Access log
        </Row>
      )}
      {!listing?.readOnly && (
        <Row icon="settings" disabled={!current} onClick={() => onPage("settings")}>
          Send settings
        </Row>
      )}
      {shared && listing ? (
        <LinkRow icon="out" href={listing.links.json}>
          Items as JSON
        </LinkRow>
      ) : (
        <Row icon="down" disabled={!listing} onClick={() => onPage("backup")}>
          Backup, JSON
        </Row>
      )}
      {/* What only the site or only the MCP app has: together, so that the rest keeps its order. */}
      {abilities.follow && <NotifyRow follow={abilities.follow} />}
      {site.box && isEncrypted(site.box) && site.places.kept && (
        <RememberRow box={site.box} kept={site.places.kept} forget={site.places.forget} />
      )}
      {!abilities.near && (
        <Row icon="refresh" onClick={onRefresh}>
          Refresh
        </Row>
      )}
      {!site.places.go && listing && (
        <LinkRow icon="out" href={listing.url}>
          Open on the site
        </LinkRow>
      )}
      {listing && !current && (
        <p class={css.old}>
          What is greyed out works once this Kurobako server has its newest version.
        </p>
      )}
    </SiteTools>
  );
};
