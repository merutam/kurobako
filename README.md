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
- **More than a browser.** It works with `curl`, a command line for encrypted
  boxes, desktop clipboard sync and AI assistants, over MCP.
- **Yours to run.** On your own machine or on Cloudflare Workers.

## From the terminal

```sh
curl -d 'hello' https://k.mugens.org/myns       # send a text
curl -T photo.jpg https://k.mugens.org/myns/    # send a file
curl https://k.mugens.org/myns/1                # read the newest item
curl https://k.mugens.org/myns.md               # read the whole box, as Markdown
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

[docs/self-hosting.md](docs/self-hosting.md) has the rest: NixOS, Cloudflare
Workers, every setting, private instances, backups and several servers.

## Development

`nix develop` gives a shell with Bun, Node.js and Garage.

```sh
bun install
bun run dev          # wrangler dev; Worker settings from wrangler.jsonc/.dev.vars
bun run start        # the Bun server
bun run test
bun run typecheck    # generates src/worker-configuration.d.ts first (bun run types)
bun run lint
```

How the code is laid out, what it guarantees, the design rules and the test
suites are in [docs/development.md](docs/development.md). Ideas for later are
in [docs/ideas.md](docs/ideas.md).

The Worker dev command ignores the self-hosted `.env`; put local Worker
secrets and overrides in `.dev.vars`. With the default Worker configuration,
the frontend opens at `http://localhost:8787/`, encrypted namespaces at `/.e`,
and the admin page at `/.admin` when `ADMIN_KEY` is set in `.dev.vars`.
`BASE_PATH` in `.dev.vars` intentionally moves these pages under that prefix; a
deployment takes it from `vars` in `wrangler.jsonc`.

## License

[AGPL-3.0-or-later](LICENSE). Third-party notices are in [`LICENSES/`](LICENSES)
and at `/.licenses` on every instance.
