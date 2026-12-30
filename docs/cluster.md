# More than one machine

Two separate things: Garage on several machines, so that files survive losing
one, and several servers, to share the load.

## Replicated storage

With `garage.mode = "cluster"` in the [NixOS module](nix.md#nixos), Garage keeps
3 copies of each file, and reads and writes with one node down.

- Each machine with the server also runs a Garage node: one that stores files, or
  a gateway, which stores nothing. The server only talks to its own.
- A storage node can run Garage without the server.
- `garage.replicationFactor` changes the number of copies. Choose it before the
  first start: Garage cannot change it later.

On every node:

```nix
services.kurobako.garage = {
  enable = true;
  mode = "cluster";
  rpcPublicAddr = "10.0.0.1:3901";             # this node, as the others reach it
  environmentFile = "/run/secrets/garage.env"; # GARAGE_RPC_SECRET, the same on all
  openFirewall = true;                         # the RPC port. Better on a private network
};
# where the server runs, its S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY:
services.kurobako.environmentFile = "/run/secrets/kurobako.env";
```

Then once, as root on any node. `garage node id` prints a node's ID:

```sh
garage node connect <id>@10.0.0.2:3901        # each other node
garage layout assign -z dc1 -c 500G <id>      # each storage node, its zone and size
garage layout assign -z dc1 -g <id>           # each gateway
garage layout apply --version 1
garage bucket create kurobako
garage key import -n kurobako <key id> <secret key>
garage bucket allow --read --write kurobako --key <key id>
```

## Several servers

Each server has its own `DATA_DIR`, and all share one S3 store. A router in front
sends each namespace, with its share links and live connections, to the server
that owns it:

```sh
SERVERS=http://10.0.0.1:3000,http://10.0.0.2:3000 bun src/infrastructure/bun/router.ts
```

| Where | Setting |
| --- | --- |
| router | `SERVERS`: the same list, in the same order, on every router |
| router | `HOST`, `PORT`, and `CLIENT_IP_HEADER` if it is behind a proxy |
| servers | `CLIENT_IP_HEADER=x-forwarded-for`. Only the router may reach them |
| both | the same `BASE_PATH`, if there is one |
| both | the same `INTERNAL_STATS_KEY`, in a private instance. It only opens `/.stats.json` |

What changes with a router:

- `/.mcp` does not work: it answers `501`.
- `MAX_STORAGE_BYTES` and `SENDS_PER_MINUTE` count on each server alone.
- `/.admin`, with its backups, is of one server: the first, or `?server=2`. One
  login works for all that have the same `ADMIN_KEY`.
- A new server takes about 1/n of the namespaces. Move their files, in
  `DATA_DIR/namespaces/`, to it. Their share links stop working, as they are in
  the old server's `hub.sqlite`.
