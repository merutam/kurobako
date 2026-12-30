# Testing

```sh
bun run check            # everything
bun run check --quick    # without the browsers
```

| Command | Checks |
| --- | --- |
| `bun run test` | the Worker and the Bun server |
| `bun run typecheck` | types |
| `bun run lint` | style and common mistakes |
| `bun run test:browser` | what the pages do, in Chrome, Firefox and WebKit |
| `bun run test:screens` | how they look, against pictures kept on this machine |
| `bun run test:speed` | how fast they answer, against times kept on this machine |
| `nix flake check` | the NixOS module, in virtual machines, with a storage node lost |

## Where a test goes

| Place | For |
| --- | --- |
| `test/shared/` | what both servers do. Runs on each |
| `test/worker.test.ts` | only the Worker |
| `test/bun/` | only the Bun server, several servers, `k.mjs` |
| `test/bun/parity.test.ts` | `k.mjs` does the same as `curl` |
| `test/bun/rules.test.ts` | rules that the server and the clients both have |
| `test/bun/packaged.test.ts` | the server starts with nothing installed but Hono |
| `test/regressions.test.ts` | a bug that was fixed |
| `test/browser/` | the pages |

## Browsers

| | Chrome and WebKit | Firefox |
| --- | --- | --- |
| most systems | `bunx playwright install chromium webkit` | the installed one |
| NixOS | the installed Chrome or Chromium. `ops/webkit.sh` brings WebKit | the installed one |

`bun run check` runs `ops/webkit.sh` the first time. To use another browser, set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE`, `PLAYWRIGHT_FIREFOX_EXECUTABLE` or
`PLAYWRIGHT_WEBKIT_EXECUTABLE`. An installed Epiphany does not work: Playwright
needs its own WebKit.

WebKit stands for Safari, but does not have an iPhone's keyboard, bars and
gestures. Those are only seen on the phone.

## Pictures and times

They depend on the machine, so they stay in `.checks/`, out of git. Keep them from
code that works, before a change:

```sh
bun run test:screens --update-snapshots
bun run test:speed --update-snapshots
bun run test:screens -g "phone menu"      # only some
```

- `test-results/` has each picture that changed, the old one and the difference.
- A new picture fails once, as there is nothing to compare it with, and is kept.
- To take a picture of something new, add a line to `SCREENS` in
  `test/browser/screens.spec.ts`. The boxes come from
  `test/browser/still-server.ts`, where the clock stands still and IDs do not
  change.
