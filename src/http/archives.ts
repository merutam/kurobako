// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Backups (the work is in application/backups.ts):
//
//   GET  <ns>.zip, <ns>.tar   ?since=<date>, ?max=<bytes>&after=<cursor> for parts
//   POST <ns>.import          one namespace's backup into this one (PUT too)
//   GET  /.admin/zip, /.admin/tar       every namespace (admin)
//   POST /.admin/import       (admin)
import { Hono } from "hono";
import {
  BACKUP_FORMATS,
  type BackupPart,
  createBackups,
  decodeCursor,
} from "../application/backups";
import type { ArchiveFormat } from "../domain/archive";
import type { NamespaceRef } from "../domain/model";
import { ADMIN_PATH } from "../domain/routing";
import type { AccessEvent } from "../domain/visits";
import { type Api, type AppContext, type AppEnv, jsonError, writeVerifier } from "./context";
import { namespaceOf, SPACES } from "./namespaces";

const CONTENT_TYPES: Record<ArchiveFormat, string> = {
  zip: "application/zip",
  tar: "application/x-tar",
};
const day = (date: Date) => date.toISOString().slice(0, 10);

export const archiveRoutes = (api: Api) => {
  const app = new Hono<AppEnv>();
  const { config, hub, refuseSend, refuseWrite, visit } = api;
  const backups = createBackups(api);

  const backupResponse = async (
    c: AppContext,
    refs: NamespaceRef[],
    format: ArchiveFormat,
    part: BackupPart,
    filename: string,
    visitor?: AccessEvent,
  ) => {
    const made = await backups.backup(refs, format, part, visitor);
    if (made.empty) c.set("miss", true);
    // Numbered, so `curl -OJ` never writes one part over another.
    const name = part.max !== null ? `${filename}-part${made.part}` : filename;
    const looks = c.req.method === "HEAD";
    return new Response(looks ? null : made.archive, {
      headers: {
        ...(looks ? { "Content-Length": String(made.size) } : {}),
        "Content-Type": CONTENT_TYPES[format],
        "Content-Disposition": `attachment; filename="${name}.${format}"`,
        "Cache-Control": "no-store",
        ...(made.next ? { "Kurobako-Next": made.next } : {}),
      },
    });
  };

  const partOf = (c: AppContext) => {
    const rawMax = c.req.query("max");
    const max = rawMax === undefined ? null : Number(rawMax);
    if (max !== null && (!Number.isSafeInteger(max) || max < 1)) {
      return jsonError(c, 400, "max must be a number of bytes, such as 90000000.");
    }
    const rawAfter = c.req.query("after");
    const after = rawAfter ? decodeCursor(rawAfter) : null;
    if (rawAfter && !after) return jsonError(c, 400, "after must be the Kurobako-Next of a part.");
    return { max, after };
  };

  const sinceOf = (c: AppContext): number | null | Response => {
    const raw = c.req.query("since");
    if (!raw) return null;
    const time = Date.parse(raw);
    return Number.isNaN(time)
      ? jsonError(c, 400, "since must be a date, such as 2026-10-01 or 2026-10-01T12:00:00Z.")
      : time;
  };

  const importArchive = async (
    c: AppContext,
    into: NamespaceRef | null,
    maxItems: number | null,
  ) => {
    const body = c.req.raw.body;
    if (!body) return jsonError(c, 400, "Send a zip or tar made by a Kurobako backup.");
    const result = await backups.restore(body, into, {
      maxItems,
      verifier: await writeVerifier(c),
      visit: into ? visit(c) : undefined,
    });
    return "error" in result ? jsonError(c, result.status, result.error) : c.json(result);
  };

  if (config.adminKey) {
    for (const format of BACKUP_FORMATS) {
      app.get(`${ADMIN_PATH}/${format}`, async (c) => {
        const since = sinceOf(c);
        if (since instanceof Response) return since;
        const part = partOf(c);
        if (part instanceof Response) return part;
        const refs = await hub().allNamespaces();
        return backupResponse(c, refs, format, { since, ...part }, `kurobako-${day(new Date())}`);
      });
    }
    app.on(["POST", "PUT"], `${ADMIN_PATH}/import`, (c) => importArchive(c, null, null));
  }

  for (const space of SPACES) {
    const { inNamespace } = namespaceOf(space);
    for (const format of BACKUP_FORMATS) {
      app.get(
        space.at(format),
        inNamespace(async (c, ref) => {
          const since = sinceOf(c);
          if (since instanceof Response) return since;
          const part = partOf(c);
          if (part instanceof Response) return part;
          const name = `${ref.name}-${day(new Date())}`;
          return backupResponse(c, [ref], format, { since, ...part }, name, visit(c));
        }),
      );
    }
    // PUT, so `curl -T backup.zip <ns>.import` restores.
    app.on(
      ["POST", "PUT"],
      space.at("import"),
      inNamespace(async (c, ref) => {
        const refused = (await refuseSend(c)) ?? (await refuseWrite(c, ref));
        if (refused) return refused;
        return importArchive(c, ref, config.maxItems);
      }),
    );
  }
  return app;
};
