<!--
  SPDX-License-Identifier: AGPL-3.0-or-later
  Copyright (C) 2026 Kurobako contributors
-->
# Protocol

Version 10 of Kurobako's HTTP API, backup format and encryption. To use a
server, see [Clients](/.clients).

Binary values in text are base64url without padding
([RFC 4648 §5](https://www.rfc-editor.org/rfc/rfc4648#section-5)). Errors are
JSON, `{"error": "…"}`.

## HTTP API

### Addresses

| Address | What it is |
| --- | --- |
| `/<name>` | a plain namespace |
| `/.e/<id>` | an encrypted namespace, by its public ID |
| `<ns>.<suffix>` | something about a namespace: `/notes.json`, `/notes.log` |
| `<ns>/<item>` | an item |
| `/.i/<token>` | a shared item |
| `/.v/<token>` | a shared view |

A name has up to 64 lowercase letters, digits, `-` and `_`, and starts and ends
with a letter or a digit. Any other path that starts with `/.` is the server's
own and not part of the protocol.

### Model

A namespace is a queue of items, texts and files, newest first. The first send
creates it. It keeps its `maxItems` newest items, each until it expires.

There are no accounts. Whoever knows a plain namespace's name can read and write
it.

An encrypted namespace holds items sealed by the client. Clients show it as
`/.e#<secret name>`; browsers do not send what follows the `#`. Whoever has its
ID can list and download the sealed items. Writing takes a `Write-Key` derived
from the secret name: `401` without one, `403` with the wrong one.

### Discovery

`GET /.well-known/kurobako` describes the server. It is at the domain's root
even when the server is under a path, and allows any origin. Every other path
here comes after `base`.

| Field | Meaning |
| --- | --- |
| `base` | the server's path, such as `/box`, or empty |
| `protocol` | `10`. Stop if it is not the version your client was written for |
| `maxFileBytes`, `maxTextBytes` | the largest file and text |
| `inlineTextBytes` | longer texts are listed with a `preview` in place of `text` |
| `maxItems` | how many items a namespace keeps |
| `itemTtlSeconds` | how long an item lasts by default; `0` for no expiry |
| `sendsPerMinute`, `missesPerMinute` | sends, and requests for things that do not exist, allowed per client. Past them, `429` with `Retry-After` |
| `maxStorageBytes` | room for all items together, or `null`. A send that does not fit gets `507` |
| `namespace.pattern`, `namespace.maxLength` | what a plain name may be |
| `sealed.maxNameLength` | the longest secret name |
| `live` | the WebSocket's `ping` and `pong` messages, and `pingSeconds` |
| `push` | the VAPID `publicKey`, or `null` without notifications |
| `private` | `true` when requests need `Authorization: Bearer <key>`. Share links may not need it |

### Namespaces

`<ns>` is `/<name>` or `/.e/<id>`.

| Request | Answer |
| --- | --- |
| `GET <ns>.json` | the items, as an array. `Queue-Revision` numbers this state of the queue. `?summary` cuts long texts to a `preview`, `?limit=n` gives the n newest |
| `GET /<name>.md` | the items as Markdown, a section each. Takes `?limit=n`. Plain namespaces only |
| `POST <ns>` | sends a text or a file: `201` with the item. See [Sending](#sending) |
| `PUT /<name>/<filename>` | a shortcut for `curl -T`: the same as a `POST` of a file with that `Filename`, unless the header is there too. It adds an item, never replaces one. Plain namespaces only |
| `GET <ns>.live` | a WebSocket. See [Live updates](#live-updates) |
| `GET <ns>.log.json` | the addresses that opened the namespace |
| `GET <ns>.zip`, `<ns>.tar` | a backup. `?since=<date>` leaves out what has not changed since. `?max=<bytes>` limits its size: when `Kurobako-Next` comes back, pass it as `?after=` for the next part |
| `POST` or `PUT <ns>.import` | restores a backup: `{"restored", "skipped", "rejected", "namespaces"}`, the items of each kind and how many namespaces it had |
| `GET <ns>.views`, `POST <ns>.views` | lists or makes shared views. See [Views](#views) |
| `POST <ns>.push` | subscribes a Web Push subscription, sent as JSON, to new items. With `?off`, removes the one with that `endpoint`. `404` when `push` is `null` |

### Items

`<item>` is one of:

- a position: `1` is the newest, `0` the oldest;
- a six-letter ID;
- in a plain namespace, a name or its start, in any case: `/notes/report` finds
  `Report 2024.pdf`.

| Request | Answer |
| --- | --- |
| `GET <ns>/<item>` | its contents. For an item with limited reads, an HTML page instead, and no read is spent |
| `GET <ns>/<item>/c` | its contents. Takes a `Range` |
| `GET <ns>/<item>/d` | the same, as a download with its name |
| `GET <ns>/<item>.json` | the item and its `position`, plus its `shareUrl` for a client that may write. An item whose name ends in `.json` answers with its contents |
| `GET` or `POST <ns>/<item>/s` | its share link, as text. Always the same one. Needs the `Write-Key` |
| `POST <ns>/<item>/e` | replaces its contents. See [Edits](#edits) |
| `POST <ns>/<item>/n` | renames it to the body. An empty body gives a text its default name, and an image or a video keeps its extension. An encrypted item takes `Sealed-Metadata` and `If-Match` instead |
| `DELETE <ns>/<item>` | `{"ok": true}` |

A `HEAD` never spends a read.

### Share links

A token is 15 characters of Crockford's base32, as in `k7m2p-x9qr4-tn3wd`. Case
and hyphens do not matter; `o` reads as `0`, `i` and `l` as `1`. Older tokens
have 14 characters of base64url, in which case matters.

| Request | Answer |
| --- | --- |
| `GET /.i/<token>` | an HTML page |
| `GET /.i/<token>.json` | the item, with its token as `id` |
| `GET /.i/<token>.md` | the same as Markdown. Not for an encrypted item |
| `GET /.i/<token>/c`, `/d` | its contents, or a download |
| `GET /.v/<token>` | an HTML page |
| `GET /.v/<token>.json` | the view's items, as in a namespace, with their tokens as IDs. Takes `?summary` and `?limit=n`. `View-Active` says whether new sends join it |
| `GET /.v/<token>.md` | the same as Markdown. Takes `?limit=n`. Not for encrypted items |
| `GET /.v/<token>/<item>` | an item, by position or token, with `/c`, `/d`, `.json` and `/s` as in a namespace |

### Item objects

Every item has `id`, `kind`, `size` in bytes, `createdAt` and `expiresAt`
(`null` for never). `updatedAt` appears after the first change. In a plain
namespace, `kind` is:

- `text`, with `name`, and `text` or `preview`;
- `image` or `file`, with `filename` and `mime`. An image may have a
  `thumbhash`.

The server finds the type in the first bytes, not in the name:

| Contents | Type |
| --- | --- |
| PNG, JPEG, GIF, WebP, AVIF, HEIC | an image |
| SVG | an image, when `<svg` is the root element within the first 1,024 bytes, after at most a declaration, comments and a doctype without `[` |
| MP4, MOV, WebM, Matroska | a file, `video/*` |
| MP3, M4A, WAV, FLAC, Ogg | a file, `audio/*`. An MP4 counts as audio when its name ends in `.m4a` or `.m4b` |
| starts with `%PDF-` | a file, `application/pdf` |
| anything else | a file, `application/octet-stream` |

Contents come with `Content-Security-Policy: default-src 'none'; sandbox`, which
stops an SVG's scripts.

### Sending

`Content-Type: text/plain` or `application/x-www-form-urlencoded` sends a UTF-8
text. Any other type sends a file. An empty body gets `400`.

| Header | Effect |
| --- | --- |
| `Text-Name` | a text's name, percent-encoded: up to 200 characters, with `-` for each slash. Without it, its first words, up to 80 characters |
| `Filename` | a file's name, by the same rules. An image, a sound, a video or a PDF gets the extension of what it is |
| `Thumbhash` | an image's [ThumbHash](https://evanw.github.io/thumbhash/), to show while it loads. The server does not compute one |
| `Expires-In: <seconds>` | a shorter life. Up to 30 days when the server has no default |
| `Reads: <n>` | deletes the item after n reads, from 1 to 1,000,000. The item shows `readsLeft` |
| `Burn: 1` | the same as one read. The item shows `burn: true` |
| `No-Dedup: 1` | keeps a second copy of contents already in the queue |

`Burn` and `No-Dedup` also take `true` and `yes`. In a name, a `%` that encodes
nothing is itself.

Names come back as they were given. Only a download or a backup changes what some
system cannot save, such as `:` and `?`, to `-`.

Without `No-Dedup`, sending contents a plain namespace already has moves that
item to the top: `200`, with `"existing": true`. It counts as new: `createdAt`
changes and `updatedAt` goes, so an edit made on the older version gets `412`.

Only `/c` and `/d` count as reads. Items with limited reads have no preview,
thumbhash or ranges, and are left out of backups. A file keeps its `filename`; a
text has no `name`, and a `Text-Name` with `Reads` or `Burn` gets `400`.

### Edits

An edit, or a rename in an encrypted namespace, carries
`If-Match: "<updatedAt>"`, or `createdAt` for an item that never changed.
Without it, `400`. If the item changed in the meantime, `412`. A rename in a plain
namespace may carry one too, and goes over any other name without it.

A text can only be replaced by a text. Files and items with limited reads cannot
be edited.

### Live updates

`<ns>.live` sends JSON messages:

| Message | When |
| --- | --- |
| `{"type": "ready", "revision"}` | on connecting |
| `{"type": "change", "revision", "upserts", "removed", "order"}` | on each change |
| `{"type": "viewers", "count"}` | when someone connects or leaves |

1. Connect and keep the changes that arrive.
2. Fetch `<ns>.json?summary`, and apply the changes with a revision above its
   `Queue-Revision`.
3. If a revision is skipped, fetch again. If the connection drops, start over.

Send `live.ping` as text every `pingSeconds`; the server answers `live.pong`.
After two intervals of silence, reconnect.

### Views

A view shows a namespace's items without its name. Each new send joins the
active view. Making another view freezes the list of the previous one; its items
still change, expire and disappear. A namespace keeps up to 100 views.

`GET <ns>.views` gives the `items` and the `views`, newest first, each with its
`url`, `viewId`, `createdAt`, whether it is `active` and how many `items` it
still shows.

`POST <ns>.views` makes one:

```
{"viewId": "…", "previousToken": "…", "entries": [{"id": "…"}]}
```

`viewId` is 16 random bytes and `previousToken` the active view's token, or
`null`. The entries must be the queue as it is now, or the answer is `409`. An
empty namespace has nothing to share: `404`. In an
encrypted namespace each entry also has an `envelope`: see
[Encrypted links](#encrypted-links).

## Backups

An archive has `manifest.json` first, then each item's contents at its `path`:

```
{"kurobako": "backup", "version": 1, "exportedAt": "2026-10-11T18:03:51.578Z",
 "namespaces": [{"space": "plain", "name": "ns", "items": [
   {"id": "erqgrq", "kind": "text", "createdAt": "…", "expiresAt": "…",
    "size": 4, "path": "plain/ns/notes.md", "name": "notes.md"},
   {"id": "bslclk", "kind": "image", "createdAt": "…", "expiresAt": "…",
    "size": 28, "path": "plain/ns/photo.png", "filename": "photo.png", "mime": "image/png"}]}]}
```

An encrypted namespace has `"space": "sealed"` and its ID as `name`. Its items
have their sealed `metadata`, and their contents at
`sealed/<ID>/<id>.sealed`. A partial backup has `"next"`.

An import keeps IDs and dates, updates texts and names that are newer in the
backup, and deletes nothing. An encrypted namespace only takes items of its own.

## Encryption

The client does all of it. The server stores sealed items and checks the write
key.

This server's [`k.mjs`](/k.mjs) implements everything below, in one file without
dependencies. It is a [command line](/.clients#k-mjs) and a module to import.

The secret name gives the namespace ID, the write key and the namespace key. Each
item has a random key that seals its metadata and contents, and is wrapped with
the namespace key. The ciphers are AES-128-GCM, and AES-KW for wrapping. Keys
have 16 bytes, except K, which has 32.

| Result | Made from | Label (salt, HKDF info or AES-GCM data) |
| --- | --- | --- |
| K | the name, PBKDF2 | `kurobako/v4` |
| write key | K, HKDF | `kurobako/v4/write` |
| namespace key | K, HKDF | `kurobako/v4/namespace` |
| sealed metadata | item key, AES-GCM | `kurobako/v4/metadata` |
| body key | item key, HKDF | `kurobako/v4/body/0`, or `kurobako/v4/body/<rev>/<bodyId>` after an edit |
| view key | K, HKDF | `kurobako/v6/view/<viewId>` |
| view entry | view key, AES-GCM, over an item key | `kurobako/v6/view-entry/<viewId>` |

The version in a label is the one that introduced it. It stays the same in later
versions, or existing items could not be opened.

### Keys

1. Normalize the name to Unicode NFC, then trim what JavaScript's
   `String.prototype.trim()` does: U+0009–U+000D, U+0020, U+00A0, U+1680,
   U+2000–U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 and U+FEFF. Other
   languages also trim U+0085: keep it.
2. Refuse a name with `/` or `.`, which end it in a link, or longer than `sealed.maxNameLength` UTF-16 code
   units. An emoji outside the BMP counts as two.
3. K = PBKDF2-SHA-256(name in UTF-8, salt `kurobako/v4`, 600,000 iterations).
4. Derive the write key and the namespace key from K with HKDF-SHA-256 and an
   empty salt. Send the write key as `Write-Key: base64url(write key)`. Use the
   namespace key to wrap item keys
   ([RFC 3394](https://www.rfc-editor.org/rfc/rfc3394)).
5. The namespace ID is the first 16 bytes of SHA-256(base64url(write key)), in
   base64url. The server checks a `Write-Key` by computing the ID from it.

Whoever has the server's data can guess names offline, at about 15,000 a second
per GPU. Offer random names of at least 75 bits.

A wrong name opens another namespace, most likely an empty one. An item that
does not open is damaged or was sealed with another key; AES-GCM does not say
which.

### Sealing

*Seal(key, label, data)* is a random 12-byte IV, the AES-GCM ciphertext and its
16-byte tag. The label, in UTF-8, is the additional data.

Contents are sealed in segments, so that any part opens alone:

- Cut the contents into pieces of 65,536 bytes. The last one may be shorter, but
  never empty.
- Seal piece *i* with the body key and no additional data. Its nonce is *i* in 11
  big-endian bytes, then `1` for the last piece or `0` for any other.
- Join the segments. Segment *i* starts at *i* × 65,552, and *n* bytes of
  contents make *n* + 16⌈*n* / 65,536⌉.

### Encrypted items

Metadata is JSON, sealed with the item key under `kurobako/v4/metadata`:

| Item | Metadata |
| --- | --- |
| a text | `{"title": "…"}`, or `{}` with limited reads |
| a file | `{"filename": "…", "mime": "…"}`. The type follows the same rules as in a plain namespace; leave out `application/octet-stream` |
| an image | the same, and may have `"thumbhash"` unless its reads are limited |
| after an edit | also `"rev"`, one more than before, and `"bodyId"`, 16 new random bytes for each attempt. A `rev` above 0 without a valid `bodyId` is invalid |

A send is the sealed body, with the `Write-Key` and:

```
Sealed-Metadata: base64url(AES-KW(namespace key, item key)) "." base64url(Seal(item key, metadata))
```

It is listed with `kind: "sealed"` and that `metadata`. Edits and renames send a
new `Sealed-Metadata` with the same wrapped key. The server cannot read names,
so `<item>` is a position or an ID.

### Encrypted links

| Link | Key after the `#` |
| --- | --- |
| `/.i/<token>#<key>` | the item key |
| `/.v/<token>#<key>` | the view key: HKDF-SHA-256(K, empty salt, info `kurobako/v6/view/<viewId>`) |

Each item in `/.v/<token>.json` has the `viewId` and an `envelope`: its item key,
sealed with the view key under `kurobako/v6/view-entry/<viewId>`.

While a namespace has an active view, a send to it needs `View-Token` and
`View-Envelope`. Without them, or with another view's, it gets `409`.

### Test vectors

Values are hex unless they say base64url. The IV is fixed here; use a random one.

The name, as a JavaScript string:

```
"\u3000\uFEFF Koma never leaves くろは\u3099こ 🐈\u200D⬛📦 ﾑｹﾞﾝ♾\uFE0F\u0085 \t"
```

It has whitespace to trim (U+3000, U+FEFF) and to keep (U+0085), a decomposed ば
to compose, half-width kana that NFKC would change, and emoji outside the BMP.
Normalized, it has 37 UTF-16 code units.

| Vector | Value | Notes |
| --- | --- | --- |
| Name | `4b6f6d61206e65766572206c656176657320e3818fe3828de381b0e3819320f09f9088e2808de2ac9bf09f93a620efbe91efbdb9efbe9eefbe9de299beefb88fc285` | normalized, in UTF-8 |
| K | `76c6180cb6affa091c516d141d27109a8fc2e8e7b2f1a0051aee960c5107a15d` | |
| Namespace ID | `PSQbmOAAKv22JHSTgC4bTQ` | base64url |
| Namespace key | `4709c7de00a34cd9bb823a9a5711b544` | |
| Write key | `dt58FtvGKfYf65PBO3ZGow` | base64url |
| Item key | `101112131415161718191a1b1c1d1e1f` | |
| Item key in a link | `EBESExQVFhcYGRobHB0eHw` | base64url |
| Metadata | `{"title":"hello"}` | JSON |
| Wrapped item key | `okrvYnnD364imYZusqEExjLqv9kZzRR6` | base64url; RFC 3394's default IV |
| Sealed metadata | `ICEiIyQlJicoKSor7_bxzuVEJyjMI_CIzoXb4Mzm9sMFHqYm95kentXjPtDX` | base64url; IV `202122232425262728292a2b` |
| Body key | `1853be3e7804f09e0c3959d5cefed0ae` | `rev` 0 |
| Body | `danN8DU-C7Azi4CdPMpfr4kySstY` | base64url; `hello`, one segment, nonce `000000000000000000000001` |
| Replacement body ID | `AQEBAQEBAQEBAQEBAQEBAQ` | base64url; 16 bytes of `01` |
| Replacement metadata | `{"title":"edited","rev":1,"bodyId":"AQEBAQEBAQEBAQEBAQEBAQ"}` | JSON |
| Sealed replacement metadata | `ICEiIyQlJicoKSor7_bxzuVEJyjMI_2Jy53RppMgQylYW6c2WgB-8yC7EL98hvCyccIMazVTjTcescnztHMmLhiCcfTX_yliE-_HqTphneocoAyD_PtP1Q` | base64url; same key and IV |
| Replacement body key | `c3cb2f91635ae5ba9bafa23fdf730b89` | `rev` 1 |
| Replacement body | `1I8cJBZPMUG9Zsxo3Zmlfzk0TVlpBA` | base64url; `edited` |
| Long body's SHA-256 | `405af809035dc36104802ade74975138139cae7b41aaebc43d06d6fb0ab9f292` | 70,000 bytes, byte *i* being *i* mod 251, with the body key: 70,032 bytes in two segments |
