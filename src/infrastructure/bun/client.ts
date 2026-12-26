// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The browser's code, made ahead of time: the container and the Nix package write it as they are
// built (ops/build-server.ts), and the server reads it as it starts (CLIENT_DIR). So what makes it
// stays out of production.
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Bundle } from "../../web/client/build";

const INDEX_FILE = "index.json";
type Index = Pick<Bundle, "manifest"> & {
  /** Each file's content type. */
  types: Record<string, string>;
};

/** Takes the place of what was in the folder. */
export const writeClient = async (folder: string, { manifest, files }: Bundle) => {
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  const types: Index["types"] = {};
  for (const [name, { body, type }] of files) {
    await Bun.write(join(folder, name), body);
    types[name] = type;
  }
  await Bun.write(join(folder, INDEX_FILE), JSON.stringify({ manifest, types } satisfies Index));
};

export const readClient = async (folder: string): Promise<Bundle> => {
  const index = Bun.file(join(folder, INDEX_FILE));
  if (!(await index.exists())) {
    throw new Error(`CLIENT_DIR (${folder}) has no ${INDEX_FILE}: ops/build-server.ts writes it.`);
  }
  const { manifest, types } = (await index.json()) as Index;
  const files = await Promise.all(
    Object.entries(types).map(
      async ([name, type]) =>
        [name, { body: await Bun.file(join(folder, name)).bytes(), type }] as const,
    ),
  );
  return { manifest, files: new Map(files) };
};
