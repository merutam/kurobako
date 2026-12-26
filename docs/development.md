# Development

The API and the encrypted formats are documented on every instance at
`/k/protocol` (`src/web/server/documents/protocol.html`), for whoever writes a
server or a client; how to use one (browser, curl, `k.mjs`, `ksync`) is at
`/k/clients` (`clients.html`). This file is what the code and those pages do
not say.

## Layout

Hono owns routes, authentication and responses; pages are rendered with Hono
JSX. Bun and Cloudflare share everything but their adapters.

| Directory | What it holds |
| --- | --- |
| `src/domain` | Namespace rules (`namespace/`), the hub, contents, archives, push requests |
| `src/application` | Sends, edits, shares, views and backups over the domain |
| `src/protocol` | Bundle format and the live queue reducer |
| `src/http` | Routes and HTTP validation; domain errors become status codes |
| `src/infrastructure` | Bun and Cloudflare entrypoints, SQLite, S3/R2, timers, push sending |
| `src/web/server` | Pages |
| `src/web/client` | Browser code: `pages/` (one bundle each), `features/namespace/`, `lib/`, `shared/` (also run on the server) |
| `src/sdk/k.mjs` | The standalone client; `bun run build` copies it to `public/k.mjs` |

- Rows are one template, `shared/item-row.js`, given the server's string `h` or
  the browser's DOM `h`. The browser adopts the server's rows by hash
  (`data-made`) instead of rebuilding them. A namespace, a shared view and a
  shared item are the same list (`features/namespace/item-list.js`) over
  different modes (`modes.js` documents the contract).
- `NamespaceCore` is one Durable Object (one SQLite file on Bun). Its tables
  have their own modules beside it; the Cloudflare adapter serializes domain
  errors as tagged values for RPC.
- A page's script is one file. What few visits need (highlight.js, the QR code,
  `markdown-renderer.js`, `media-feed-page.js`) loads on use, and is handed what
  it shares with the page instead of importing it: a shared module would split
  off into a chunk every page waits for.
- No front-end framework: Solid was weighed for the composer and left out (its
  runtime alone would put the namespace page over the bundle budget, and Bun
  does not compile its JSX).

## Guarantees worth keeping

- **Storage budget.** A namespace journals a reservation token before asking
  the hub, and reports committed bytes after. A failed report never fails a
  committed write: the journal and a retry alarm reconcile it. If the hub is
  down before reserving, writes fail closed. The budget is per backend.
- **Blobs.** Uploads go to storage before the namespace commits. A known
  refusal (write denied, view changed, storage full) deletes the upload; an
  ambiguous failure keeps it (it may be committed) and looks the object key up.
  Object deletes are journaled and retried by the alarm. Never delete a blob on
  a timeout alone.
- **Limited reads.** A read opens storage first, then claims the item and
  object key atomically: a storage failure consumes nothing, a broken stream
  after the claim consumes the read. Limited texts never get public names.
- **Item IDs** can be drawn again once an item is gone, so removing an item
  drops it from the active view and forgets its share links, and new IDs avoid
  those frozen views still list.
- **Cleanup** re-checks that a namespace is still empty after every await.

## Shared views

A view's membership is frozen when another view replaces it; its items stay
live (edits show, deleted items drop out). Only a writer lists or rotates
views; rotation succeeds only against the item order and active view the
writer read, so no committed item misses the view active at its commit.

The browser clone sends through the destination's own mode as new items
(new IDs and keys, instance defaults for expiry and reads, `No-Dedup`). It is
not a snapshot: an item that changes while it is read is skipped, and an
interrupted clone says how far it got.

Not done: encrypted backups cannot be imported into a namespace with an active
view (409, as the client would have to reseal view entries), and the public
listing of views (`/p`) is on hold.

## Design

Kurobako follows the mugens identity: yami's warm grey paper and near-black ink, thin rules, titles
in a serif and one accent, amber. Every value lives in
`src/web/client/styles/tokens.css`: colors, the lines made of them
(`--line-thin`, `--line-strong`, `--line-field`, `--focus`), type sizes,
spacing, control sizes (`--hit`, `--control`, `--check`) and the few colors
fixed across themes (media on black, the QR code's paper).
`styles.css` writes no color and almost no size of its own, so a theme, or
the `/k/theme` presets on a visitor's device, changes everything at once.

In `styles.css`, element defaults (buttons, fields) sit in `:where()`, weightless,
so a component's class wins without repeating them for `:hover`; one rule
each draws a ruled list (`.items`, `.recent-list`, `.file-list`, `.ruled-rows`,
`.log-list`, tables), a small button, a word in brackets that acts, and the
small muted line (`.hint`, `.page-meta`, `.back-link`). Sections run from base
to components, in ascending specificity, then the stack rhythm and the phone
layout last.

- One column, no header bar and no sidebar: each page starts with its title.
  The way home is the footer's *kurobako*, after the `≡| |≡` signature, with
  the version and the theme toggle under it; the links sit on the right in
  short columns, every footer line the same height.
- Titles (h1, h2, h3) in Newsreader 400 (`--font-display`), self-hosted as
  one static instance (opsz 36) cut to ASCII and a few punctuation marks,
  12 kB, since every title is in English: the build names the font by its contents, as the CSP allows no other
  font source. Everything else stays mono. Under an h1 and beside an h2, the
  title in Japanese, smaller and muted (`Heading` in `layout.tsx`): outside the
  heading, so scripts that rename it keep the line, and hidden from screen
  readers. Every page's h1 and section h2 has one, the documents' too (written
  out in their HTML), except where the title carries its own small print
  (Items 5/20).
- One kind of link: the surrounding text's color, a faint underline in it, the
  accent on hover. One way back: `BackLink` above the title, which `Layout` puts on every page but home (`← kurobako`, or `← back` on the pages the footer leads to; the access log names its namespace). A page's counts and links under its title (`page-meta`,
  `namespace-intro`) are small and muted; no `*` or `#` prefixes anywhere.
- Lists and tables are rows between a strong rule at each end and thin rules
  between: no boxes, no cards. Rules are continuous, never dashed.
- The accent marks action, selection and the open row's position; `ok` and
  `err` mark states.
- Four kinds of button, by what they do, and no other:
  - primary (`.primary`): the main action, one per screen, filled in the accent;
  - secondary (no class): a complete action, bordered by the strong line. Like
    the primary, it begins with a capital: `Save zip`, `Copy`;
  - navigation: a link (`a`), underlined, to another page, never dressed as
    a button;
  - tertiary (`.tertiary`): a lowercase word in muted brackets, `[settings]`,
    no frame or fill, for what acts beside the work: a row's actions, what
    opens a popup or toggles, a choice among a few options
    (`open: [one] [several] [all]`). Pressed or chosen, it is set in the
    accent; one that deletes is red. A link that acts (a download, the media
    view) takes it too.

  Not buttons in looks: a row's title, a picked file's name, a preview, tabs,
  and the `×` that dismisses a status or closes a tab. Words, not icons; no
  emoji.
- A select on a namespace page is drawn by the site (`lib/picker.js`): its value
  in brackets, `[Markdown]`, opening a popup of ruled rows. The `<select>` stays
  underneath, holding the value, and is what shows without a script.
- An item is edited in its own place (`item-editor.js`): its row gives way to a
  copy of the composer, its name where the tabs are, `[cancel]` and Save under it. The send
  form keeps what it holds, and leaving asks only when something changed. On a
  phone the editor, like the send form while writing, fills the screen the
  keyboard leaves, its buttons at the foot in a thumb's reach, and Back leaves it.
- A text's row shows the text, its first three lines, not a name: every text
  has one, but unless someone chose it, it is only the text's first words. A
  chosen name shows small and muted over them. Open, the text takes their
  place, so nothing shows twice. An encrypted text's row has only its title
  until it opens. A file's row shows its name. The same row on a phone and on
  a desktop; only where its actions sit changes.
- A text opens whole: it wraps, and one taller than its box has `[show all]`.
  Only code of several lines has line numbers, and not on a phone.
- On a phone an item is two lines: position, name and facts, then its actions
  under the name.
- An error a person meets (a GET that accepts HTML) is a page; clients get the
  same words as JSON (`errorPage` in `app.ts`).
- Rules are square whatever the theme's `--radius`: corners are for boxes.
- Tabs are words on a thin line: the chosen one in ink over a 2px accent
  line, the others muted, underlined under the pointer; `[+]` adds one.
- The composer is one frame (`.composer`): its tabs on top, the text (or the
  files) in the middle, and the text's bar at the foot, thin rules between
  and no frame of their own inside it. The bar holds the syntax and
  `[preview]` on the left, the size and the caret's place on the right. Under
  the frame, `[settings]` (its popup opens above it) on the left and Send on
  the right: the options sit beside the action they change.
- The mark on its plate is the one illustration, on the home page only: the
  plate in the theme's `--chip`, the mark in its ink and accent, so every
  theme redraws it.
- Instant: no animation, spinner or skeleton (the Top button's scroll, which
  respects reduced motion, is the one motion). No shadows, gradients or blur.
- Clickable things are at least 44 × 44 px (`--hit`; `--control`, for the
  smaller buttons, is the same), focus shows in the accent, body text keeps
  4.5:1 contrast, and reading works without JavaScript.
- Recent namespaces (home and share pages) are plain ones only: an encrypted
  namespace's address holds its secret name, the key to its items, and it is
  never written to storage. Entries older versions kept are dropped on read.

## Checks

```sh
bun run test           # build, Workers (vitest) and Bun tests
bun run typecheck
bun run lint
bun run test:browser   # Playwright; needs Chromium: bunx playwright install chromium
```

`test/shared/` runs against both the Worker and Bun; `test/bun/` is the Bun
server end to end (each file starts its own server from `harness.ts`);
`test/regressions.test.ts` holds focused regressions; `test/browser/` drives
the pages. On NixOS, point Playwright at a system browser with
`PLAYWRIGHT_CHROMIUM_EXECUTABLE`.

The build fails when a page's first JavaScript passes 100 kB minified and
prints every page's size. `src/worker-configuration.d.ts` is generated by
`bun run types` (typecheck runs it).
