# Documentation

To use Kurobako, or to write a client, see the pages every instance serves:
[Clients](https://k.mugens.org/.clients) and
[Protocol](https://k.mugens.org/.protocol). These files are for running an
instance and changing the code.

## Running an instance

| File | What it has |
| --- | --- |
| [self-hosting.md](self-hosting.md) | containers, HTTPS, storage, a private instance, notifications |
| [nix.md](nix.md) | `nix run` and the NixOS module |
| [cloudflare.md](cloudflare.md) | Cloudflare Workers |
| [settings.md](settings.md) | every setting |
| [backups.md](backups.md) | saving and restoring an instance |
| [cluster.md](cluster.md) | replicated storage and several servers |

## Changing the code

| File | What it has |
| --- | --- |
| [development.md](development.md) | setup, commands, what goes with each change |
| [architecture.md](architecture.md) | the server: layers, addresses, what it guarantees |
| [frontend.md](frontend.md) | the pages and the app that draws a box |
| [design.md](design.md) | how it looks and behaves |
| [testing.md](testing.md) | the test suites |
| [ideas.md](ideas.md) | planned, not started |
