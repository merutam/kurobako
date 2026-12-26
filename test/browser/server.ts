import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../../src/config";
import type { BlobStore } from "../../src/domain/host";
import { startServer } from "../../src/infrastructure/bun/server";
import { ACCESS_KEY, ADMIN_KEY } from "./shared";

const dataDir = mkdtempSync(join(tmpdir(), "kurobako-browser-"));
const objects = new Map<string, Uint8Array>();
const blobs: BlobStore = {
  async put(key, body) {
    objects.set(key, new Uint8Array(await new Response(body).arrayBuffer()));
  },
  async get(key) {
    const bytes = objects.get(key);
    return bytes ? { body: new Blob([bytes]).stream(), size: bytes.length } : null;
  },
  async delete(keys) {
    for (const key of keys) objects.delete(key);
  },
};
const start = (port: number, keys: Record<string, string>) =>
  startServer({
    // Every test sends from one address.
    config: loadConfig({ SENDS_PER_MINUTE: "3000", MISSES_PER_MINUTE: "3000", ...keys }),
    dataDir: join(dataDir, String(port)),
    blobs,
    port,
    hostname: "127.0.0.1",
    logRequests: false,
  });
const running = [
  // The private one first: the tests start once the other answers.
  await start(33111, { ACCESS_KEY }),
  await start(33110, { ADMIN_KEY }),
];
process.on("SIGTERM", async () => {
  await Promise.all(running.map((server) => server.stop()));
  rmSync(dataDir, { recursive: true, force: true });
  process.exit(0);
});
