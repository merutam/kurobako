# Backups

## The whole instance

With `ADMIN_KEY` set, the admin page saves and restores everything. So does
`curl`:

```sh
AUTH="Authorization: Bearer $ADMIN_KEY"
curl -H "$AUTH" -OJ https://box.example/.admin/tar    # or /.admin/zip
curl -H "$AUTH" -T kurobako-2026-12-29.tar https://box.example/.admin/import
```

- Encrypted items stay encrypted.
- Restoring adds what is missing and updates what is newer in the backup.
- Items that have expired since the backup do not come back, and a namespace still
  keeps only its `MAX_ITEMS` newest.
- An encrypted namespace with an active view cannot be restored. It stops the
  restore with `409`, after the namespaces before it.

A backup does not have items with limited reads, share links, views, logs or
notification subscriptions. For those, copy the server's files.

## In parts

Cloudflare takes requests of up to 100 MB, so a larger backup has to be restored
in parts. Save it in parts:

```sh
curl -H "$AUTH" -D - -OJ "https://box.example/.admin/tar?max=90000000"
curl -H "$AUTH" -D - -OJ "https://box.example/.admin/tar?max=90000000&after=<Kurobako-Next>"
```

Pass the `Kurobako-Next` of each answer as `after`, until one comes without it.
Restore the parts in any order.

`?since=2026-10-01` saves only what was sent or changed since a date.

## One namespace

`/<name>.zip` and `/<name>.import` need no admin key. See
[Clients](https://k.mugens.org/.clients#backups).

## The server's files

On the Bun server, copy both:

- the SQLite files in `DATA_DIR`, with `sqlite3 <file> .backup` or Litestream;
- the bucket.

Garage's copies in a [cluster](cluster.md) are not a backup: a deleted file is
deleted from every node.
