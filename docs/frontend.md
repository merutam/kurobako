# Frontend

The server draws most pages, as HTML. The app, in Preact, draws what one does
with a box.

| Directory | What it has |
| --- | --- |
| `src/web/server` | the pages, in Hono JSX |
| `src/web/server/documents` | `/.protocol`, `/.clients` and `/.licenses`, in Markdown |
| `src/web/app` | the app, in Preact and CSS Modules |
| `src/web/client/pages` | the scripts of the admin page and of an encrypted box's log |
| `src/web/client/head` | a script that runs before the first paint |
| `src/web/client/lib` | code of the browser: names, encryption, requests |
| `src/web/client/shared` | code that the server uses too |
| `public/sw.js` | the service worker: plays encrypted media, receives shares and notifications |

## Pages

| Page | Who draws it |
| --- | --- |
| a box, a shared view | the app, all of it (`app.tsx`) |
| a shared item, `/.share` | the server. The app draws the side and the item |
| home, documents, log, login, errors | the server. The app draws the side (`home.tsx`) |

- Home, the documents, a plain box's log and a plain shared item can be read
  without JavaScript. Login forms work without it too.
- The documents become HTML in `server/markdown.ts`, which only knows the Markdown
  they use today. The list of sections comes from their `h2` and `h3`.
- `/` opens the last plain box of the device, before the first paint
  (`head/parts/last-box.js`). `/#about` always shows the home page.
- Sending from a page that is not a box asks for one, and the page becomes that box
  without loading another (`here.tsx`). What is being sent stays in memory.

## The app

| File | What it does |
| --- | --- |
| `entries/` | one file for each kind of page |
| `sources/source.ts` | `Source`: all the app knows of where items come from |
| `sources/mode-source.ts` | makes a `Source` of a box, plain or encrypted |
| `sources/shared.ts` | makes one of a shared link, for reading only |
| `hooks/use-sending.ts` | pasting, attaching, writing and sending, on every page |
| `hooks/use-dialog.ts` | everything that opens over the page: closing, Back, the phone's keyboard |
| `lib/markdown.ts`, `lib/markdown-editor.ts` | show and write Markdown. From yami's `social/markdown` |

What only some boxes can do is in `Abilities`, in `source.ts`. How a box stores its
items is a mode, in `client/lib/modes.js`.

## Styles

| File | For |
| --- | --- |
| `tokens.css` | every color, size and space |
| `layout.css` | the layout of every page |
| `controls.css` | buttons, fields, errors, the color of each kind of item |
| `pages.css` | pages drawn by the server |
| `text.css` | pages of words and forms, inside `.text` only |
| `*.module.css` | what is different in one component |

## Build

`src/web/client/build.ts` makes one script and one stylesheet for each page.

- On Cloudflare, `ops/build.ts` writes them to `dist/`. The Bun server makes them
  as it starts, or reads them from `CLIENT_DIR`.
- The build fails when a page's first JavaScript passes 128 kB, minified.
- What few people need loads on use: highlight.js, the Markdown editor, a photo's
  gestures and `here.tsx`.
- The editor and the gestures import nothing at run time. Otherwise Bun would move
  what they share with the page to one more file, and every page would ask for it.

## Things that break easily

### Secret names

An encrypted box's name is its key. Never write it to storage, unless the person
turned on *Remember on this device* for that box (`kept` in
`client/lib/recent.js`). The home page never opens an encrypted box by itself.

### First frame

A box's first frame already has its items: they come in the page, its fonts load
ahead, and the paint waits for its script. Without any of the three, the page
blinks.

### Going back

Firefox does not keep a page with an open connection for Back. `lib/leaving.ts`
closes the live connection before the page goes.

### Installed

Links to the site open in place (`lib/new-tab.ts`). In a new window, a phone's Back
would close the app.

A download's link has `download`, so that it neither opens a window nor takes the
app's place.

### Photos and videos

A photo loads when it comes near the screen, over a blur made by the browser that
sent it. The server never opens an image. Encrypted photos and videos go through
the service worker.

### Sound

It keeps playing after its item closes, because `hooks/use-player.ts` moves its
`<audio>` to a hidden place. If the element leaves the page, it stops.

### Text field

With a format chosen, the letters are transparent, over a colored copy. Nothing in
the copy may change a letter's width.
