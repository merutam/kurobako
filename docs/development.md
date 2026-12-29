# Development

Every instance documents the API and the encrypted formats at `/.protocol`, and
its clients at `/.clients` (`src/web/server/documents/`). This file has what the
code and those pages do not say.

## Layout

Hono owns routes, authentication and responses; pages are rendered with Hono
JSX. Bun and Cloudflare share everything but their adapters.

| Directory | What it holds |
| --- | --- |
| `src/domain` | Namespace rules (`namespace/`), the hub, contents, archives, push requests |
| `src/application` | Sends, edits, shares, views and backups over the domain |
| `src/protocol` | The live queue reducer |
| `src/http` | Routes and HTTP validation; domain errors become status codes |
| `src/infrastructure` | Bun and Cloudflare entrypoints, SQLite, S3/R2, timers, push sending |
| `src/web/server` | Pages |
| `src/web/app` | The app: a box's page, on the site and inside an AI assistant |
| `src/web/client` | Browser code: `pages/` (one bundle each), `head/`, `lib/`, `shared/` (also run on the server) |
| `src/sdk/k.mjs` | The standalone client; `bun run build` copies it to `public/k.mjs` |

- `src/web/app` is the app that draws a box: Preact, TSX and CSS Modules, in
  files of its own (`tsconfig.json` there sets Preact's JSX; the server's pages
  use Hono's). `/<name>` and `/.e` serve an empty page with a plain box's queue in
  it (`src/web/server/box.tsx`), and the app draws the rest. The home page and the
  documents stay HTML from the server, for bots and readers without scripts, in
  the app's look and layout (`components/page.tsx`, `src/web/app/pages.css`).
- Three kinds of address (`domain/routing.ts`): `/.x` is the server's, `/ns.x` is
  about a namespace, `/ns/x` is an item. A name never has a dot, so no route
  hides an item. A new route about a namespace is a suffix (`space.at("x")` in
  `http/namespaces.tsx`), also in `SUFFIX`, which takes it to its server.
- An item's bare address never spends a read, since previews and scripts follow
  links: `serveItem`'s `closed` answers with a page (`server/limited.tsx`). `/c`
  and `/d` open it; a `HEAD` never does.
- Search engines list the home page and the documents alone (`INDEXED_PATHS`): any
  other answer has `X-Robots-Tag: noindex`, as a box's link may end up in public.
- The documents are Markdown (`server/documents/*.md`), served as they are at
  their address with `.md` and made HTML by `server/markdown.ts`, which knows only
  what they use. On Cloudflare, `ops/build.ts` does it once.
- `/` opens the last plain box of the device, before anything shows
  (`client/head/parts/last-box.js`). Without one it is the home page, which is
  always at `/#about`: a box still without a name (`app/home.tsx`), whose first
  send asks for the box and then opens it. The tiles in it are the server's HTML.
- A document's "On this page", and its links at the top on a phone, are made from
  its `h2` and `h3` (`sectionsOf` in `server/documents.tsx`, which gives them IDs).
- The app knows only a `Source` (`sources/source.ts`). `sources/mode-source.ts`
  makes one of a mode (`client/lib/modes.js`: how items are stored,
  plain or encrypted) and a way for requests to travel: `sources/site.ts` over
  the site's own API and `sources/live.ts`; `sources/mcp-encrypted.ts` through
  the connector. `sources/mcp.ts` does plain boxes with the connector's tools.
  What only one place can do is in `Abilities`.
- What opens over the page is a `<dialog>` made with `hooks/use-dialog.ts`, which
  gives it its way out for free: the exit's animation (`lib/windows.ts`), Back on
  a touch screen (`lib/back.ts`) and a foot that stays over a phone's keyboard
  (`lib/keyboard.ts`). In a `Panel` the way out is always at the foot's left and
  the main action at its right, within a thumb's reach.
- Markdown (`lib/markdown.ts` shows it, `lib/markdown-editor.ts` writes it) comes
  from yami's `social/markdown`. The editor and `lib/gestures.ts` (a photo's zoom
  and swipe) load apart: they import nothing at run time, or Bun would split
  what the page shares with them into one more request.
- An encrypted box's name is its key: the app never writes it to storage unasked
  (*Remember on this device*, `components/remember-row.tsx`), nor gives it to the connector, whose `encrypted_box` tool (`src/http/mcp-encrypted.ts`)
  carries only what the page's own requests to `/.e/<id>` would.
- What is sent from the home page or a document goes from its box: once one is chosen,
  the page becomes that box in place (`here.tsx`), with what is being sent still in
  memory. Its code loads only then, and Back brings the page back. The HTML of these
  pages stays the server's, for bots too.
- The MCP app is the same app as a page inside an AI assistant, where it cannot
  fetch another site. `bun run build:mcp` writes it to `dist-mcp/`; it declares
  `ui` (`claims: "all"`) and the `mcp` capability: server `Kurobako`, every tool of
  `src/http/mcp.ts`. The server says what it can do in `limits` of `list_items`:
  without it, the app only lists and sends texts. Files go as base64 in JSON, so
  1 MB at most.
- The Bun server makes the browser's code as it starts (`bun run start`), unless
  `CLIENT_DIR` says where it is already made. The container and the Nix package
  make it as they are built (`ops/build-server.ts`), so they carry no Preact nor
  anything else that makes it: what the server itself imports is Hono alone, which
  `test/bun/packaged.test.ts` starts it with. They need `tsconfig.json` too: it tells
  Bun whose JSX the server's pages are.
- Every page has one layout (`app/layout.css`: `.shell`, `.side`, `.top`, `.main`,
  never wider than `--page`) and one side (`components/side.tsx`, with
  `site-tools.tsx`). A box and a shared view are `app.tsx`, whole. Every other
  page is the server's HTML (`server/components/page.tsx`: `Page`, `TextPage`,
  `DocumentPage`), where `app/home.tsx` draws the side; a shared item and the
  share page draw their `.main` too. `hooks/use-sending.ts` is how all of them
  paste, attach and write.
- A shared link is a source like any other (`sources/shared.ts`), for reading
  only. A shared item's page has it as HTML first, to be read without a script.
- What the server's pages and the app both draw has one stylesheet, with plain names:
  a page's title and its links (`.titled`, `.formats`) in `app/layout.css`; buttons,
  selects, ticks, errors and the ground of each kind of item in `app/controls.css`.
  A component's module changes only what is different there.
- `text.css`, only for the pages of words and forms, dresses plain tags inside
  `.text` alone, so that the side and the
  panels are the same on every page. Sizes come from the `--t-*` of `tokens.css`.
- The app's look follows mado and yami (their `ui/`), in `tokens.css`. A phone has
  the actions at its foot, a desktop in a left column. Each file sent is an item
  of its own.
- Links are made and read in `domain/tokens.ts`; only there is it known that
  former ones look different.
- A photo is fetched when its tile nears the screen (`components/photo.tsx`), an
  encrypted one through the service worker (`public/sw.js`), as videos are. Its
  blur (`lib/thumbhash.ts`) is made by the browser that sends it: the server
  neither opens images nor sees an encrypted one's.
- A phone on its side leaves some 100 px over its keyboard: there, panels one types
  in (`Panel`'s `typing`) start at the top, with the field and its buttons first.
- An address in a text is a link in the item's window. On its card, where a tap copies,
  Ctrl and a click open it (`addressAt` in `components/tile.tsx`).
- A key that does what a button does is written on the button (`components/keys.tsx`),
  where there is a mouse. `hooks/use-keys.ts` has those that are one letter: they rest
  while something is over the page or one writes.
- What only one place has (the site or the MCP app) is together in the menu, after the
  box's own rows and above Theme (`components/box-tools.tsx`).
- Texts are written in one field (`components/text-field.tsx`): of a format, its
  letters are transparent over a colored copy, so nothing in the copy may change
  a letter's width.
- What the writer sends goes on once it is closed (`hooks/use-sending.ts`), and a bar
  over the actions says how far it is, or that it failed (`components/sending-bar.tsx`).
- Holding an item chooses it (`hooks/use-hold.ts`), as does "Select items" in the menu:
  the actions then give their place to what is done with several (`components/selection.tsx`).
- `theme-color` is the page's ground (`paintBars` in `lib/look.ts`), kept for the next
  page's first moment. It is the status bar's color; an installed app's bar at the foot
  follows the manifest, which has one color for every theme.
- A sound plays on once its item is closed (`hooks/use-player.ts`): its `<audio>`
  moves between the item's sheet and a hidden place, and stops if it is ever out
  of the page. Going to another page ends it.
- An encrypted box shows its cards as its list comes, and each text as it comes
  (`sources/mode-source.ts`).
- Installed, links to the site open in the page's place (`lib/new-tab.ts`), or a
  phone's Back would close the app. `lib/leaving.ts` ends the live connection before
  the page goes: Firefox keeps for Back only a page without one, and reloads any
  other, which shows as a blink.
- A box's first frame is the box: its items come in the page (`Source.first`), its
  fonts are asked for ahead, and its script holds the paint (`Scripts`' `first`).
  Without any of the three, a wrong frame blinks when one comes back to it.
- `client/lib/modes.js` documents what a box and a shared link have in common.
- `NamespaceCore` is one Durable Object (one SQLite file on Bun). Its tables
  have their own modules beside it; the Cloudflare adapter serializes domain
  errors as tagged values for RPC.
- A page's script is one file. Only highlight.js loads on use, being large and
  needed by few items.
- Only the admin's page and an encrypted box's log have scripts of their own
  over the server's HTML (`client/pages/`).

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

The look is mado's and yami's: paper and ink, round buttons without outlines,
Zen Maru Gothic. Every value lives in `src/web/app/tokens.css`; what is
Kurobako's own is the color of each kind of item.

- One type scale (`--t-*`): a page's name at 30px, whatever the page. Words in
  500, titles, what acts and small labels in 700.
- On a phone the actions, the newest item and a panel's way out are at the foot,
  by the thumb; nothing at the top is to be pressed. On a desktop the same
  actions are in the left column.
- One main action a screen (`--acc`); the others are filled softly, the rest are
  rows with an icon. What deletes is red, and asks once more.
- What one taps is 48px tall, or 40px beside something else. Focus shows inside
  a row, around a button, and only for who uses the keyboard.
- An item shows itself, not a name: a text its words, a photo the photo.
- An error a person meets (a GET that accepts HTML) is a page; clients get the
  same words as JSON (`errorPage` in `app.ts`).
- The home page, the documents, the log and a plain shared item can be read
  without JavaScript, and the login forms work without it.
- Known boxes are plain ones: an encrypted box's address holds its secret name, the
  key to its items, and it is written to storage only if a person turns on *Remember
  on this device* for that box (`kept` in `client/lib/recent.js`). The home page's
  address never opens one by itself. Entries older versions kept are dropped on read.

## Checks

```sh
bun run check          # all of the below, side by side where it can (--quick: no browsers)

bun run test           # build, Workers (vitest) and Bun tests
bun run typecheck
bun run lint
bun run test:browser   # what the pages do, in Chrome, Firefox and WebKit
bun run test:screens   # how they look, against the pictures kept on this machine
bun run test:speed     # how fast they answer, against the times kept on this machine
```

`bunx playwright install chromium webkit` brings two of the browsers; Firefox is the
installed one. On NixOS Chromium and Firefox are the system's, found by themselves, and
`ops/webkit.sh` brings WebKit (`bun run check` calls it the first time): Playwright
drives only a build of its own, so an installed Epiphany does not do.
`PLAYWRIGHT_CHROMIUM_EXECUTABLE`, `PLAYWRIGHT_FIREFOX_EXECUTABLE` and
`PLAYWRIGHT_WEBKIT_EXECUTABLE` name others.

WebKit stands for Safari and every browser of an iPhone, but it is not one: a phone's
keyboard, bars and gestures are only seen on the phone.

`test/shared/` runs against both the Worker and Bun; `test/bun/` is the Bun
server end to end (each file starts its own server from `harness.ts`);
`test/regressions.test.ts` holds focused regressions; `test/browser/` drives
the pages.

Pictures and times depend on the machine's fonts, browser and processor, so they
are kept in `.checks/`, out of git. Take them from code known to be good, before
a change: `bun run test:screens --update-snapshots`, and the same with
`test:speed`. Each picture that changed is in `test-results/`, with what it was
and the difference. A new picture is kept as it is seen, and the test fails that
once, to say so.

The boxes in the pictures are those of `test/browser/still-server.ts`: its clock
stands still and its chance is always the same. A new state of a page is one more
line in `SCREENS` (`screens.spec.ts`). Firefox has a few limits in Playwright
(real touches, what a request carries, JavaScript off): each test says its own.

The build fails when a page's first JavaScript passes 128 kB minified and
prints what each script and its styles weigh. `bun run sizes` tells what each
page downloads on a first visit, HTML and fonts included, whole and gzipped.
`src/worker-configuration.d.ts` is generated by `bun run types` (typecheck runs
it).
