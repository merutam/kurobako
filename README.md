# Kurobako

An online clipboard to move text, photos and files between devices. Open the same
name on the phone and on the computer, and both see the same box.

![A box named koma, with notes, pictures, a link and files](docs/screenshot.webp)

**Try it at [k.mugens.org](https://k.mugens.org).**

- **No accounts.** `k.mugens.org/anything` is a box. Whoever knows the name can
  open it, so pick one that is hard to guess, or use an encrypted box.
- **Encrypted when you want.** In `/.e#name`, the name is the key: your browser
  encrypts everything, and the server never sees the name nor the contents.
- **It cleans itself up.** A box keeps its 20 newest items, each for a day.
- **More than a browser.** It works with `curl`, with a curl-like command line called `k.mjs` for encrypted
  boxes, also supports desktop clipboard sync via the `ksync` service, and, lastly, with AI assistants over MCP.
- **Yours to run.** On your own machine or on Cloudflare Workers.

## From the terminal

```sh
curl -d 'hello' https://k.mugens.org/myns       # send a text
curl -T photo.jpg https://k.mugens.org/myns/    # send a file
curl https://k.mugens.org/myns/1                # read the newest item
curl https://k.mugens.org/myns.md               # read the whole box, as Markdown
```

For encrypted boxes, get the client from the site itself (Node 20 or Bun):

```sh
curl -O https://k.mugens.org/k.mjs
node k.mjs -d 'hello' 'https://k.mugens.org/.e#my secret name'
node k.mjs 'https://k.mugens.org/.e#my secret name/1'
```

See [`/.clients`](https://k.mugens.org/.clients) for every client and
[`/.protocol`](https://k.mugens.org/.protocol) for the API. Add `.md` to either
address for its Markdown.

## Run your own

With [Nix](https://nixos.org/download/), and nothing else to set up:

```sh
nix run github:merutam/kurobako#with-garage
```

With containers:

```sh
git clone https://github.com/merutam/kurobako && cd kurobako
ops/init-env.sh                # writes .env with fresh secrets
podman compose up -d --build   # or docker compose
```

Either way it listens on `http://127.0.0.1:3000`. To open it to other devices,
put it behind HTTPS.

| To | See |
| --- | --- |
| set up HTTPS, another file store, a private instance or notifications | [docs/self-hosting.md](docs/self-hosting.md) |
| run it on NixOS | [docs/nix.md](docs/nix.md) |
| run it on Cloudflare Workers | [docs/cloudflare.md](docs/cloudflare.md) |
| change a setting | [docs/settings.md](docs/settings.md) |
| save and restore everything | [docs/backups.md](docs/backups.md) |
| use more than one machine | [docs/cluster.md](docs/cluster.md) |

## Development

```sh
nix develop          # a shell with Bun, Node.js and Garage
bun install
bun run dev          # the Worker, at http://localhost:8787
bun run check        # every check
```

Start with [docs/development.md](docs/development.md). [docs/](docs/README.md)
lists the rest.

## License

[AGPL-3.0-or-later](LICENSE). Third-party notices are in [`LICENSES/`](LICENSES)
and at `/.licenses` on every instance.
