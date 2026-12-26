// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The server as the container and the Nix package have it: the browser's code made ahead of time,
// and nothing installed but Hono.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeClient } from "../../src/infrastructure/bun/client";
import { bundle } from "../../src/web/client/build";

const root = join(import.meta.dir, "..", "..");
const folder = mkdtempSync(join(tmpdir(), "kurobako-packaged-"));
const start = (client: string) =>
  Bun.spawn(["bun", "--no-env-file", "src/infrastructure/bun/server.ts"], {
    cwd: folder,
    env: {
      PATH: process.env.PATH,
      CLIENT_DIR: client,
      DATA_DIR: join(folder, "data"),
      HOST: "127.0.0.1",
      PORT: "33180",
      S3_ENDPOINT: "http://127.0.0.1:1",
      S3_BUCKET: "none",
      S3_ACCESS_KEY_ID: "none",
      S3_SECRET_ACCESS_KEY: "none",
    },
    stdout: "ignore",
    stderr: "pipe",
  });
const SITE = "http://127.0.0.1:33180";

beforeAll(async () => {
  for (const name of ["package.json", "tsconfig.json", "src", "public"]) {
    cpSync(join(root, name), join(folder, name), { recursive: true });
  }
  mkdirSync(join(folder, "node_modules"));
  symlinkSync(join(root, "node_modules/hono"), join(folder, "node_modules/hono"));
  await writeClient(join(folder, "client"), await bundle());
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("the packaged server", () => {
  test("serves the same pages and files as one that makes them as it starts", async () => {
    const server = start(join(folder, "client"));
    try {
      let home: Response | null = null;
      for (let tries = 0; !home && tries < 200; tries += 1) {
        if (server.exitCode !== null) throw new Error(await new Response(server.stderr).text());
        home = await fetch(`${SITE}/`).catch(() => null);
        if (!home) await Bun.sleep(25);
      }
      const { manifest, files } = await bundle();
      expect(await home?.text()).toContain(`/k/assets/${manifest.files.home?.file}`);
      expect((await fetch(`${SITE}/a-box`)).status).toBe(200);
      for (const [name, { body, type }] of files) {
        const response = await fetch(`${SITE}/k/assets/${name}`);
        expect(response.headers.get("content-type"), name).toBe(type);
        expect(Buffer.from(await response.arrayBuffer()).equals(Buffer.from(body)), name).toBe(
          true,
        );
      }
    } finally {
      server.kill();
      await server.exited;
    }
  });

  test("does not start without its files, and says why", async () => {
    const server = start(join(folder, "nowhere"));
    expect(await server.exited).not.toBe(0);
    expect(await new Response(server.stderr).text()).toContain("ops/build-server.ts");
  });
});
