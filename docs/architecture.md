# Architecture

One application, in Hono, runs on Cloudflare Workers and on Bun. Only the adapters
in `src/infrastructure` differ. The API and the encryption are in
[Protocol](https://k.mugens.org/.protocol).

## Layers

| Directory | What it has |
| --- | --- |
| `src/domain` | the rules: namespaces, the hub, contents, archives, tokens. Does not know where it runs |
| `src/application` | sends, edits, shares, views and backups, over the domain |
| `src/http` | routes, validation, logins and limits |
| `src/infrastructure` | the Cloudflare and Bun entrypoints, storage, timers and push |
| `src/protocol` | how a client applies live changes to a queue |
| `src/web` | the pages. See [Frontend](frontend.md) |
| `src/sdk/k.mjs` | the command-line client. The browser uses its encryption too |

`src/app.ts` puts the routes together. A `DomainError` becomes its status code, as
JSON, or as a page for a `GET` that accepts HTML.

## Platforms

| | Cloudflare | Bun |
| --- | --- | --- |
| a namespace (`NamespaceCore`) | a Durable Object | a SQLite file |
| the hub (`HubCore`) | one Durable Object | `hub.sqlite` |
| files and long texts | R2 | an S3 store |
| timers | the object's alarm | a timer, saved in `hub.sqlite` |
| scripts, icons and documents | `dist/`, without running the Worker | the server |

A namespace has its items, views, access log and notification subscriptions. The
hub has what is of the whole site: share tokens, stats, the storage budget and
failed logins.

On Cloudflare, calls to both go over RPC, which loses an error's class: the
adapter sends a `DomainError` as a value and throws it again on the other side.

## Addresses

| Address | What it is |
| --- | --- |
| `/.x` | the server's own |
| `/ns.x` | about a namespace |
| `/ns/x` | an item |

A name never has a dot, so no route hides an item. To add a route about a
namespace, use `space.at("x")`, as in `src/http/views.tsx`, and add `x` to
`SUFFIX` in `src/domain/routing.ts`: the router needs it to find the
[server](cluster.md#several-servers).

- When a route answers for a namespace that does not exist, it calls
  `c.set("miss", true)`. That counts toward `MISSES_PER_MINUTE`, so names cannot
  be guessed at speed.
- In a private instance, a new `/.x` asks for the key, unless `isOpen` in
  `src/http/access.tsx` has it.
- Only `INDEXED_PATHS` can appear in search engines. Everything else has
  `X-Robots-Tag: noindex`.

## What to keep true

### Files

- A file is stored before its item. If the namespace refuses the item, the file is
  deleted.
- After any other failure, the file stays, as the item may have been saved. Never
  delete a file because of a timeout.
- Deletes are written down first, and the alarm tries again those that fail.

### Limited reads

- Only `/c` and `/d` spend a read. An item's own address shows a page instead,
  since link previews open it. A `HEAD` never spends one.
- The file is opened first, then the read is spent. If storage fails, nothing is
  spent. If the connection drops after that, the read is gone.
- A text with limited reads has no public name.

### Storage budget

- With `MAX_STORAGE_BYTES`, a namespace reserves room in the hub before it saves,
  and reports what it has after. It writes the reservation down before asking.
- If the hub does not answer the reservation, the send fails. If it misses the
  report, the send stands, and the alarm reports again.

### IDs

An item's ID can be used again once it is gone. So a deleted item leaves the
active view and loses its share links, and a new ID is never one that a frozen
view lists.

### Cleanup

An empty namespace is deleted after a while. Check again that it is empty after
each `await`: something may have been sent meanwhile.

## Shared views

A new view freezes the list of the previous one. The items in it still change and
expire.

- Making a view fails if the items or the active view changed since the client
  read them, so no item is left out.
- Only who can write can list or make views.
- *Copy to a new box*, in a view's menu, sends its items to an empty box, as new
  ones. An item that changes meanwhile is skipped.
- A backup cannot be restored into an encrypted namespace with an active view:
  the client would have to seal the view's entries again.
