<!--
  SPDX-License-Identifier: AGPL-3.0-or-later
  Copyright (C) 2026 Kurobako contributors
-->
# Clients

Kurobako works in the browser, with `curl`, with its command line
[`k.mjs`](#k-mjs), with `ksync` for the desktop clipboard, and with AI assistants
over MCP. To write a client, see [Protocol](/.protocol).

For encrypted namespaces in a terminal, get `k.mjs` from this server:

```
curl -O https://<site>/k.mjs
node k.mjs -d 'hello' "https://<site>/.e#<secret name>"
```

## Namespaces

A namespace, or box, is a queue of texts and files, newest first. It exists from
the first thing sent to it. There are no accounts.

| | Plain | Encrypted |
| --- | --- | --- |
| Address | `/<name>` | `/.e#<secret name>` |
| Who can open it | whoever knows the name | whoever knows the name |
| What the server sees | the items | sealed items and an ID, never the name |
| Opens in | everything on this page | the browser, `k.mjs`, `ksync` |

Use a long random name for an encrypted box. It takes any character but `/` and
`.`. Nobody can recover a lost one.

A private server asks for its key: log in on the browser, set `KUROBAKO_KEY` for
`k.mjs`, or send `Authorization: Bearer <key>` with `curl` and MCP.

## Browser

Open the same address on two devices. What one sends appears on the other.

- **Install it** with *Add to Home Screen* or *Install*, in the browser's menu.
- **Share to it** from other apps, once installed. What you share stays on the
  device until you pick a box.
- **Get notifications** of new items with *Notify this device*, in the box's
  menu. Each box and device has its own setting.
- **Share an item or a box** as a link that does not show the box's name.

The browser remembers the plain boxes you open, and the home page goes to the
last one. It stores the name of an encrypted box only if you turn on *Remember on
this device* in the box's menu, which is off at first. The name is the key: anyone
who uses that browser can then open the box.

## curl

`curl` works with plain namespaces. In these examples, `BOX=https://<site>` and
the namespace is `ns`. Answers and errors are JSON.

An item goes by its position (`1` is the newest, `0` the oldest), its six-letter
ID, or its name or the start of it: `$BOX/ns/report` finds `Report 2024.pdf`.

### Reading

| Command | Gives |
| --- | --- |
| `curl $BOX/ns.json` | the items, newest first |
| `curl "$BOX/ns.json?summary&limit=5"` | the 5 newest, long texts cut to a `preview` |
| `curl $BOX/ns.md` | the items as Markdown |
| `curl $BOX/ns/1` | an item's contents |
| `curl $BOX/ns/1/c` | the same, and the way to open an item with limited reads |
| `curl -OJ $BOX/ns/1/d` | a file with the item's name |
| `curl -r 0-1023 $BOX/ns/1` | part of an item |
| `curl $BOX/ns/1.json` | an item's details, position and share link |
| `curl $BOX/ns/1/s` | an item's share link |
| `curl $BOX/ns.log.json` | the addresses that opened the namespace |
| `websocat wss://<site>/ns.live` | a line of JSON for each change |

### Writing

| Command | Does |
| --- | --- |
| `curl -d 'hello' $BOX/ns` | sends a text |
| `curl --data-binary @notes.md $BOX/ns` | sends a text from a file. `-d @notes.md` would drop its line breaks |
| `curl -H 'Text-Name: notes.md' -d '# hi' $BOX/ns` | sends a text with a name, percent-encoded |
| `curl -T photo.jpg $BOX/ns/` | sends a file. The final `/` keeps its name |
| `curl -H 'Burn: 1' -d 'once' $BOX/ns` | sends a text that is deleted when read |
| `curl -H 'Reads: 3' -H 'Expires-In: 3600' -d 'hi' $BOX/ns` | sends a text for three reads, within an hour |
| `curl -H 'If-Match: "<updatedAt>"' -d 'changed' $BOX/ns/1/e` | replaces a text. Use `createdAt` if it never changed |
| `curl -d 'new name' $BOX/ns/1/n` | renames an item |
| `curl -X DELETE $BOX/ns/1` | deletes an item |

Sending something that is already there moves it to the top. Add
`-H 'No-Dedup: 1'` to keep both.

### Backups

| Command | Does |
| --- | --- |
| `curl -OJ $BOX/ns.zip` | saves the namespace. `ns.tar` gives a tar |
| `curl -OJ "$BOX/ns.zip?since=2026-10-01"` | saves what was sent or changed since a date |
| `curl -D - -OJ "$BOX/ns.zip?max=100000000"` | saves a part of up to 100 MB. If `Kurobako-Next` comes back, pass it as `?after=` for the next one |
| `curl -T ns-2026-10-06.zip $BOX/ns.import` | restores a backup, without duplicating or deleting items |

Items with limited reads are not in backups.

### Share links

| Command | Gives |
| --- | --- |
| `curl $BOX/.i/<token>/c` | a shared item's contents |
| `curl $BOX/.i/<token>.json` | its details |
| `curl $BOX/.v/<token>.json` | a shared view's items. `.md` gives Markdown |
| `curl $BOX/.v/<token>/2` | the second item of a view |

A shared view lists a box for reading, and shows what is sent later.

## k.mjs

[`k.mjs`](/k.mjs) is a command line that also opens encrypted namespaces. It is
one file without dependencies, and needs Node 20 or Bun. Every server has the
copy that matches its version, at `/k.mjs`.

```
curl -O $BOX/k.mjs
node k.mjs "$BOX/.e#<secret name>"
nix run github:merutam/kurobako#k -- "$BOX/.e#<secret name>"
```

Every `curl` command above works with `node k.mjs` in its place, on both kinds of
namespace. On an encrypted one, `.e#<secret name>` takes the place of the name:

```
node k.mjs "$BOX/.e#<secret name>.json"
node k.mjs -d 'hello' "$BOX/.e#<secret name>"
node k.mjs -T photo.jpg "$BOX/.e#<secret name>/"
node k.mjs "$BOX/.e#<secret name>/1"
node k.mjs "$BOX/.e#<secret name>/1/s"
```

There, `-D` only works with `.zip`, `.tar`, `.import`, `.log` and `.log.json`: the
rest is opened on your machine, and has no headers.

It also fills in the `If-Match` of an edit, exits with an error when a request
fails, and does what `curl` does not:

| Command | Does |
| --- | --- |
| `node k.mjs -O "$BOX/.e#<secret name>"` | saves every item to this folder |
| `node k.mjs "$BOX/.e#<secret name>.md"` | prints the items as Markdown, decrypted here and without the secret name |
| `node k.mjs -X POST "$BOX/ns.views"` | makes a shared view |
| `node k.mjs "$BOX/.e#<secret name>.live"` | prints a line for each change |
| `node k.mjs play "$BOX/.e#<secret name>/1"` | plays an item in mpv. `serve` gives an address for another player |
| `node k.mjs "$BOX/.v/<token>.json#<key>"` | opens an encrypted view |
| `node k.mjs './backup#<secret name>.json'` | reads an extracted backup, without a server |

`node k.mjs --help` lists everything.

## ksync

`ksync` syncs a Linux desktop's clipboard with a namespace: it sends the texts
and images you copy, and copies the newest one that arrives. It works on X11, on
Wayland compositors with a data-control protocol (Sway, Hyprland, KDE Plasma,
niri, COSMIC), and on GNOME through XWayland.

```
nix run github:merutam/kurobako#ksync
# or, with a Rust toolchain:
cargo build --release --manifest-path clients/ksync/Cargo.toml
```

The first run creates an encrypted namespace and writes its address to
`~/.config/ksync/config.toml`:

```
server = "https://<site>"
namespace = ".e#<secret name>"    # without .e#, a plain namespace

[clipboard]
selection = "clipboard"           # or "primary", the middle-click selection
```

It skips other files and items with limited reads, and does not work with private
servers. Its
[README](https://github.com/merutam/kurobako/tree/main/clients/ksync) shows how to
start it with your session.

## MCP

Every server is an [MCP](https://modelcontextprotocol.io) server, over Streamable
HTTP, without a login. Add this address to your assistant as a remote server or
custom connector:

```
https://<site>/.mcp
```

Then ask: “what is in my box casa?”, “send this list to casa”. The assistant must
be able to reach the site, and to send a header if the server is private.

| Tool | Does |
| --- | --- |
| `list_items` | lists a box |
| `read_item` | reads a text, or shows an image of up to 3 MB. For other files, gives the address |
| `send_text` | sends a text. Like `send_file`, it can expire or open a limited number of times |
| `send_file` | sends a file of up to 1 MB |
| `edit_item` | replaces a text or renames an item |
| `delete_item` | deletes an item |
| `share_item` | makes a link to an item |
| `share_box` | makes a view of a box |
| `list_views` | lists the views made of a box |
| `access_log` | lists who opened a box |

- The conversation includes the names of the boxes the assistant opens and what
  it reads.
- It cannot read encrypted boxes. Do not write a secret name in the conversation.
- It does not open items with limited reads.
- Anyone who knows a box's name may have written its items. Check what the
  assistant is about to do before you allow it.
