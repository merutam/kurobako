// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Encrypted boxes through the connector. The secret name stays in this page, which encrypts and decrypts;
// through the connector go the box's public ID, its write key and what is already encrypted.
import { fromBase64 } from "../../../domain/encoding";
import { sealedMode } from "../../client/lib/modes.js";
import { base64Of } from "../lib/files";
import { secretOf } from "../lib/places";
import { type Call, POLL_MS } from "./mcp";
import { type Mode, modeSource } from "./mode-source";
import { watchPolling } from "./polling";
import { type Limits, Problem, type Source } from "./source";

const TOOL = "encrypted_box";
type Answer = { site: string; limits: Limits; status: number; type: string; body: string };

const createRequest = (call: Call) => {
  const known: Partial<Answer> = {};
  const request = async (url: string, { method = "GET", headers, body }: RequestInit = {}) => {
    const [, id, path] = /\/\.e\/([A-Za-z0-9_-]+)([^?]*)/.exec(url) ?? [];
    const sent = body ? await new Response(body).blob() : null;
    const input = {
      id,
      method,
      path,
      ...(headers ? { headers: headers as Record<string, string> } : {}),
      ...(sent?.size ? { body: await base64Of(sent) } : {}),
    };
    const { payload } = await call(TOOL, input, { cache: { refresh: true } });
    const answer = payload as Answer;
    Object.assign(known, answer);
    const bytes = fromBase64(answer.body);
    const { status, type } = answer;
    return new Response(bytes.length ? bytes : null, { status, headers: { "content-type": type } });
  };
  return { request, known };
};

const openBox = async (call: Call, box: string): Promise<Source> => {
  if (!globalThis.crypto?.subtle) {
    throw new Problem("This page may not encrypt here. Open the box on the site.", false);
  }
  const { request, known } = createRequest(call);
  let key: string | null | undefined;
  const writeHeaders = () => (key ? { "Write-Key": key } : {});
  const modeAt = (address: string) => {
    const { origin, pathname } = new URL(address);
    const site = pathname.replace(/\/$/, "");
    return sealedMode({ secretName: secretOf(box) }, writeHeaders, {
      request,
      origin,
      site,
    });
  };
  // The first answer tells where the site is: only then can links be made.
  const first = (await modeAt("https://kurobako.invalid")) as Mode;
  await request(`${first.basePath}.json`);
  const { site, limits } = known as Answer;
  const mode = (await modeAt(site)) as Mode;
  key = mode.writeKey;
  return modeSource({
    mode,
    request,
    watch: watchPolling({ request, path: mode.basePath, every: POLL_MS }),
    // Room for what encrypting adds is the server's to give (mcp.ts).
    limits,
    origin: new URL(site).origin,
    logHash: `#${encodeURIComponent(secretOf(box))}`,
    abilities: () => ({ near: false, opens: true }),
  });
};

/** Each box's own source, made when it is first opened. */
export const encryptedBoxes = (call: Call) => {
  const opened = new Map<string, Promise<Source>>();
  return (box: string) => {
    const known = opened.get(box);
    if (known) return known;
    const opening = openBox(call, box);
    opened.set(box, opening);
    opening.catch(() => opened.delete(box));
    return opening;
  };
};
