// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Encrypted boxes for a page that reaches the site only through the connector. The page does the
// cryptography: what goes through here is what its own requests to /.e/<id> would carry, so neither
// the connector nor the server learns the secret name or the contents.
import { sealedName } from "../domain/model";
import { SEALED_PATH } from "../domain/routing";
import type { AppContext } from "./context";

/** What follows /.e/<id> in the requests a page makes (namespaces.tsx, items.ts, views.tsx). */
const ROUTES: Record<string, RegExp> = {
  // A backup has no size told beforehand, and goes by its own link.
  GET: /^(\.json|\.views|\.log\.json|\/[A-Za-z0-9_-]+\/c)$/,
  POST: /^(|\.views|\/[A-Za-z0-9_-]+\/[ens])$/,
  DELETE: /^\/[A-Za-z0-9_-]+$/,
};
const HEADERS = [
  "burn",
  "content-type",
  "expires-in",
  "if-match",
  "view-envelope",
  "view-token",
  "write-key",
  "x-sealed-metadata",
];

export const ENCRYPTED_TOOL = {
  name: "encrypted_box",
  title: "Reach an encrypted box",
  description:
    "For Kurobako's own app, which encrypts and decrypts on the device: carries one request to an " +
    "encrypted box, already encrypted. An assistant has no use for it. Never pass a box's secret name.",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string", description: "The box's public ID, derived from its secret name." },
      method: { type: "string", enum: Object.keys(ROUTES) },
      path: {
        type: "string",
        description: 'After the box\'s address: ".json" lists it, "/<item>/c" opens one, "" sends.',
      },
      headers: { type: "object", additionalProperties: { type: "string" } },
      body: { type: "string", description: "In base64." },
    },
    required: ["id", "method", "path"],
    additionalProperties: false,
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: true,
  },
};

/** The request to make in the caller's name, or null when it is not one a page makes. */
export const encryptedRequest = (
  c: AppContext,
  site: string,
  { id, method, path, headers = {} }: Record<string, unknown>,
  body: Uint8Array<ArrayBuffer> | null,
) => {
  if (typeof id !== "string" || !sealedName(id)) return null;
  if (typeof method !== "string" || !Object.hasOwn(ROUTES, method)) return null;
  if (typeof path !== "string" || !ROUTES[method]?.test(path)) return null;
  // The caller's own say who and where they are; what describes the outer body does not apply.
  const sent = new Headers(c.req.raw.headers);
  for (const name of [...HEADERS, "accept", "content-length", "content-encoding", "upgrade"]) {
    sent.delete(name);
  }
  for (const [name, value] of Object.entries(headers as Record<string, unknown>)) {
    if (HEADERS.includes(name.toLowerCase()) && typeof value === "string") sent.set(name, value);
  }
  if (body) sent.set("content-length", String(body.byteLength));
  const request = new Request(`${site}${SEALED_PATH}/${id}${path}`, {
    method,
    headers: sent,
    body,
  });
  const { cf } = c.req.raw as { cf?: unknown };
  if (cf) Object.defineProperty(request, "cf", { value: cf });
  return request;
};
