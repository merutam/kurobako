// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { AccessLogEntry } from "../../src/domain/visits";
import { defined, type FileItem, type Item, type SharedItem } from "../support";
import type { Harness } from "./index";
import { parse, png, type Tools } from "./tools";

export const itemsTests = (harness: Harness, tools: Tools) => {
  const { describe, test, expect, call, storedFiles, config } = harness;
  const { json, sendText, shareLink, fresh, freshSealedSpace, embeddedItem } = tools;
  describe("burn after reading", () => {
    test("counts reads atomically across namespace and share routes", async () => {
      const ns = fresh("reads");
      const sent = await sendText(ns, "three claims", { Reads: "3" });
      expect(sent.status).toBe(201);
      const item = (await sent.json()) as Item & { readsLeft?: number };
      expect(item.readsLeft).toBe(3);
      expect(item).not.toHaveProperty("text");
      expect(item).not.toHaveProperty("name");
      const link = await shareLink(`/${ns}/${item.id}/s`);
      expect((await json<Item & { readsLeft?: number }>(`${link}.json`)).readsLeft).toBe(3);
      const attempts = await Promise.all([
        call(`/${ns}/${item.id}/c`),
        call(`${link}/c`),
        call(`/${ns}/${item.id}/d`),
        call(`${link}/c`),
      ]);
      expect(attempts.filter((response) => response.status === 200)).toHaveLength(3);
      expect(attempts.filter((response) => response.status === 404)).toHaveLength(1);
      for (const response of attempts)
        if (response.status === 200) expect(await response.text()).toBe("three claims");
      expect((await call(`/${ns}/${item.id}`)).status).toBe(404);
      expect((await call(`${link}.json`)).status).toBe(404);
    });

    test("limited files ignore ranges and headers cannot disagree", async () => {
      const ns = fresh("readsfile");
      const file = await call(`/${ns}/limited.bin`, {
        method: "PUT",
        headers: { Reads: "2" },
        body: png,
      });
      expect(file.status).toBe(201);
      const item = (await file.json()) as Item & { readsLeft?: number };
      const first = await call(`/${ns}/${item.id}/c`, { headers: { Range: "bytes=0-1" } });
      expect(first.status).toBe(200);
      expect(first.headers.get("accept-ranges")).toBeNull();
      expect(new Uint8Array(await first.arrayBuffer())).toEqual(png);
      expect((await json<Item & { readsLeft?: number }>(`/${ns}/${item.id}.json`)).readsLeft).toBe(
        1,
      );
      expect((await call(`/${ns}/${item.id}/c`, { headers: { Range: "bytes=0-1" } })).status).toBe(
        200,
      );
      expect((await call(`/${ns}/${item.id}`)).status).toBe(404);
      expect((await sendText(ns, "invalid", { Reads: "2", Burn: "1" })).status).toBe(400);
      for (const value of ["0", "-1", "1.5", "abc"]) {
        expect((await sendText(ns, "invalid", { Reads: value })).status).toBe(400);
      }
    });

    test("hides a text until its first read, then deletes it", async () => {
      const ns = fresh();
      const item = await await parse<Item>(sendText(ns, "secret", { burn: "1" }));
      expect(item).toMatchObject({ kind: "text", burn: true });
      expect(JSON.stringify(await json<Item[]>(`/${ns}.json`))).not.toContain("secret");

      // What a link's preview, a script or a browser asks for first: a page, and nothing is spent.
      for (const init of [{}, { method: "HEAD" }, { headers: { accept: "text/html" } }]) {
        const page = await call(`/${ns}/${item.id}`, init);
        expect(page.status).toBe(200);
        expect(page.headers.get("content-type")).toContain("text/html");
        expect(await page.text()).not.toContain("secret");
      }
      const page = await (await call(`/${ns}/1`)).text();
      expect(page).toContain("It opens once, and is then deleted.");
      expect(page).toContain(`action="/${ns}/${item.id}/c"`);
      for (const suffix of ["/c", "/d"]) {
        const head = await call(`/${ns}/${item.id}${suffix}`, { method: "HEAD" });
        expect(head.status).toBe(200);
      }
      expect(await (await call(`/${ns}/${item.id}/c`)).text()).toBe("secret");
      expect((await call(`/${ns}/${item.id}`)).status).toBe(404);
      expect(await json<Item[]>(`/${ns}.json`)).toEqual([]);
    });

    test("applies to files, the latest-item route and encrypted items", async () => {
      const ns = fresh();
      const file = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: { "x-filename": "a.txt", burn: "true" },
        body: "contents",
      });
      expect((await call(`/${ns}/${file.id}/c`)).status).toBe(200);
      expect((await call(`/${ns}/${file.id}`)).status).toBe(404);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(0);

      await sendText(ns, "latest", { burn: "1" });
      expect(await (await call(`/${ns}/1/c`)).text()).toBe("latest");
      expect((await call(`/${ns}/1`)).status).toBe(404);

      const space = await freshSealedSpace();
      const id = space.id;
      const sealed = await json<Item>(`/.e/${id}`, {
        method: "POST",
        headers: { "x-sealed-metadata": "a2V5.bWV0YQ", burn: "1", "write-key": space.writeKey },
        body: new Uint8Array([9, 9]),
      });
      expect(await (await call(`/.e/${id}/${sealed.id}`)).text()).toContain("it is encrypted");
      expect((await call(`/.e/${id}/${sealed.id}/c`)).status).toBe(200);
      expect((await call(`/.e/${id}/${sealed.id}`)).status).toBe(404);
    });
  });

  describe("files in R2", () => {
    test("only one of two simultaneous reads gets a burn-after-reading file", async () => {
      const ns = fresh();
      const file = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: { burn: "1" },
        body: png,
      });
      const responses = await Promise.all([
        call(`/${ns}/${file.id}/c`),
        call(`/${ns}/${file.id}/c`),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([200, 404]);
      const winner = defined(
        responses.find((response) => response.status === 200),
        "one successful read",
      );
      expect(new Uint8Array(await winner.arrayBuffer())).toEqual(png);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(0);
    });

    test("revalidates an unchanged file instead of sending it again", async () => {
      const ns = fresh();
      const long = (letter: string) => letter.repeat(config.inlineTextBytes + 1);
      const file = await parse<Item>(sendText(ns, long("a")));
      const first = await call(`/${ns}/${file.id}`);
      expect(first.headers.get("cache-control")).toBe("private, no-cache");
      const etag = defined(first.headers.get("etag"), "an ETag");
      await first.arrayBuffer();

      const again = await call(`/${ns}/${file.id}`, { headers: { "if-none-match": etag } });
      expect(again.status).toBe(304);
      expect(again.headers.get("etag")).toBe(etag);

      const edited = await parse<Item>(
        call(`/${ns}/${file.id}/e`, {
          method: "POST",
          headers: {
            "content-type": "text/plain",
            "if-match": JSON.stringify(file.createdAt),
          },
          body: long("b"),
        }),
      );
      const changed = await call(`/${ns}/${edited.id}`, { headers: { "if-none-match": etag } });
      expect(changed.status).toBe(200);
      expect(changed.headers.get("etag")).not.toBe(etag);
      expect(await changed.text()).toBe(long("b"));

      const limited = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: { Reads: "2" },
        body: png,
      });
      const read = await call(`/${ns}/${limited.id}/c`, { headers: { "if-none-match": "*" } });
      expect(read.status).toBe(200);
      expect(read.headers.get("etag")).toBeNull();
      expect(read.headers.get("cache-control")).toBe("no-store");
      await read.arrayBuffer();
    });

    test("streams a multi-chunk file through unchanged", async () => {
      const ns = fresh();
      const big = new Uint8Array(3_000_000);
      for (let offset = 0; offset < big.length; offset += 65_536) {
        crypto.getRandomValues(big.subarray(offset, offset + 65_536));
      }
      big.set(png);
      const stream = new Blob([big]).stream();
      const item = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: { "content-length": String(big.byteLength), "x-filename": "big.png" },
        body: stream,
      });
      expect(item).toMatchObject({ kind: "image", size: big.byteLength });
      const download = new Uint8Array(await (await call(`/${ns}/${item.id}/d`)).arrayBuffer());
      expect(download.byteLength).toBe(big.byteLength);
      expect(download.every((byte, index) => byte === big[index])).toBe(true);
    });
  });

  test("an image keeps the blur it is sent with, unless its reads are limited", async () => {
    const ns = fresh("blur");
    const thumbhash = "1QcSHQRnh493V4dIh4eXh1h4kJUI";
    const send = (headers: Record<string, string>, body: Uint8Array<ArrayBuffer> = png) =>
      call(`/${ns}`, { method: "POST", headers: { "X-Filename": "a.png", ...headers }, body });
    const once = await parse<Item>(send({ "X-Thumbhash": thumbhash, Burn: "1" }));
    expect(once).not.toHaveProperty("thumbhash");
    const file = await parse<Item>(send({ "X-Thumbhash": thumbhash }, new Uint8Array([1, 2, 3])));
    expect(file).not.toHaveProperty("thumbhash");
    const image = await parse<Item>(send({ "X-Thumbhash": thumbhash }));
    expect(image).toMatchObject({ kind: "image", thumbhash });
    await call(`/${ns}/${image.id}/n`, { method: "POST", body: "b.png" });
    expect((await json<Item[]>(`/${ns}.json`))[0]).toMatchObject({ filename: "b.png", thumbhash });
    expect(await json(`${await shareLink(`/${ns}/${image.id}/s`)}.json`)).toMatchObject({
      thumbhash,
    });
    for (const wrong of ["abc", "url(x)abcdefg", "a".repeat(41)]) {
      expect((await send({ "X-Thumbhash": wrong })).status).toBe(400);
    }
    // Backed up and restored with it.
    const archive = await (await call(`/${ns}.zip`)).arrayBuffer();
    const other = fresh("blurred");
    expect((await call(`/${other}.import`, { method: "POST", body: archive })).status).toBe(200);
    const restored = await json<Item[]>(`/${other}.json`);
    expect(restored.find(({ kind }) => kind === "image")).toMatchObject({ thumbhash });
  });

  describe("share links", () => {
    const share = (path: string, id: string) => shareLink(`${path}/${id}/s`, { method: "POST" });

    test("open one item without revealing its namespace", async () => {
      const ns = fresh("share");
      const text = await await parse<Item>(sendText(ns, "just this one"));
      await sendText(ns, "not this one");

      const url = await share(`/${ns}`, text.id);
      expect(url).toMatch(/^\/\.i\/[0-9a-hjkmnp-tv-z]{5}(?:-[0-9a-hjkmnp-tv-z]{5}){2}$/);
      expect(await share(`/${ns}`, text.id)).toBe(url);

      const page = await (await call(url)).text();
      const { id, ...item } = await json<SharedItem & { id: string }>(`${url}.json`, {
        headers: { "cf-connecting-ip": "198.51.100.33" },
      });
      // The page carries the item itself, so it needs no request of its own.
      expect(embeddedItem(page)).toEqual(item);
      expect(page).toContain(`href="${url}.json" title="This page as JSON">.json</a>`);
      expect(id).toBe(defined(url.split("/").pop(), "the token"));
      expect(item).toMatchObject({ kind: "text", text: "just this one" });
      for (const body of [page, JSON.stringify(item)]) {
        expect(body).not.toContain(ns);
        expect(body).not.toContain(text.id);
      }
      expect(await (await call(`${url}/c`)).text()).toBe("just this one");
      // As someone may type it.
      const typed = url.slice("/.i/".length).toUpperCase().replaceAll("-", "").replaceAll("0", "O");
      expect(await (await call(`/.i/${typed}/c`)).text()).toBe("just this one");
      const disposition = (await call(`${url}/d`)).headers.get("content-disposition");
      expect(disposition).toContain('filename="just this one.txt"');
      expect(disposition).not.toContain(text.id);

      // The owner sees the visit.
      expect(JSON.stringify(await json<AccessLogEntry[]>(`/${ns}.log.json`))).toContain(
        "198.51.100.33",
      );
    });

    test("embed the item exactly as sent", async () => {
      const ns = fresh("share");
      const tricky = "$& $1 $' </script><b>";
      const text = await await parse<Item>(sendText(ns, tricky));
      const page = await (await call(await share(`/${ns}`, text.id))).text();
      expect(embeddedItem(page).text).toBe(tricky);
      expect(page).not.toContain("</script><b>");
      expect(page).toContain("&lt;/script&gt;&lt;b&gt;");
    });

    test("renders a shared long text from blob storage in the first response", async () => {
      const ns = fresh("share");
      const long = "long text ".repeat(7_000);
      const item = await parse<Item>(sendText(ns, long));
      const page = await (await call(await share(`/${ns}`, item.id))).text();
      expect(page).toContain(`<pre>${long}</pre>`);
    });

    test("serve images and files, and die with their item", async () => {
      const ns = fresh("share");
      const image = await json<FileItem>(`/${ns}`, { method: "POST", body: png });
      const url = await share(`/${ns}`, image.id);
      const shared = await json<SharedItem>(`${url}.json`);
      expect(shared).toMatchObject({
        kind: "image",
      });
      expect(new Uint8Array(await (await call(`${url}/c`)).arrayBuffer())).toEqual(png);

      await call(`/${ns}/${image.id}`, { method: "DELETE" });
      const gone = await call(url);
      expect(gone.status).toBe(404);
      expect(await gone.text()).toContain("This shared item is gone");
      expect((await call(`${url}.json`)).status).toBe(404);
      expect((await call(`${url}.json`)).status).toBe(404);
      expect((await call(`${url}/c`)).status).toBe(404);
      expect((await call("/.i/not-a-token")).status).toBe(404);
    });

    test("consume burn-after-reading items through the link", async () => {
      const ns = fresh("share");
      const secret = await await parse<Item>(sendText(ns, "once", { burn: "1" }));
      const url = await share(`/${ns}`, secret.id);
      const page = await (await call(url)).text();
      expect(page).toContain('id="open-limited-item"');
      expect(page).not.toContain("<pre>once</pre>");
      const shared = await json<SharedItem>(`${url}.json`);
      expect(shared).toMatchObject({ kind: "text", burn: true });
      expect(shared.text).toBeUndefined();
      expect(await (await call(`${url}/c`)).text()).toBe("once");
      expect((await call(`${url}/c`)).status).toBe(404);
      expect(await json<Item[]>(`/${ns}.json`)).toEqual([]);
    });

    test("work for encrypted items, which only carry ciphertext", async () => {
      const space = await freshSealedSpace();
      const id = space.id;
      const item = await json<Item>(`/.e/${id}`, {
        method: "POST",
        headers: { "x-sealed-metadata": "a2V5.bWV0YQ", "write-key": space.writeKey },
        body: new Uint8Array([7, 7, 7]),
      });
      const url = await shareLink(`/.e/${id}/${item.id}/s`, {
        method: "POST",
        headers: { "write-key": space.writeKey },
      });
      const shared = await json<SharedItem>(`${url}.json`);
      expect(shared).toMatchObject({
        kind: "sealed",
        metadata: "a2V5.bWV0YQ",
      });
      const page = await (await call(url)).text();
      expect(page).toContain("Decrypting");
      expect(JSON.stringify(shared)).not.toContain(id);
      expect(new Uint8Array(await (await call(`${url}/c`)).arrayBuffer())).toEqual(
        new Uint8Array([7, 7, 7]),
      );
      // Downloaded under the token, which the link already shows, never the item's ID.
      const token = url.split("/").pop();
      const disposition = (await call(`${url}/d`)).headers.get("content-disposition") ?? "";
      expect(disposition).toContain(`filename="${token}.sealed"`);
      expect(disposition).not.toContain(item.id);
    });
  });

  describe("lists", () => {
    test("send long texts as a preview in the page's list, whole in the API", async () => {
      const ns = fresh("long");
      const long = "word ".repeat(400);
      const item = await await parse<Item>(sendText(ns, long));

      const summary = defined((await json<Item[]>(`/${ns}.json?summary`))[0], "the text");
      const preview = defined(summary.preview, "a preview");
      expect(summary.text).toBeUndefined();
      expect(preview.length).toBeLessThan(long.length);
      expect(long.startsWith(preview)).toBe(true);
      expect(await (await call(`/${ns}/${summary.id}`)).text()).toBe(long);
      // Not burn-after-reading: reading the whole text consumes nothing.
      expect(await json<Item[]>(`/${ns}.json`)).toMatchObject([{ id: item.id, text: long }]);

      await sendText(ns, "short");
      const [shortSummary] = await json<Item[]>(`/${ns}.json?summary`);
      expect(shortSummary?.text).toBe("short");
    });

    test("stores text above the inline threshold in object storage", async () => {
      const ns = fresh("external");
      const text = "external ".repeat(Math.ceil((config.inlineTextBytes + 1) / 9));
      const sent = await sendText(ns, text);
      expect(sent.status).toBe(201);
      const item = await parse<Item>(sent);
      expect(item).toMatchObject({ kind: "text", size: text.length });
      expect(item.text).toBeUndefined();
      expect(text.startsWith(defined(item.preview, "an external text preview"))).toBe(true);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(1);

      const listed = defined((await json<Item[]>(`/${ns}.json`))[0], "the external text");
      expect(listed.text).toBeUndefined();
      expect(await (await call(`/${ns}/${listed.id}`)).text()).toBe(text);
      expect((await call(`/${ns}/${listed.id}/d`)).headers.get("content-disposition")).toContain(
        ".txt",
      );

      // Deduplication keeps the original object and discards the just-uploaded copy.
      expect((await sendText(ns, text)).status).toBe(200);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(1);
      expect((await call(`/${ns}/${item.id}`, { method: "DELETE" })).status).toBe(200);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(0);

      const burnNamespace = fresh("externalburn");
      const burning = await parse<Item>(sendText(burnNamespace, `${text}!`, { burn: "1" }));
      expect(burning).toMatchObject({ kind: "text", burn: true });
      expect(burning.preview).toBeUndefined();
      expect(await storedFiles(`plain/${burnNamespace}/`)).toHaveLength(1);
      expect(await (await call(`/${burnNamespace}/${burning.id}/c`)).text()).toBe(`${text}!`);
      expect((await call(`/${burnNamespace}/${burning.id}`)).status).toBe(404);
      expect(await storedFiles(`plain/${burnNamespace}/`)).toHaveLength(0);
    });

    test("validates UTF-8 while an external text streams", async () => {
      const ns = fresh("utf8");
      const bytes = new Uint8Array(config.inlineTextBytes + 1).fill(0x61);
      bytes[bytes.length - 1] = 0xff;
      const response = await call(`/${ns}`, {
        method: "POST",
        headers: { "content-type": "text/plain", "content-length": String(bytes.length) },
        body: bytes,
      });
      expect(response.status).toBe(415);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(0);
      expect(await json<Item[]>(`/${ns}.json`)).toEqual([]);
    });
  });
};
