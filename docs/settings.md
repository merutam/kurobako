# Settings

Environment variables: in `.env` with containers, in `settings` on NixOS, in
`vars` of `wrangler.jsonc` on Cloudflare. The server does not start with a value
out of range.

## Items

| Variable | Default | Notes |
| --- | ---: | --- |
| `ITEM_TTL_SECONDS` | `86400` | how long an item lasts, up to 30 days. `0` for no expiry |
| `MAX_ITEMS` | `20` | per namespace, up to 1,000 |
| `MAX_FILE_BYTES` | `100000000` | up to 100 MB on Cloudflare |
| `MAX_TEXT_BYTES` | `1000000` | up to 100 MB on Cloudflare |
| `INLINE_TEXT_BYTES` | `64000` | longer texts go to R2 or S3, and are listed with a preview. Up to 300 kB on Cloudflare |
| `MAX_STORAGE_BYTES` | unset | room for all items together. A send that does not fit gets `507` |
| `EMPTY_NAMESPACE_TTL_SECONDS` | `3600` | when an empty namespace is deleted |

## Access

| Variable | Default | Notes |
| --- | ---: | --- |
| `ACCESS_KEY` | unset | makes the instance [private](self-hosting.md#a-private-instance). 16 characters or more |
| `PUBLIC_SHARES` | `true` | in a private instance, whether share links open for anyone |
| `ACCESS_SESSION_DAYS` | `30` | how long a login lasts |
| `ADMIN_KEY` | unset | turns on `/.admin`. 32 characters or more |
| `ADMIN_SESSION_HOURS` | `12` | how long an admin login lasts |

## Limits per client

A client is an IPv4 address or an IPv6 /64.

| Variable | Default | Notes |
| --- | ---: | --- |
| `SENDS_PER_MINUTE` | `300` | on Cloudflare, also change [`UPLOAD_LIMITER`](cloudflare.md#settings) |
| `MISSES_PER_MINUTE` | `300` | requests for things that do not exist. On Cloudflare, also change `MISS_LIMITER` |
| `AUTOMATED_NETWORKS` | `limit` | sends from hosting networks, VPNs and Tor: `allow`, `limit` (a whole network block counts as one client) or `block`. Self-hosted, it needs [Cloudflare in front](self-hosting.md#https) |
| `MAX_LIVE_CONNECTIONS` | `100` | WebSockets per namespace |

## Address

| Variable | Default | Notes |
| --- | ---: | --- |
| `PUBLIC_URL` | unset | the site's address, such as `https://box.example`: the one search engines show and, self-hosted, the one in share links |
| `BASE_PATH` | unset | a path such as `/k`, to share a domain with another site |

## Notifications

| Variable | Default | Notes |
| --- | ---: | --- |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | unset | [turn on notifications](self-hosting.md#notifications) |
| `VAPID_SUBJECT` | this repository | a `mailto:` or `https:` contact for push services |
| `MAX_PUSH_SUBSCRIPTIONS` | `20` | devices per namespace |

## The Bun server only

| Variable | Default | Notes |
| --- | ---: | --- |
| `S3_ENDPOINT`, `S3_BUCKET` | required | the file store. `compose.yaml` sets them to its Garage |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | required | its keys |
| `S3_REGION` | `us-east-1` | `garage` in `compose.yaml` |
| `CLIENT_IP_HEADER` | unset | the header with the client's address. [Only behind a proxy](self-hosting.md#https) |
| `HOST`, `PORT` | `0.0.0.0`, `3000` | where it listens. With Nix, `HOST` is `127.0.0.1` |
| `DATA_DIR` | `data` | the SQLite files |
| `SQLITE_MAX_OPEN` | `1000` | open databases. Past it, the least recently used one closes |
| `SQLITE_IDLE_SECONDS` | `60` | when an idle database closes |
| `INTERNAL_STATS_KEY` | unset | with [several servers](cluster.md#several-servers) |
| `CLIENT_DIR` | unset | the browser's code, built ahead. The container and the Nix package set it |
