// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { openSealedSpace } from "../../public/k.mjs";
import { defined, type FileItem, type Item } from "../support";
import type { Harness } from "./index";
import { parse, png, type Tools } from "./tools";

export const namespacesTests = (harness: Harness, tools: Tools) => {
  const { describe, test, expect, call, storedFiles, config } = harness;
  const { json, sendText, shareLink, fresh, freshSealedSpace } = tools;
  test("limited-read texts cannot acquire a public name through rename", async () => {
    const ns = fresh();
    const sent = await sendText(ns, "hidden", { Reads: "2" });
    expect(sent.status).toBe(201);
    const reply = await call(`/${ns}/1/n`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "public",
    });
    expect(reply.status).toBe(400);
    expect(await json(`/${ns}.json`)).not.toContainEqual(
      expect.objectContaining({ name: "public" }),
    );
  });

  describe("plain namespaces", () => {
    test("accepts a shorter expiry on each send and rejects invalid durations", async () => {
      const ns = fresh("expiry");
      const now = Date.now();
      const sent = await sendText(ns, "short-lived", { "Expires-In": "120" });
      expect(sent.status).toBe(201);
      const item = (await sent.json()) as Item;
      expect(Date.parse(item.expiresAt ?? "")).toBeGreaterThanOrEqual(now + 120_000);
      expect(Date.parse(item.expiresAt ?? "")).toBeLessThan(Date.now() + 121_000);
      const repeated = await sendText(ns, "short-lived", { "Expires-In": "60" });
      expect(repeated.status).toBe(200);
      expect((await repeated.json()) as Item).toMatchObject({ id: item.id });
      for (const value of ["0", "-1", "1.5", "abc", "999999999999999999999"]) {
        expect((await sendText(ns, "invalid", { "Expires-In": value })).status).toBe(400);
      }
    });

    test("stores and returns text inside the namespace", async () => {
      const ns = fresh();
      expect((await sendText(ns, "café from the phone")).status).toBe(201);
      expect(await (await call(`/${ns}/1`)).text()).toBe("café from the phone");
    });

    test("keeps a text's chosen filename through edits and downloads", async () => {
      const ns = fresh("named-text");
      const sent = await parse<Item>(
        sendText(ns, "const answer = 42", {
          "Text-Name": encodeURIComponent("Notes / code.js"),
        }),
      );
      expect(sent).toMatchObject({ kind: "text", name: "Notes - code.js" });
      expect((await call(`/${ns}/${sent.id}/d`)).headers.get("content-disposition")).toContain(
        'filename="Notes - code.js"',
      );
      const edited = await parse<Item>(
        call(`/${ns}/${sent.id}/e`, {
          method: "POST",
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "If-Match": JSON.stringify(sent.createdAt),
          },
          body: "const answer = 43",
        }),
      );
      expect(edited).toMatchObject({ name: "Notes - code.js" });
      expect((await call(`/${ns}/${sent.id}/d`)).headers.get("content-disposition")).toContain(
        'filename="Notes - code.js"',
      );
      const resent = await parse<Item>(
        sendText(ns, "const answer = 43", { "Text-Name": "renamed.js" }),
      );
      expect(resent).toMatchObject({ id: sent.id, name: "renamed.js", existing: true });
      expect((await sendText(ns, "secret", { Burn: "1", "Text-Name": "secret.js" })).status).toBe(
        400,
      );
      const long = "a".repeat(config.inlineTextBytes + 1);
      const external = await parse<Item>(sendText(ns, long, { "Text-Name": "large.rs" }));
      expect(external).toMatchObject({ name: "large.rs" });
      expect((await call(`/${ns}/${external.id}/d`)).headers.get("content-disposition")).toContain(
        'filename="large.rs"',
      );
    });

    test("keeps videos playable: their type, their extension, and parts of them", async () => {
      const ns = fresh();
      // An MP4's first box, then made-up contents.
      const mp4 = new Uint8Array(4096);
      mp4.set([0, 0, 0, 0x20, ...new TextEncoder().encode("ftypisom")]);
      for (let index = 12; index < mp4.length; index += 1) mp4[index] = index % 251;
      const sent = await json<FileItem>(`/${ns}/${encodeURIComponent("holiday.MOV")}`, {
        method: "PUT",
        body: mp4,
      });
      expect(sent).toMatchObject({ kind: "file", mime: "video/mp4", filename: "holiday.mp4" });

      const whole = await call(`/${ns}/1`);
      expect(whole.headers.get("content-type")).toBe("video/mp4");
      expect(whole.headers.get("accept-ranges")).toBe("bytes");
      expect(new Uint8Array(await whole.arrayBuffer())).toEqual(mp4);

      // What a player asks for to start, to seek and to read the end.
      for (const [range, offset, end] of [
        ["bytes=0-1", 0, 1],
        ["bytes=1000-1999", 1000, 1999],
        ["bytes=4000-", 4000, 4095],
        ["bytes=-96", 4000, 4095],
        ["bytes=4000-99999", 4000, 4095],
      ] as const) {
        const part = await call(`/${ns}/1`, { headers: { range } });
        expect(part.status).toBe(206);
        expect(part.headers.get("content-range")).toBe(`bytes ${offset}-${end}/4096`);
        expect(new Uint8Array(await part.arrayBuffer())).toEqual(mp4.slice(offset, end + 1));
      }
      const outside = await call(`/${ns}/1`, { headers: { range: "bytes=5000-" } });
      expect(outside.status).toBe(416);
      expect(outside.headers.get("content-range")).toBe("bytes */4096");
      await outside.body?.cancel();
      // Several ranges at once: the whole file.
      const several = await call(`/${ns}/1`, { headers: { range: "bytes=0-1,5-6" } });
      expect(several.status).toBe(200);
      await several.body?.cancel();

      // A burn-after-reading video is read whole, once, whatever is asked.
      await call(`/${ns}/once.mp4`, { method: "PUT", headers: { burn: "1" }, body: mp4 });
      const once = await call(`/${ns}/1/c`, { headers: { range: "bytes=0-1" } });
      expect(once.status).toBe(200);
      expect(once.headers.get("accept-ranges")).toBeNull();
      expect(new Uint8Array(await once.arrayBuffer())).toEqual(mp4);
    });

    test("gives parts of a short text as of a file", async () => {
      const ns = fresh("ranged");
      await sendText(ns, "olá, box");
      const part = (range: string, item = "1") =>
        call(`/${ns}/${item}`, { headers: { Range: range } });
      const found = await part("bytes=0-3");
      expect(found.status).toBe(206);
      expect(found.headers.get("content-range")).toBe("bytes 0-3/9");
      expect(await found.text()).toBe("olá");
      const saved = await part("bytes=-3", "1/d");
      expect(saved.headers.get("content-disposition")).toContain("attachment");
      expect(await saved.text()).toBe("box");
      const outside = await part("bytes=9-");
      expect(outside.status).toBe(416);
      expect(outside.headers.get("content-range")).toBe("bytes */9");
      const whole = await part("bytes=0-1,5-6");
      expect(whole.status).toBe(200);
      expect(whole.headers.get("accept-ranges")).toBe("bytes");
      expect(await whole.text()).toBe("olá, box");

      await sendText(ns, "once", { Burn: "1" });
      const once = await part("bytes=0-1", "1/c");
      expect(once.status).toBe(200);
      expect(once.headers.get("accept-ranges")).toBeNull();
      expect(await once.text()).toBe("once");
    });

    test("HEAD tells the size a GET has", async () => {
      const ns = fresh("head");
      await sendText(ns, "olá");
      await call(`/${ns}/data.bin`, { method: "PUT", body: "some data" });
      for (const at of ["/2", "/1", "/2.json", ".json", ".md", ".zip", ".tar", "", "/zzzzzz"]) {
        const path = `/${ns}${at}`;
        // Asking for its details makes a link, which is then there for both.
        const got = await call(path);
        const looked = await call(path, { method: "HEAD" });
        expect(looked.status, at).toBe(got.status);
        expect(looked.headers.get("content-length"), at).toBe(
          String((await got.arrayBuffer()).byteLength),
        );
        expect((await looked.arrayBuffer()).byteLength).toBe(0);
      }
    });

    test("keeps recognized audio playable and ranged", async () => {
      const ns = fresh("audio");
      const bytes = new Uint8Array([73, 68, 51, 4, 0, 0, ...Array(128).fill(0)]);
      const sent = await json<FileItem>(`/${ns}/song.bin`, { method: "PUT", body: bytes });
      expect(sent).toMatchObject({ kind: "file", mime: "audio/mpeg", filename: "song.mp3" });
      const part = await call(`/${ns}/${sent.id}`, { headers: { Range: "bytes=0-2" } });
      expect(part.status).toBe(206);
      expect(part.headers.get("content-type")).toBe("audio/mpeg");
      expect(new Uint8Array(await part.arrayBuffer())).toEqual(bytes.slice(0, 3));
    });

    test("a file stays as it was sent: only texts are edited", async () => {
      const ns = fresh("file-edit");
      const bytes = new TextEncoder().encode("as it was sent");
      const sent = await json<FileItem>(`/${ns}/notes.tar`, { method: "PUT", body: bytes });
      const text = await parse<Item>(sendText(ns, "a text"));
      const edit = (item: Item, type: string, body: Uint8Array | string) =>
        call(`/${ns}/${item.id}/e`, {
          method: "POST",
          headers: { "content-type": type, "if-match": JSON.stringify(item.createdAt) },
          body,
        });
      expect((await edit(sent, "application/octet-stream", png)).status).toBe(400);
      expect((await edit(sent, "text/plain", "a text")).status).toBe(400);
      expect((await edit(text, "application/octet-stream", png)).status).toBe(400);
      const kept = await call(`/${ns}/${sent.id}`);
      expect(new Uint8Array(await kept.arrayBuffer())).toEqual(bytes);
      expect(await (await call(`/${ns}/${text.id}`)).text()).toBe("a text");
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(1);
    });

    test("lists only the newest items with ?limit", async () => {
      const ns = fresh("limit");
      for (const text of ["one", "two", "three"]) await sendText(ns, text);
      const top = await call(`/${ns}.json?summary&limit=1`);
      expect(top.headers.get("queue-revision")).toBeTruthy();
      expect((await parse<Item[]>(top)).map((item) => item.text)).toEqual(["three"]);
      expect(await json<Item[]>(`/${ns}.json?limit=2`)).toHaveLength(2);
      expect(await json<Item[]>(`/${ns}.json?limit=50`)).toHaveLength(3);
      for (const bad of ["0", "-1", "two", "1.5"]) {
        expect((await call(`/${ns}.json?limit=${bad}`)).status).toBe(400);
      }
    });

    test("takes what curl sends by hand", async () => {
      const ns = fresh();
      // curl -d "typed text" <site>/<ns>
      const typed = await json(`/${ns}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "typed text",
      });
      expect(typed).toMatchObject({ kind: "text", text: "typed text" });
      // curl -T photo.png <site>/<ns>/
      const put = await json<FileItem>(`/${ns}/${encodeURIComponent("my photo.png")}`, {
        method: "PUT",
        body: png,
      });
      expect(put).toMatchObject({ kind: "image", filename: "my photo.png" });

      // Items by position, 1 being the newest: contents, download, share, delete.
      expect(await (await call(`/${ns}/2`)).text()).toBe("typed text");
      expect((await call(`/${ns}/3`)).status).toBe(404);
      // GET or POST, by position or ID: the same link.
      const shared = await shareLink(`/${ns}/1/s`);
      expect(shared).toMatch(/^\/\.i\/[0-9a-hjkmnp-tv-z]{5}(?:-[0-9a-hjkmnp-tv-z]{5}){2}$/);
      expect(await shareLink(`/${ns}/${put.id}/s`, { method: "POST" })).toBe(shared);
      expect(new Uint8Array(await (await call(`/${ns}/1`)).arrayBuffer())).toEqual(png);
      expect((await call(`/${ns}/1/d`)).headers.get("content-disposition")).toContain(
        "my photo.png",
      );
      expect((await call(`/${ns}/1`, { method: "DELETE" })).status).toBe(200);
      expect(await (await call(`/${ns}/1`)).text()).toBe("typed text");
      expect((await call(`/${fresh()}/1`)).status).toBe(404);

      // A text downloads under its name (its start, by default); a
      // burn-after-reading one, which has none, under its ID.
      await sendText(ns, "named");
      expect((await call(`/${ns}/1/d`)).headers.get("content-disposition")).toContain(
        'filename="named.txt"',
      );
      const burning = await await parse<Item>(sendText(ns, "hidden", { burn: "1" }));
      expect((await call(`/${ns}/1/d`)).headers.get("content-disposition")).toContain(
        `filename="text-${burning.id}.txt"`,
      );
      expect((await call(`/${ns}/1`)).headers.get("content-disposition")).toBeNull();
    });

    test("describes one item as JSON, with a link to share it", async () => {
      const ns = fresh();
      const first = await await parse<Item>(sendText(ns, "first"));
      await sendText(ns, "hidden", { burn: "1" });

      type Described = Item & { position: number; shareUrl: string };
      const byPosition = await json<Described>(`/${ns}/2.json`);
      expect(byPosition).toMatchObject({ id: first.id, position: 2, text: "first" });
      expect(byPosition.shareUrl.startsWith(`${harness.origin}/.i/`)).toBe(true);
      expect(byPosition.shareUrl).toMatch(
        /\/\.i\/[0-9a-hjkmnp-tv-z]{5}(?:-[0-9a-hjkmnp-tv-z]{5}){2}$/,
      );
      // The same link every time, and the same one …/s gives.
      expect((await json<Described>(`/${ns}/${first.id}.json`)).shareUrl).toBe(byPosition.shareUrl);
      expect(await (await call(`/${ns}/2/s`)).text()).toBe(`${byPosition.shareUrl}\n`);

      // Describing a burn-after-reading item reads nothing.
      const burning = await json<Described>(`/${ns}/1.json`);
      expect(burning).toMatchObject({ position: 1, burn: true });
      expect(burning.text).toBeUndefined();
      expect(await (await call(`/${ns}/1/c`)).text()).toBe("hidden");
      expect((await call(`/${ns}/9.json`)).status).toBe(404);
    });

    test("what is about a namespace never hides an item, whatever its name", async () => {
      const ns = fresh();
      const names = ["ls", "new", "log", "live", "views", "zip", "import", "e", "ls.json"];
      for (const name of names) {
        await call(`/${ns}/${name}`, { method: "PUT", body: `file ${name}` });
      }
      for (const name of names) {
        expect(await (await call(`/${ns}/${name}`)).text(), name).toBe(`file ${name}`);
      }
      // The server's paths of before are names like any other.
      for (const box of ["e", "i", "k", "v"]) {
        expect((await sendText(box, "mine")).status).toBe(201);
        expect(await (await call(`/${box}/1`)).text()).toBe("mine");
      }
    });

    test("reads as Markdown: a section for each item, with links to the files", async () => {
      const ns = fresh();
      await sendText(ns, "# not a title\n```\ncode\n```", { "Text-Name": "notes.md" });
      await call(`/${ns}/a_b.png`, { method: "PUT", body: png });
      await call(`/${ns}/data.bin`, { method: "PUT", body: "bytes" });
      await sendText(ns, "hidden words", { Burn: "1" });
      const items = await json<Item[]>(`/${ns}.json`);
      const response = await call(`/${ns}.md`);
      expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
      const text = await response.text();
      const url = `${harness.origin}/${ns}`;
      expect(text.startsWith(`# /${ns}\n\n4 items, newest first.\n`)).toBe(true);
      expect(text.match(/^## .+$/gm)).toEqual([
        "## 1. Text",
        "## 2. data.bin",
        "## 3. a\\_b.png",
        "## 4. notes.md",
      ]);
      expect(text).not.toContain("hidden words");
      expect(text).toContain(`[Download](${url}/${items[1]?.id}/d)`);
      expect(text).toContain(`![a\\_b.png](${url}/${items[2]?.id}/c)`);
      // Fenced with more than the text's own fences.
      expect(text).toContain("````md\n# not a title\n```\ncode\n```\n````");
      expect(await (await call(`/${fresh()}.md`)).text()).toContain("Nothing is here.");
    });

    test("a plain namespace's page comes with its queue", async () => {
      const ns = fresh();
      await sendText(ns, "visible on first paint");
      const page = await (await call(`/${ns}`)).text();
      // So the page fetches nothing to start.
      const listed = await call(`/${ns}.json?summary`);
      const embedded = /<script type="application\/json" id="queue-data">(.*?)<\/script>/s.exec(
        page,
      )?.[1];
      expect(JSON.parse(defined(embedded, "the embedded queue"))).toEqual({
        items: await listed.json(),
        revision: Number(listed.headers.get("queue-revision")),
      });
    });

    test("gives items short IDs, unique in their namespace, apart from positions", async () => {
      const ns = fresh();
      const ids = new Set<string>();
      // No word, so no name either.
      for (let index = 0; index < 5; index += 1)
        ids.add((await await parse<Item>(sendText(ns, `n${index}`))).id);
      expect(ids.size).toBe(5);
      for (const id of ids) expect(id).toMatch(/^[b-df-hjkmnp-tv-z]{6}$/);
      const [newest] = [...ids].reverse();
      expect(await (await call(`/${ns}/${newest}`)).text()).toBe("n4");
      expect(await (await call(`/${ns}/1`)).text()).toBe("n4");
    });

    test("treats a trailing slash as no slash", async () => {
      const ns = fresh();
      await sendText(ns, "slash");
      expect((await call(`/${ns}/`)).status).toBe(200);
      expect(await json<Item[]>(`/${ns}.json/`)).toHaveLength(1);
      expect(await (await call(`/${ns}/1/`)).text()).toBe("slash");
      // curl -T photo.png https://site/<ns> sends no name: Filename, or "file".
      const unnamed = await json<FileItem>(`/${ns}`, { method: "PUT", body: png });
      expect(unnamed).toMatchObject({ kind: "image", filename: "file.png" });
      // Other contents: the same ones would just move to the top.
      const named = await json<FileItem>(`/${ns}`, {
        method: "PUT",
        headers: { filename: "madoka.png" },
        body: new Uint8Array([...png, 1]),
      });
      expect(named.filename).toBe("madoka.png");
    });

    test("moves the same contents to the top instead of storing them twice", async () => {
      const ns = fresh();
      const first = await sendText(ns, "same");
      expect(first.status).toBe(201);
      const original = await parse<Item>(first);
      await sendText(ns, "other");
      const url = await shareLink(`/${ns}/2/s`);

      const again = await sendText(ns, "same");
      expect(again.status).toBe(200);
      expect(await parse<Item & { existing: boolean }>(again)).toMatchObject({
        id: original.id,
        existing: true,
      });
      const items = await json<Item[]>(`/${ns}.json`);
      expect(items.map((item) => item.text)).toEqual(["same", "other"]);
      expect(JSON.stringify(items)).not.toContain("sha256");
      // Same ID, so its share link still opens it.
      expect(await (await call(`${url}/c`)).text()).toBe("same");

      // Files too: one stored copy.
      const file = await call(`/${ns}`, { method: "POST", body: png });
      const fileAgain = await call(`/${ns}`, { method: "POST", body: png });
      expect([file.status, fileAgain.status]).toEqual([201, 200]);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(1);

      // Sent again under another name, the item takes it; with no name, it keeps its own.
      const renamed = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream", filename: "renamed.png" },
        body: png,
      });
      expect(renamed).toMatchObject({ filename: "renamed.png", existing: true });
      const unnamed = await json<FileItem>(`/${ns}`, { method: "PUT", body: png });
      expect(unnamed.filename).toBe("renamed.png");

      // Burn-after-reading items are always separate.
      await sendText(ns, "same", { burn: "1" });
      await sendText(ns, "same", { burn: "1" });
      expect(await json<Item[]>(`/${ns}.json`)).toHaveLength(5);
    });

    test("an edited text sent again is another version", async () => {
      const ns = fresh("resent");
      const edit = (version: string, body: string) =>
        call(`/${ns}/1/e`, {
          method: "POST",
          headers: { "content-type": "text/plain", "if-match": JSON.stringify(version) },
          body,
        });
      const sent = await parse<Item>(sendText(ns, "first"));
      const edited = await parse<Item>(edit(sent.createdAt, "second"));
      const again = await parse<Item>(sendText(ns, "second", { "Text-Name": "other.md" }));
      expect(again).toMatchObject({ id: sent.id, existing: true, name: "other.md" });
      expect(again.updatedAt).toBeUndefined();
      expect((await edit(defined(edited.updatedAt, "the edit time"), "late")).status).toBe(412);
      expect((await edit(again.createdAt, "third")).status).toBe(200);
    });

    test("a clone can preserve duplicate contents as separate new items", async () => {
      const ns = fresh("clone");
      const first = await parse<Item>(sendText(ns, "same", { "No-Dedup": "1" }));
      // As Burn takes it.
      const second = await parse<Item>(sendText(ns, "same", { "No-Dedup": "true" }));
      expect(first.id).not.toBe(second.id);
      expect(await json<Item[]>(`/${ns}.json`)).toHaveLength(2);
    });

    test("renames items", async () => {
      const ns = fresh();
      const rename = (item: string, name: string) =>
        call(`/${ns}/${item}/n`, {
          method: "POST",
          headers: { "content-type": "text/plain" },
          body: name,
        });

      // A text takes a name, used in lists and downloads; an empty one restores the default.
      const original = await parse<Item>(sendText(ns, "some long text"));
      const renamed = await parse<Item>(rename("1", "  Notes   for later "));
      expect(renamed).toMatchObject({
        name: "Notes for later",
        createdAt: original.createdAt,
      });
      expect(Date.parse(defined(renamed.updatedAt, "the rename time"))).toBeGreaterThanOrEqual(
        Date.parse(original.createdAt),
      );
      expect((await json<Item[]>(`/${ns}.json?summary`))[0]).toMatchObject({
        name: "Notes for later",
      });
      expect((await call(`/${ns}/1/d`)).headers.get("content-disposition")).toContain(
        'filename="Notes for later.txt"',
      );
      // A version may be asked for, as for an edit.
      const onVersion = (version: string) =>
        call(`/${ns}/1/n`, { method: "POST", headers: { "if-match": version }, body: "Later" });
      expect((await onVersion(JSON.stringify(original.createdAt))).status).toBe(412);
      expect((await onVersion("not a version")).status).toBe(400);
      expect((await onVersion(JSON.stringify(renamed.updatedAt))).status).toBe(200);
      const cleared = await await parse<Item & { name?: string }>(rename("1", ""));
      expect(cleared.name).toBe("some long text");

      // An image keeps the extension of its real type; a file gets a clean name.
      const image = await json<FileItem>(`/${ns}`, { method: "POST", body: png });
      expect((await await parse<FileItem>(rename(image.id, "holiday.jpg"))).filename).toBe(
        "holiday.png",
      );
      await call(`/${ns}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: "data",
      });
      expect((await await parse<FileItem>(rename("1", "../report:v2.pdf"))).filename).toBe(
        "report:v2.pdf",
      );
      // Shown as it was named, and saved as any system can.
      expect((await call(`/${ns}/1/d`)).headers.get("content-disposition")).toBe(
        `attachment; filename="report-v2.pdf"; filename*=UTF-8''report-v2.pdf`,
      );
      expect((await parse<FileItem>(rename("1", "trip: 2026/7"))).filename).toBe("trip: 2026-7");
      expect((await rename("1", " ")).status).toBe(400);
      expect((await rename("9", "x")).status).toBe(404);

      // An encrypted item takes new metadata under the same wrapped key, nothing else.
      const space = await freshSealedSpace();
      const id = space.id;
      const sealed = await json<Item>(`/.e/${id}`, {
        method: "POST",
        headers: { "sealed-metadata": "a2V5.bWV0YQ", "write-key": space.writeKey },
        body: new Uint8Array([1, 2, 3]),
      });
      const reseal = (metadata: string, version = sealed.createdAt) =>
        call(`/.e/${id}/${sealed.id}/n`, {
          method: "POST",
          headers: {
            "sealed-metadata": metadata,
            "if-match": JSON.stringify(version),
            "write-key": space.writeKey,
          },
        });
      const resealed = await parse<Item>(reseal("a2V5.bmV3"));
      expect(resealed.metadata).toBe("a2V5.bmV3");
      expect(resealed.updatedAt).toBeDefined();
      expect(
        (await reseal("b3RoZXI.bmV3", defined(resealed.updatedAt, "rename version"))).status,
      ).toBe(400);
      expect((await reseal("a2V5.bmV3")).status).toBe(412);
    });

    test("edits texts without changing their identity, and rejects stale edits", async () => {
      const ns = fresh();
      const edit = (item: Item, text: string, version = item.updatedAt ?? item.createdAt) =>
        call(`/${ns}/${item.id}/e`, {
          method: "POST",
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "if-match": JSON.stringify(version),
          },
          body: text,
        });

      const original = await parse<Item>(sendText(ns, "first draft"));
      const shared = await shareLink(`/${ns}/${original.id}/s`);
      const renamed = await parse<Item>(
        call(`/${ns}/${original.id}/n`, { method: "POST", body: "Notes" }),
      );
      const edited = await parse<Item>(edit(renamed, "second draft"));
      expect(edited).toMatchObject({
        id: original.id,
        createdAt: original.createdAt,
        expiresAt: original.expiresAt,
        name: "Notes",
        text: "second draft",
      });
      expect(Date.parse(defined(edited.updatedAt, "the edit time"))).toBeGreaterThan(
        Date.parse(defined(renamed.updatedAt, "the rename time")),
      );
      expect(await (await call(`${shared}/c`)).text()).toBe("second draft");

      const stale = await edit(renamed, "lost update");
      expect(stale.status).toBe(412);
      expect(await (await call(`/${ns}/${original.id}`)).text()).toBe("second draft");
      expect((await edit(edited, "bad", "not a date")).status).toBe(412);
      expect(
        (
          await call(`/${ns}/${original.id}/e`, {
            method: "POST",
            headers: { "content-type": "text/plain" },
            body: "missing precondition",
          })
        ).status,
      ).toBe(400);

      const file = await parse<Item>(call(`/${ns}`, { method: "POST", body: png }));
      expect((await edit(file, "not a file anymore")).status).toBe(400);
      const burn = await parse<Item>(sendText(ns, "once", { burn: "1" }));
      expect((await edit(burn, "twice")).status).toBe(400);
    });

    test("edits texts between inline and blob storage without leaking old blobs", async () => {
      const ns = fresh();
      const original = await parse<Item>(sendText(ns, "small"));
      const large = "external ".repeat(Math.ceil((config.inlineTextBytes + 1) / 9));
      const edit = (item: Item, text: string) =>
        call(`/${ns}/${item.id}/e`, {
          method: "POST",
          headers: {
            "content-type": "text/plain",
            "if-match": JSON.stringify(item.updatedAt ?? item.createdAt),
          },
          body: text,
        });

      const external = await parse<Item>(edit(original, large));
      expect(external).toMatchObject({ id: original.id, preview: large.slice(0, 280) });
      expect(external).not.toHaveProperty("text");
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(1);

      const changed = `${large.slice(0, -1)}!`;
      const externalAgain = await parse<Item>(edit(external, changed));
      expect(await (await call(`/${ns}/${original.id}`)).text()).toBe(changed);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(1);

      const inline = await parse<Item>(edit(externalAgain, "small again"));
      expect(inline).toMatchObject({ id: original.id, text: "small again", name: "small again" });
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(0);
    });

    test("edits encrypted texts under a new revision and the same item key", async () => {
      const space = await openSealedSpace(`edit ${crypto.randomUUID()}`);
      const first = new TextEncoder().encode("secret one");
      const sealed = await space.sealItem(first, {
        kind: "text",
        title: "secret one",
        size: first.byteLength,
      });
      const original = await json<Item>(`/.e/${space.id}`, {
        method: "POST",
        headers: { "sealed-metadata": sealed.header, "write-key": space.writeKey },
        body: sealed.body,
      });
      const opened = await space.openItem(
        defined(original.metadata, "sealed metadata"),
        original.size,
      );
      const second = new TextEncoder().encode("secret two");
      const replacement = await opened.withContents(second, { title: "secret two" });
      const competing = await opened.withContents(second);
      expect(replacement.metadata.rev).toBe(competing.metadata.rev);
      expect(replacement.metadata.bodyId).not.toBe(competing.metadata.bodyId);
      expect(replacement.body).not.toEqual(competing.body);
      const competingOpened = await space.openItem(competing.header, competing.body.byteLength);
      expect(new TextDecoder().decode(await competingOpened.open(competing.body))).toBe(
        "secret two",
      );
      const response = await call(`/.e/${space.id}/${original.id}/e`, {
        method: "POST",
        headers: {
          "if-match": JSON.stringify(original.createdAt),
          "sealed-metadata": replacement.header,
          "write-key": space.writeKey,
        },
        body: replacement.body,
      });
      expect(response.status).toBe(200);
      const edited = (await response.json()) as Item;
      expect(edited).toMatchObject({ id: original.id, createdAt: original.createdAt });
      const reopened = await space.openItem(
        defined(edited.metadata, "edited metadata"),
        edited.size,
      );
      expect(reopened.keyText).toBe(opened.keyText);
      expect(reopened.metadata.rev).toBe(1);
      expect(reopened.metadata.bodyId).toBe(replacement.metadata.bodyId);
      const staleRename = await call(`/.e/${space.id}/${original.id}/n`, {
        method: "POST",
        headers: {
          "if-match": JSON.stringify(original.createdAt),
          "sealed-metadata": await opened.withMetadata({ title: "outdated title" }),
          "write-key": space.writeKey,
        },
      });
      expect(staleRename.status).toBe(412);
      expect(
        new TextDecoder().decode(
          await reopened.open(await (await call(`/.e/${space.id}/1`)).arrayBuffer()),
        ),
      ).toBe("secret two");
      expect(await storedFiles(`sealed/${space.id}/`)).toHaveLength(1);

      const stale = await call(`/.e/${space.id}/${original.id}/e`, {
        method: "POST",
        headers: {
          "if-match": JSON.stringify(original.createdAt),
          "sealed-metadata": replacement.header,
          "write-key": space.writeKey,
        },
        body: replacement.body,
      });
      expect(stale.status).toBe(412);
      expect(await storedFiles(`sealed/${space.id}/`)).toHaveLength(1);

      const other = await space.sealItem(second, {
        kind: "text",
        title: "wrong key",
        size: second.byteLength,
      });
      const wrongKey = await call(`/.e/${space.id}/${original.id}/e`, {
        method: "POST",
        headers: {
          "if-match": JSON.stringify(defined(edited.updatedAt, "the edit time")),
          "sealed-metadata": other.header,
          "write-key": space.writeKey,
        },
        body: other.body,
      });
      expect(wrongKey.status).toBe(400);
      expect(await storedFiles(`sealed/${space.id}/`)).toHaveLength(1);
    });

    test("lets one of several edits made at once to a version through", async () => {
      const ns = fresh();
      const item = await sendText(ns, "before").then((sent) => sent.json() as Promise<Item>);
      const edits = await Promise.all(
        Array.from({ length: 8 }, (_, index) =>
          call(`/${ns}/${item.id}/e`, {
            method: "POST",
            headers: {
              "content-type": "text/plain",
              "if-match": JSON.stringify(item.createdAt),
            },
            body: `edit ${index}`,
          }),
        ),
      );
      const texts = await Promise.all(edits.map((edit) => edit.text()));
      expect(edits.map(({ status }) => status).sort()).toEqual([200, ...Array(7).fill(412)]);
      const kept = JSON.parse(defined(texts[edits.findIndex(({ ok }) => ok)], "the edit")) as Item;
      expect((await json<Item[]>(`/${ns}.json`)).map(({ text }) => text)).toEqual([kept.text]);
    });

    test("finds items by position, ID or name", async () => {
      const ns = fresh();
      const upload = (name: string, body: string) =>
        json<FileItem>(`/${ns}`, {
          method: "POST",
          headers: { "content-type": "application/octet-stream", filename: name },
          body,
        });
      const report = await upload("report.pdf", "first pdf");
      await upload("data.json", "{}");
      await upload("data", "plain data");
      await sendText(ns, "a note");
      await call(`/${ns}/1/n`, { method: "POST", body: "my note" });

      expect(await (await call(`/${ns}/report.pdf`)).text()).toBe("first pdf");
      expect(await (await call(`/${ns}/${report.id}`)).text()).toBe("first pdf");
      expect(await (await call(`/${ns}/my%20note`)).text()).toBe("a note");
      // 0 is the oldest, wherever 1 is the newest.
      expect(await (await call(`/${ns}/1`)).text()).toBe("a note");
      expect(await (await call(`/${ns}/0`)).text()).toBe("first pdf");
      expect(await json<FileItem & { position: number }>(`/${ns}/0.json`)).toMatchObject({
        id: report.id,
        position: 4,
      });
      expect((await call(`/${ns}/report.pdf/d`)).headers.get("content-disposition")).toContain(
        "report.pdf",
      );
      // .json is the item's JSON, unless an item has exactly that name.
      expect(await json<FileItem & { position: number }>(`/${ns}/report.pdf.json`)).toMatchObject({
        id: report.id,
        position: 4,
      });
      expect(await (await call(`/${ns}/data.json`)).text()).toBe("{}");
      // The fixed paths always win, and the newest item of a name is the one found.
      expect(await json<Item[]>(`/${ns}.json`)).toHaveLength(4);
      await upload("report.pdf", "second pdf");
      expect(await (await call(`/${ns}/report.pdf`)).text()).toBe("second pdf");
      expect((await call(`/${ns}/report.pdf`, { method: "DELETE" })).status).toBe(200);
      expect(await (await call(`/${ns}/report.pdf`)).text()).toBe("first pdf");
      expect((await call(`/${ns}/missing.txt`)).status).toBe(404);
      expect((await call(`/${ns}/0`, { method: "DELETE" })).status).toBe(200);
      expect((await call(`/${ns}/${report.id}`)).status).toBe(404);
      expect(await (await call(`/${ns}/0`)).text()).toBe("{}");
      expect((await call(`/${fresh()}/0`)).status).toBe(404);
    });

    test("names texts by their start, and finds items by the start of a name", async () => {
      const ns = fresh();
      const long = `Shopping list for the weekend: ${"rice, beans, coffee, ".repeat(5)}`;
      const text = await await parse<Item & { name: string }>(sendText(ns, long));
      expect(text.name).toBe(
        "Shopping list for the weekend: rice, beans, coffee, rice, beans, coffee, rice",
      );
      expect(await (await call(`/${ns}/shopping`)).text()).toBe(long);
      const withEmoji = `${"a".repeat(79)}😀and more`;
      const emojiText = await await parse<Item & { name: string }>(sendText(ns, withEmoji));
      expect(emojiText.name).toBe(`${"a".repeat(79)}😀`);
      expect(await (await call(`/${ns}/${emojiText.id}`)).text()).toBe(withEmoji);
      await json(`/${ns}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream", filename: "Report 2024.pdf" },
        body: "pdf",
      });
      expect(await (await call(`/${ns}/report`)).text()).toBe("pdf");
      // A burn-after-reading text has no name: its start would give it away.
      const secret = await await parse<Item & { name?: string }>(
        sendText(ns, "secret words", { burn: "1" }),
      );
      expect(secret.name).toBeUndefined();
      expect((await call(`/${ns}/secret`)).status).toBe(404);
    });

    test("keeps namespaces apart", async () => {
      const [alpha, beta] = [fresh(), fresh()];
      await sendText(alpha, "one");
      await sendText(beta, "two");
      expect((await json<Item[]>(`/${alpha}.json`)).map((item) => item.text)).toEqual(["one"]);
      expect((await json<Item[]>(`/${beta}.json`)).map((item) => item.text)).toEqual(["two"]);
    });

    test("detects images by their bytes and stores other files as downloads", async () => {
      const ns = fresh();
      const image = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: {
          "content-type": "application/octet-stream",
          filename: encodeURIComponent("foto.svg"),
        },
        body: png,
      });
      expect(image).toMatchObject({ kind: "image", mime: "image/png", filename: "foto.png" });
      const preview = await call(`/${ns}/${image.id}`);
      expect(preview.headers.get("content-type")).toBe("image/png");
      expect(new Uint8Array(await preview.arrayBuffer())).toEqual(png);

      const file = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: {
          "content-type": "image/png",
          filename: encodeURIComponent("notas<script>.html"),
        },
        body: "not an image",
      });
      expect(file).toMatchObject({
        kind: "file",
        mime: "application/octet-stream",
        filename: "notas<script>.html",
      });
      expect((await call(`/${ns}/${file.id}`)).headers.get("content-type")).toBe(
        "application/octet-stream",
      );
      const download = await call(`/${ns}/${file.id}/d`);
      expect(download.headers.get("content-disposition")).toMatch(
        /^attachment; filename="notas-script-.html"/,
      );
      expect(download.headers.get("content-security-policy")).toContain("sandbox");
      // A short text, kept in the database rather than as a file: sandboxed all the same.
      const markup = await parse<Item>(sendText(ns, "<script>alert(1)</script>"));
      const shown = await call(`/${ns}/${markup.id}`);
      expect(shown.headers.get("content-type")).toBe("text/plain; charset=utf-8");
      expect(shown.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    });

    test("shows an SVG as an image, and never runs it", async () => {
      const ns = fresh();
      const drawing = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
      const image = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: {
          "content-type": "application/octet-stream",
          filename: encodeURIComponent("drawing.html"),
        },
        body: drawing,
      });
      expect(image).toMatchObject({
        kind: "image",
        mime: "image/svg+xml",
        filename: "drawing.svg",
      });
      for (const path of [`/${ns}/${image.id}`, `/${ns}/${image.id}/d`]) {
        const shown = await call(path);
        expect(shown.headers.get("content-type")).toBe("image/svg+xml");
        expect(shown.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
        expect(shown.headers.get("x-content-type-options")).toBe("nosniff");
        expect(await shown.text()).toBe(drawing);
        // It can hold links and forms: opened alone it downloads, never a page here.
        expect(shown.headers.get("content-disposition")).toMatch(
          /^attachment; filename="drawing.svg"/,
        );
      }
    });

    test("opens only inert contents in a tab: text, raster images, sound and video", async () => {
      const ns = fresh();
      const png = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
      });
      expect((await call(`/${ns}/${png.id}`)).headers.get("content-disposition")).toBe("inline");
      const pdf = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream", filename: "conta.pdf" },
        body: "%PDF-1.4\n%%EOF\n",
      });
      expect(pdf).toMatchObject({ kind: "file", mime: "application/pdf", filename: "conta.pdf" });
      const opened = await call(`/${ns}/${pdf.id}/c`);
      expect(opened.headers.get("content-disposition")).toBe("inline");
      expect(opened.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
      expect((await call(`/${ns}/${pdf.id}/d`)).headers.get("content-disposition")).toMatch(
        /^attachment/,
      );
      const unknown = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: { "content-type": "text/html", filename: "page.html" },
        body: "<form action=https://example.com><input name=password></form>",
      });
      expect((await call(`/${ns}/${unknown.id}`)).headers.get("content-disposition")).toMatch(
        /^attachment/,
      );
    });

    test("keeps the names files are given, and saves them safely on every system", async () => {
      const ns = fresh();
      const named = async (filename: string) => {
        const file = await json<FileItem>(`/${ns}`, {
          method: "POST",
          headers: {
            "content-type": "application/octet-stream",
            filename: encodeURIComponent(filename),
          },
          // Different contents each time, or the same item would come back.
          body: filename,
        });
        const saved = (await call(`/${ns}/${file.id}/d`)).headers.get("content-disposition") ?? "";
        return [file.filename, decodeURIComponent(saved.split("UTF-8''")[1] ?? "")];
      };
      expect(await named("../../etc/passwd")).toEqual(["etc-passwd", "etc-passwd"]);
      expect(await named("CON.txt")).toEqual(["CON.txt", "_CON.txt"]);
      expect(await named("-rf.sh")).toEqual(["-rf.sh", "_-rf.sh"]);
      expect(await named('a:b*c?"d<e>f|g.txt')).toEqual([
        'a:b*c?"d<e>f|g.txt',
        "a-b-c-d-e-f-g.txt",
      ]);
      expect(await named("\u0000\u0007.hidden")).toEqual([".hidden", "file.hidden"]);
      expect(await named("foto (1) 😀.txt")).toEqual(["foto (1) 😀.txt", "foto (1) 😀.txt"]);
      // It is found by its name, whatever it has.
      expect(await (await call(`/${ns}/${encodeURIComponent("a:b*c?")}`)).text()).toContain("a:b");
    });

    test("reads a name once, and one told over the address's", async () => {
      const ns = fresh();
      const put = (name: string, headers: Record<string, string> = {}) =>
        json<FileItem>(`/${ns}/${name}`, { method: "PUT", headers, body: `${name} ${headers}` });
      // A file really named "50%25.txt".
      expect((await put("50%2525.txt")).filename).toBe("50%25.txt");
      expect((await put("100%25.txt")).filename).toBe("100%.txt");
      expect((await put("a.txt", { filename: "b%20c.txt" })).filename).toBe("b c.txt");
      expect((await put("d.txt", { filename: "100% caf%C3%A9.txt" })).filename).toBe(
        "100% café.txt",
      );
    });

    test("cuts the Markdown to the newest too", async () => {
      const ns = fresh();
      for (const text of ["first", "second"]) await sendText(ns, text);
      const cut = await (await call(`/${ns}.md?limit=1`)).text();
      expect(cut).toContain("second");
      expect(cut).not.toContain("first");
      expect((await call(`/${ns}.md?limit=0`)).status).toBe(400);
    });

    test("names downloads for every client, accents included", async () => {
      const ns = fresh();
      const file = await json<FileItem>(`/${ns}`, {
        method: "POST",
        headers: {
          "content-type": "application/octet-stream",
          filename: encodeURIComponent("relatório ação.pdf"),
        },
        body: "pdf",
      });
      const disposition = (await call(`/${ns}/${file.id}/d`)).headers.get("content-disposition");
      // curl -J and older clients read filename; browsers prefer filename*.
      expect(disposition).toBe(
        `attachment; filename="relatorio acao.pdf"; filename*=UTF-8''relat%C3%B3rio%20a%C3%A7%C3%A3o.pdf`,
      );
    });

    test("keeps the newest items and deletes evicted files from R2", async () => {
      const ns = fresh();
      const { maxItems } = config;
      const first = await json<Item>(`/${ns}`, { method: "POST", body: png });
      for (let index = 0; index < maxItems; index += 1) await sendText(ns, `item ${index}`);

      const items = await json<Item[]>(`/${ns}.json`);
      expect(items).toHaveLength(maxItems);
      expect(items.some((item) => item.id === first.id)).toBe(false);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(0);
    });

    test("deletes a specific item and its file", async () => {
      const ns = fresh();
      const image = await json<FileItem>(`/${ns}`, { method: "POST", body: png });
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(1);
      expect((await call(`/${ns}/${image.id}`, { method: "DELETE" })).status).toBe(200);
      expect(await json<Item[]>(`/${ns}.json`)).toEqual([]);
      expect(await storedFiles(`plain/${ns}/`)).toHaveLength(0);
    });

    test("rejects invalid names", async () => {
      for (const path of [
        "/.nothing",
        "/notes.nothing",
        "/.e/zz.json",
        "/Upper",
        "/Upper.json",
        "/-x.json",
        `/${fresh()}/not-an-id`,
      ]) {
        expect((await call(path)).status).toBe(404);
      }
    });
  });
};
