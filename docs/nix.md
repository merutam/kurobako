# Nix

## nix run

```sh
nix run github:merutam/kurobako#with-garage   # the server and a local Garage
nix run github:merutam/kurobako               # the server alone, with S3_* set
```

Both read [settings](settings.md) from the environment, never from `.env`.

| Variable | Default |
| --- | --- |
| `HOST` | `127.0.0.1` |
| `PORT` | `3000` |
| `DATA_DIR` | `$XDG_DATA_HOME/kurobako`, or `~/.local/share/kurobako` |
| `GARAGE_S3_PORT`, `GARAGE_RPC_PORT` | `3900`, `3901`. Only with `#with-garage` |

`#with-garage` keeps Garage's files, keys and log in `DATA_DIR/garage/`.
`nix build` leaves the server in `./result/bin/kurobako`.

## NixOS

The module runs the server as a service, with Garage for files and Caddy for
HTTPS:

```nix
imports = [ kurobako.nixosModules.default ];
services.kurobako = {
  enable = true;
  domain = "box.example";
  garage.enable = true;
  environmentFile = "/run/secrets/kurobako.env"; # ADMIN_KEY, ACCESS_KEY
};
```

| Option | What it does |
| --- | --- |
| `domain` | serves the site there, through Caddy. Sets `PUBLIC_URL` and `CLIENT_IP_HEADER`. Without it, the server answers HTTP on `127.0.0.1:3000`, for your own proxy |
| `openFirewall` | with `domain`, opens ports 80 and 443. On by default |
| `host`, `port` | where the server listens |
| `settings` | any [setting](settings.md): `settings.MAX_ITEMS = 50;` |
| `environmentFile` | a file with the secrets, which `settings` would put in the Nix store |
| `garage.enable` | runs Garage on this machine, with keys made on the first boot |
| `garage.mode` | `"cluster"` for [replicated storage](cluster.md#replicated-storage) |
| `s3.endpoint`, `s3.region`, `s3.bucket` | another store, instead of Garage. Its keys go in `environmentFile` |

The SQLite files are in `/var/lib/kurobako`.
