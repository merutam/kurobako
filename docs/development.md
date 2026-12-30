# Development

```sh
nix develop          # a shell with Bun, Node.js, Garage and Cargo. Or install Bun and Node.js
bun install
bun run dev          # the Worker, at http://localhost:8787
```

`bun run dev` needs nothing else: files stay in a local R2. Its settings are in
`wrangler.jsonc`, and yours go in `.dev.vars`.

The Bun server, `bun run start`, reads `.env` and needs an S3 store. The easiest
is `nix run .#with-garage`, which brings one.

## Commands

| Command | Does |
| --- | --- |
| `bun run dev` | runs the Worker |
| `bun run start` | runs the Bun server |
| `bun run check` | runs every check. `--quick` leaves the browsers out. See [Testing](testing.md) |
| `bun run format` | formats the code and fixes what the linter can |
| `bun run typecheck` | checks types. Writes `src/worker-configuration.d.ts` first |
| `bun run build` | writes `dist/`, which Cloudflare serves. `dev` and `deploy` run it |
| `bun run sizes` | shows what each page downloads on a first visit |
| `bun run deploy` | deploys to [Cloudflare](cloudflare.md) |
| `bun pm version <version>` | changes the version, in `k.mjs` too |

## What goes with a change

| Change | Also change |
| --- | --- |
| something in the API | `src/web/server/documents/protocol.md` and `clients.md`, which are `/.protocol` and `/.clients` |
| something an older client would get wrong | `PROTOCOL_VERSION` in `src/domain/routing.ts`, `PROTOCOL` in `src/sdk/k.mjs` and `SUPPORTED_PROTOCOL` in `clients/ksync/src/kurobako/client.rs` |
| `src/sdk/k.mjs` | nothing: the build copies it to `public/k.mjs`. Commit both |
| a setting | `src/config.ts`, `compose.yaml` and [settings.md](settings.md) |
| a route about a namespace | `SUFFIX` in `src/domain/routing.ts`. See [Addresses](architecture.md#addresses) |
| a method the server calls on a namespace or the hub | `NAMESPACE_METHODS` or `HUB_METHODS`, or Cloudflare does not expose it |
| `bun.lock` | `outputHash` in `nix/packages/node-modules.nix` |
| an import in the server | only Hono is installed in the container and the Nix package |
| `@playwright/test` | the nixpkgs revision in `ops/webkit.sh` |

## Where to read next

- [Architecture](architecture.md): the server.
- [Frontend](frontend.md): the pages.
- [Design](design.md): how they look and behave.
