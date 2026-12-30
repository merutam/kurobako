# Cloudflare Workers

The Worker keeps each namespace in a Durable Object and files in R2.

## Deploy

1. Change `wrangler.jsonc`, which has the values of `k.mugens.org`:

   | Field | Value |
   | --- | --- |
   | `account_id` | your account |
   | `routes` | your domain |
   | `bucket_name` | your R2 bucket. Never make it public |
   | `vars.PUBLIC_URL` | your address, for search engines |
   | `vars.VAPID_PUBLIC_KEY` | your own key, or remove it |

2. Create the bucket and deploy:

   ```sh
   bunx wrangler r2 bucket create <bucket_name>
   bun run deploy
   ```

## Settings

[Settings](settings.md) go in `vars`, and secrets in `wrangler secret`:

```sh
bunx wrangler secret put ADMIN_KEY
bunx wrangler secret put ACCESS_KEY
bunx wrangler secret put VAPID_PRIVATE_KEY    # bun ops/vapid.ts makes the pair
```

`SENDS_PER_MINUTE` and `MISSES_PER_MINUTE` only tell clients the limits. The
limits themselves are `UPLOAD_LIMITER` and `MISS_LIMITER`, under `ratelimits`:
change both together.

## Limits

| What | At most |
| --- | --- |
| a file, a text or a restored backup | 100 MB. See [Backups](backups.md#in-parts) |
| `INLINE_TEXT_BYTES` | 300 kB |

## Local development

`bun run dev` opens the Worker at `http://localhost:8787`. It ignores `.env`:
local settings and secrets go in `.dev.vars`.
