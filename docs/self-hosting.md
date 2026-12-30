# Running an instance

| Way | Files are kept in | See |
| --- | --- | --- |
| Containers | Garage, or any S3-compatible store | this page |
| Nix or NixOS | the same | [nix.md](nix.md) |
| Cloudflare Workers | R2 | [cloudflare.md](cloudflare.md) |

The [settings](settings.md) are the same for all of them.

## Containers

`compose.yaml` runs the server with [Garage](https://garagehq.deuxfleurs.fr/)
for its files:

```sh
ops/init-env.sh                # writes .env with fresh secrets
podman compose up -d --build   # or docker compose
podman compose logs -f kurobako
```

It listens on `127.0.0.1:3000`. `PORT` in `.env` changes the port.

## HTTPS

Put a reverse proxy with HTTPS in front. Without it, encrypted boxes and logins
only work on `localhost`. Then set, in `.env`:

| Setting | Value | Why |
| --- | --- | --- |
| `CLIENT_IP_HEADER` | `x-forwarded-for` | limits count each client, not the proxy. Set it only behind a proxy: clients could fake it |
| `PUBLIC_URL` | `https://box.example` | share links and search engines use this address |

Behind Cloudflare, `CLIENT_IP_HEADER` is `cf-connecting-ip`. For
`AUTOMATED_NETWORKS` to work there, add a Transform Rule that sets the request
header `cf-asn` to `ip.src.asnum`.

## Storage

| What | Where |
| --- | --- |
| lists of items, short texts, logs | one SQLite file per namespace, in `DATA_DIR/namespaces/` |
| share links, totals, failed logins | `DATA_DIR/hub.sqlite` |
| files, and texts over `INLINE_TEXT_BYTES` | the S3 store |

The SQLite files are on one machine only: see [Backups](backups.md).

To use another S3-compatible store, set `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`,
`S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` in `.env`, and start the server
without Garage:

```sh
podman compose up -d --build --no-deps kurobako
```

Give each instance its own bucket. Two instances that share one delete each
other's files.

## A private instance

Only who has the key gets in. To keep things for yourself, without expiry:

```sh
ACCESS_KEY=...                   # 16 characters or more
ITEM_TTL_SECONDS=0
MAX_STORAGE_BYTES=50000000000
```

- Browsers log in at `/.login`. Scripts send `Authorization: Bearer <key>`.
- Share links still open for anyone. `PUBLIC_SHARES=false` closes them.
- `/.protocol`, `/.clients` and `/.licenses` stay open.
- `ksync` does not work with a private instance.

## The admin page

`ADMIN_KEY`, of 32 characters or more, turns on `/.admin`: totals, the list of
plain namespaces and [backups](backups.md). `ops/init-env.sh` makes one. Five
wrong keys lock an address out for 15 minutes, here and at `/.login`.

## Notifications

```sh
bun ops/vapid.ts >> .env
```

Keep the pair: with a new one, every device has to turn notifications on again.
If a key is missing or wrong, the server logs it and starts without notifications.
