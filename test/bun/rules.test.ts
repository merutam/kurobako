// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Rules kept in two places: the server's and the clients'.
import { describe, expect, test } from "bun:test";
import { createCipheriv, createHash, hkdfSync, pbkdf2Sync } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import {
  bodyKey,
  TEXT_PREVIEW_CHARS as CLI_TEXT_PREVIEW_CHARS,
  chosenTextName,
  detectMedia as cliDetectMedia,
  defaultTextName as clientDefaultName,
  formatBytes as cliFormatBytes,
  contentSize,
  fileMetadata,
  PROTOCOL as K_PROTOCOL,
  VERSION as K_VERSION,
  normalizeSecretName as kNormalizeSecretName,
  secretNameProblem as kSecretNameProblem,
  openSealedSpace,
  openSegments,
  openSharedItem,
  renamedFile,
  safeName,
  textDownloadName,
} from "../../public/k.mjs";
import { SECURITY_HEADERS } from "../../src/app";
import { FIXED_FILES, ICON_FILES, stylesOf, TEXT_STYLES } from "../../src/assets";
import { loadConfig } from "../../src/config";
import { detectMedia } from "../../src/domain/media";
import {
  defaultTextName,
  normalizeSecretName,
  SEALED_NAME_MAX_LENGTH,
  type StoredItem,
  secretNameProblem,
  TEXT_PREVIEW_CHARS,
} from "../../src/domain/model";
import {
  chosenFileName,
  chosenMediaName,
  savedFileName,
  chosenTextName as serverChosenName,
} from "../../src/domain/names";
import { renamedItem } from "../../src/domain/namespace/queue";
import { PROTOCOL_VERSION } from "../../src/domain/routing";
import { bundle } from "../../src/web/client/build";
import { formatBytes as pageFormatBytes } from "../../src/web/client/lib/common.js";
import { defined } from "../support";
import { useDefaultServer } from "./harness";

useDefaultServer();

describe("rules kept in two places", () => {
  test("default text names", () => {
    const texts = [
      "short",
      "  spaced\n\tout  text ",
      `Shopping list for the weekend: ${"rice, beans, coffee, ".repeat(5)}`,
      "x".repeat(200),
      `${"word ".repeat(15)}end, and more punctuation!?`,
      "Ação, café e pão: uma lista com acentos que passa bem dos oitenta caracteres sim",
      `${"a".repeat(79)}😀and more`,
      "😀".repeat(81),
      "one\uFEFFtwo",
      "one\u0085two",
      // Cut right after a dash: en, em and the plain hyphen all go.
      ...["\u2013", "\u2014", "-"].map((dash) => `${"a".repeat(70)} b ${dash} ${"c".repeat(20)}`),
    ];
    for (const text of texts) expect(clientDefaultName(text)).toBe(defaultTextName(text));
    for (const dash of ["\u2013", "\u2014", "-"]) {
      expect(defaultTextName(`${"a".repeat(70)} b ${dash} ${"c".repeat(20)}`)).toBe(
        `${"a".repeat(70)} b`,
      );
    }
    expect(defaultTextName(`${"a".repeat(79)}😀and more`)).toBe(`${"a".repeat(79)}😀`);
    expect(defaultTextName("😀".repeat(81))).toBe("😀".repeat(80));
    expect(defaultTextName("What is this?")).toBe("What is this?");
    expect(defaultTextName("one\uFEFFtwo")).toBe("one two");
    expect(defaultTextName("one\u0085two")).toBe("one\u0085two");
  });

  test("secret names", () => {
    // Another key for the same name would open another, empty box.
    const names = [
      "",
      "   ",
      " a secret ",
      "cafe\u0301",
      "\uFEFFname\u0085",
      "a.b",
      "a/b",
      "ação 😀",
    ];
    for (const length of [0, 1]) names.push("x".repeat(SEALED_NAME_MAX_LENGTH + length));
    for (const name of names) {
      const normalized = normalizeSecretName(name);
      expect(normalized).toBe(kNormalizeSecretName(name));
      expect(secretNameProblem(normalized, SEALED_NAME_MAX_LENGTH)).toBe(
        kSecretNameProblem(normalized, SEALED_NAME_MAX_LENGTH),
      );
    }
    expect(normalizeSecretName(" cafe\u0301 ")).toBe("caf\u00e9");
    expect(secretNameProblem("a secret", SEALED_NAME_MAX_LENGTH)).toBeNull();
    for (const wrong of ["", "a.b", "a/b", "x".repeat(SEALED_NAME_MAX_LENGTH + 1)]) {
      expect(secretNameProblem(wrong, SEALED_NAME_MAX_LENGTH), wrong).toBeString();
    }
  });

  test("safe file names", () => {
    const names = [
      "photo.jpg",
      "../../etc/passwd",
      "CON.txt",
      "-rf.sh",
      'a:b*c?"d<e>f|g.txt',
      "\u0000\u0007.hidden",
      "relatório ação.pdf",
      "   ",
      `${"long".repeat(40)}.tar`,
      "archive.tar.gz",
      "no-extension",
      "foto (1) & cia, 100% [ok]+'x'!.png",
      ".bashrc",
      "...",
      "con.tar.gz",
      "a\\\\b/ c.txt",
      "e\u0301 \u202egnp.exe",
      "\ud800x.txt",
      `${"語".repeat(250)}.txt`,
      `${"😀 ".repeat(150)}.tar`,
    ];
    for (const name of names) {
      const saved = savedFileName(name);
      expect(safeName(name, "file"), name).toBe(saved);
      // Saved again, or sent back from a backup, it is the same.
      expect(savedFileName(saved)).toBe(saved);
      expect(chosenFileName(chosenFileName(name))).toBe(chosenFileName(name));
      expect(saved).not.toMatch(/[<>:"/\\|?*\p{Cc}\p{Cs}\u202e]|^[.-]|[. ]$/u);
      expect(Buffer.byteLength(saved)).toBeLessThan(230);
    }
    for (const [name, chosen, saved] of [
      ["trip: 2026/7?.pdf", "trip: 2026-7?.pdf", "trip- 2026-7-.pdf"],
      ["foto (1) & cia, 100%.png", "foto (1) & cia, 100%.png", "foto (1) & cia, 100%.png"],
      ["../../etc/passwd", "etc-passwd", "etc-passwd"],
      ["CON.txt", "CON.txt", "_CON.txt"],
      ["-rf.sh", "-rf.sh", "_-rf.sh"],
      [".bashrc", ".bashrc", "file.bashrc"],
      // It would read as "exe.png".
      ["\u202egnp.exe", "gnp.exe", "gnp.exe"],
      ["   ", "file", "file"],
    ] as const) {
      expect(chosenFileName(name)).toBe(chosen);
      expect(savedFileName(name)).toBe(saved);
    }
    expect([...chosenFileName(`${"語".repeat(250)}.txt`)]).toHaveLength(200);
    for (const [name, chosen] of [
      ["holiday.jpg", "holiday.png"],
      ["Dr. Silva", "Dr. Silva.png"],
      ["12.05", "12.05.png"],
      ["v1.2.png", "v1.2.png"],
      [".png", "image.png"],
    ] as const) {
      expect(chosenMediaName(name, "png")).toBe(chosen);
      expect(chosenMediaName(chosen, "png")).toBe(chosen);
    }
    for (const [filename, mime, kind] of [
      ["photo.png", "image/png", "image"],
      ["clip.mp4", "video/mp4", "file"],
      ["song.mp3", "audio/mpeg", "file"],
      ["data.bin", "application/octet-stream", "file"],
    ] as const) {
      const item = { id: "abcdef", kind, mime, filename, object: "o", size: 1 } as StoredItem;
      for (const name of [...names, "trip: 2026/7", "a\\b.txt", "v1.2", "/"].filter((n) =>
        n.trim(),
      )) {
        expect(renamedFile(name, { filename, mime }), `${filename}, ${name}`).toBe(
          (renamedItem(item, { name }) as { filename: string }).filename,
        );
      }
    }
    expect(renamedFile("trip: 2026/7", { filename: "photo.png", mime: "image/png" })).toBe(
      "trip: 2026-7.png",
    );
    for (const name of [...names, "Nota: a/b?", " a\n b\u0007 ", "😀".repeat(201), ""]) {
      expect(chosenTextName(name)).toBe(serverChosenName(name));
    }
    expect(chosenTextName(" Nota:  a/b? ")).toBe("Nota: a-b?");
    expect(chosenTextName("😀".repeat(201))).toBe("😀".repeat(200));
    expect(textDownloadName("answer.js", "abc")).toBe("answer.js");
    expect(textDownloadName("old title", "abc")).toBe("old title.txt");
    expect(textDownloadName("", "abc")).toBe("text-abc.txt");
  });

  test("bundles each page's code with every chunk it imports", async () => {
    const { manifest, files } = await bundle();
    const client = join(import.meta.dir, "..", "..", "src", "web", "client");
    const scripts = (folder: string) =>
      readdirSync(join(client, folder))
        .filter((name) => name.endsWith(".js"))
        .map((name) => name.slice(0, -3));
    expect(Object.keys(manifest.files).sort()).toEqual(
      [
        ...scripts("pages"),
        ...scripts("head"),
        ...["box", "home", "share", "shared-item"].flatMap((name) => [name, stylesOf(name)]),
        TEXT_STYLES,
      ].sort(),
    );
    for (const [name, built] of Object.entries(manifest.files)) {
      expect(files.has(built.file), name).toBe(true);
      for (const chunk of built.preload) expect(files.has(chunk), chunk).toBe(true);
      // A classic script runs as it is: no import or export left in it.
      if (built.kind === "classic") {
        const code = new TextDecoder().decode(defined(files.get(built.file), name).body);
        expect(code).not.toMatch(/^import|\bexport\s*[{*]/m);
      }
      // k.mjs's command line is no page's (KUROBAKO_PAGE leaves it out).
      if (built.kind === "module") {
        const code = new TextDecoder().decode(defined(files.get(built.file), name).body);
        expect(code, name).not.toContain("Usage: node k.mjs");
        expect(code, name).not.toContain('import("node:');
      }
    }
    // The home page encrypts nothing: that code comes with the box (app/here.tsx).
    const encrypts = (name: string) => {
      const { file, preload } = defined(manifest.files[name], name);
      return [file, ...preload].some((script) =>
        new TextDecoder().decode(defined(files.get(script), script).body).includes("PBKDF2"),
      );
    };
    expect(encrypts("box")).toBe(true);
    expect(encrypts("home")).toBe(false);
    // public/ holds only what is served as it is.
    expect(readdirSync(join(import.meta.dir, "..", "..", "public")).sort()).toEqual(
      [...FIXED_FILES, ...ICON_FILES, "_headers"].sort(),
    );
  });

  test("pages Cloudflare serves without the Worker get the Worker's security headers", async () => {
    const headers = await Bun.file(join(import.meta.dir, "..", "..", "public", "_headers")).text();
    const block = /^\/\.\*\n((?: {2}.+\n?)+)/m.exec(headers)?.[1] ?? "";
    const parsed = Object.fromEntries(
      block
        .trim()
        .split("\n")
        .map((line) =>
          line
            .trim()
            .split(/: (.*)/s)
            .slice(0, 2),
        ),
    );
    expect(parsed).toEqual(SECURITY_HEADERS);
  });

  test("the send limit Cloudflare enforces is the one clients are told", async () => {
    const wrangler = await Bun.file(join(import.meta.dir, "..", "..", "wrangler.jsonc")).text();
    const told = /"SENDS_PER_MINUTE":\s*"(\d+)"/.exec(wrangler)?.[1];
    const limiter =
      /"UPLOAD_LIMITER"[^}]*"simple":\s*\{\s*"limit":\s*(\d+),\s*"period":\s*(\d+)/.exec(wrangler);
    expect(limiter?.[2]).toBe("60");
    expect(told).toBe(limiter?.[1]);
  });

  test("compose passes every setting on to the server", async () => {
    const root = join(import.meta.dir, "..", "..");
    const read = (path: string) => Bun.file(join(root, path)).text();
    const names = (text: string, pattern: RegExp) =>
      new Set([...text.matchAll(pattern)].map((match) => match[1] as string));
    const read_ = [
      ...names(await read("src/config.ts"), /(?:integer|flag)\(\s*vars,\s*"([A-Z0-9_]+)"/g),
      ...names(await read("src/config.ts"), /vars\.([A-Z0-9_]+)/g),
      ...names(
        await read("src/infrastructure/bun/server.ts"),
        /(?:env\.|positiveInteger\(|required\()"?([A-Z0-9_]+)/g,
      ),
    ];
    const passed = names(await read("compose.yaml"), /^ {6}([A-Z0-9_]+):/gm);
    // Set inside the container by the Containerfile.
    const internal = new Set(["CLIENT_DIR", "DATA_DIR", "HOST", "PORT"]);
    const missing = [...new Set(read_)].filter((name) => !passed.has(name) && !internal.has(name));
    expect(missing).toEqual([]);
  });

  test("the miss limit Cloudflare enforces is the one configured", async () => {
    const wrangler = await Bun.file(join(import.meta.dir, "..", "..", "wrangler.jsonc")).text();
    const told = /"MISSES_PER_MINUTE":\s*"(\d+)"/.exec(wrangler)?.[1];
    const limiter =
      /"MISS_LIMITER"[^}]*"simple":\s*\{\s*"limit":\s*(\d+),\s*"period":\s*(\d+)/.exec(wrangler);
    expect(limiter?.[2]).toBe("60");
    expect(told).toBe(limiter?.[1]);
    expect(told).toBe(String(loadConfig({}).missesPerMinute));
  });

  test("the protocol page's test vectors: computed here, and opened by k.mjs", async () => {
    const page = await Bun.file(
      join(import.meta.dir, "..", "..", "src", "web", "server", "documents", "protocol.md"),
    ).text();
    const vector = (name: string) =>
      defined(
        new RegExp(`^\\| ${name} \\| \`([^\`]*)\` \\|`, "m").exec(page)?.[1],
        `the ${name} vector`,
      );
    // Whitespace JavaScript trims (U+3000, U+FEFF) and keeps (U+0085), a
    // decomposed ば, half-width ﾑｹﾞﾝ and ZWJ emoji must all give the same key.
    const typed = "\u3000\uFEFF Koma never leaves くろは\u3099こ 🐈\u200D⬛📦 ﾑｹﾞﾝ♾\uFE0F\u0085 \t";
    const name = Buffer.from(vector("Name"), "hex");
    expect(name.toString("utf8")).toBe(typed.normalize("NFC").trim());
    expect(typed.normalize("NFC").trim().length).toBe(37);

    const secret = pbkdf2Sync(name, "kurobako/v4", 600_000, 32, "sha256");
    expect(secret.toString("hex")).toBe(vector("K"));
    const derive = (info: string) =>
      Buffer.from(hkdfSync("sha256", secret, Buffer.alloc(0), info, 16));
    const writeKey = derive("kurobako/v4/write");
    const id = createHash("sha256").update(writeKey.toString("base64url")).digest().subarray(0, 16);
    const namespaceKey = derive("kurobako/v4/namespace");
    expect(id.toString("base64url")).toBe(vector("Namespace ID"));
    expect(namespaceKey.toString("hex")).toBe(vector("Namespace key"));
    expect(writeKey.toString("base64url")).toBe(vector("Write key"));

    const seal = (key: Uint8Array, ivStart: number, label: string, plain: Uint8Array) => {
      const iv = Uint8Array.from({ length: 12 }, (_, index) => ivStart + index);
      const cipher = createCipheriv("aes-128-gcm", key, iv);
      cipher.setAAD(Buffer.from(label));
      return Buffer.concat([
        iv,
        cipher.update(plain),
        cipher.final(),
        cipher.getAuthTag(),
      ]).toString("base64url");
    };
    const itemKey = Buffer.from(vector("Item key"), "hex");
    expect(itemKey.toString("base64url")).toBe(vector("Item key in a link"));
    // AES-KW (RFC 3394), through Web Crypto: Bun's node:crypto has no key wrap.
    const kek = await crypto.subtle.importKey("raw", namespaceKey, "AES-KW", false, ["wrapKey"]);
    const plainKey = await crypto.subtle.importKey("raw", itemKey, "AES-GCM", true, ["encrypt"]);
    const wrapped = await crypto.subtle.wrapKey("raw", plainKey, kek, "AES-KW");
    expect(Buffer.from(wrapped).toString("base64url")).toBe(vector("Wrapped item key"));
    expect(seal(itemKey, 0x20, "kurobako/v4/metadata", Buffer.from(vector("Metadata")))).toBe(
      vector("Sealed metadata"),
    );
    const sealBody = (key: Buffer, contents: Uint8Array) => {
      const count = Math.ceil(contents.length / 65_536);
      return Buffer.concat(
        Array.from({ length: count }, (_, index) => {
          const nonce = Buffer.alloc(12);
          nonce.writeUIntBE(index, 5, 6);
          nonce[11] = index === count - 1 ? 1 : 0;
          const cipher = createCipheriv("aes-128-gcm", key, nonce);
          const piece = contents.subarray(index * 65_536, (index + 1) * 65_536);
          return Buffer.concat([cipher.update(piece), cipher.final(), cipher.getAuthTag()]);
        }),
      );
    };
    const bodyKeyBytes = Buffer.from(
      hkdfSync("sha256", itemKey, Buffer.alloc(0), "kurobako/v4/body/0", 16),
    );
    expect(bodyKeyBytes.toString("hex")).toBe(vector("Body key"));
    expect(sealBody(bodyKeyBytes, Buffer.from("hello")).toString("base64url")).toBe(vector("Body"));
    const replacementId = vector("Replacement body ID");
    expect(Buffer.from(replacementId, "base64url")).toEqual(Buffer.alloc(16, 1));
    expect(
      seal(itemKey, 0x20, "kurobako/v4/metadata", Buffer.from(vector("Replacement metadata"))),
    ).toBe(vector("Sealed replacement metadata"));
    const replacementKey = Buffer.from(
      hkdfSync("sha256", itemKey, Buffer.alloc(0), `kurobako/v4/body/1/${replacementId}`, 16),
    );
    expect(replacementKey.toString("hex")).toBe(vector("Replacement body key"));
    expect(sealBody(replacementKey, Buffer.from("edited")).toString("base64url")).toBe(
      vector("Replacement body"),
    );
    const long = Uint8Array.from({ length: 70_000 }, (_, index) => index % 251);
    const longBody = sealBody(bodyKeyBytes, long);
    expect(longBody.byteLength).toBe(70_032);
    expect(createHash("sha256").update(longBody).digest("hex")).toBe(vector("Long body's SHA-256"));

    // k.mjs agrees: the same ID, and it opens what the page shows.
    const space = await openSealedSpace(typed);
    expect(space.id).toBe(vector("Namespace ID"));
    expect(space.writeKey).toBe(vector("Write key"));
    const header = `${vector("Wrapped item key")}.${vector("Sealed metadata")}`;
    const sealedSize = Buffer.from(vector("Body"), "base64url").byteLength;
    expect(sealedSize).toBe(21);
    const item = await space.openItem(header, sealedSize);
    expect(item.keyText).toBe(vector("Item key in a link"));
    expect(item.metadata).toEqual({ kind: "text", title: "hello", size: 5, rev: 0 });
    const opened = await openSharedItem(vector("Item key in a link"), header, sealedSize);
    const body = await opened.open(Buffer.from(vector("Body"), "base64url"));
    expect(new TextDecoder().decode(body)).toBe("hello");
    expect(contentSize(70_032)).toBe(70_000);
    expect(new Uint8Array(await opened.open(longBody))).toEqual(long);
    // A part opens on its own, as a Range request brings it: here the second segment.
    const key = await bodyKey(itemKey, 0);
    expect(new Uint8Array(await openSegments(key, longBody.subarray(65_552), 1, true))).toEqual(
      long.subarray(65_536),
    );
    // A body cut short, or a segment put elsewhere, does not open.
    await expect(opened.open(longBody.subarray(0, 65_552))).rejects.toThrow();
    await expect(openSegments(key, longBody.subarray(65_552), 0, true)).rejects.toThrow();
    await expect(opened.open(new Uint8Array())).rejects.toThrow();
    await expect(openSegments(key, longBody.subarray(0, 20), 0, false)).rejects.toThrow();
    const replacementKeyJs = await bodyKey(itemKey, 1, replacementId);
    expect(
      new TextDecoder().decode(
        await openSegments(replacementKeyJs, Buffer.from(vector("Replacement body"), "base64url")),
      ),
    ).toBe("edited");
    const replaced = await space.openItem(
      `${vector("Wrapped item key")}.${vector("Sealed replacement metadata")}`,
      Buffer.from(vector("Replacement body"), "base64url").byteLength,
    );
    expect(replaced.metadata).toEqual({
      kind: "text",
      title: "edited",
      size: 6,
      rev: 1,
      bodyId: replacementId,
    });
    expect(
      new TextDecoder().decode(
        await replaced.open(Buffer.from(vector("Replacement body"), "base64url")),
      ),
    ).toBe("edited");
    await expect(bodyKey(itemKey, 1)).rejects.toThrow();
    await expect(bodyKey(itemKey, 0, replacementId)).rejects.toThrow();
    const missingBodyId = seal(itemKey, 0x20, "kurobako/v4/metadata", Buffer.from('{"rev":1}'));
    await expect(
      space.openItem(`${vector("Wrapped item key")}.${missingBodyId}`, 22),
    ).rejects.toThrow();

    // Not even contents that read as metadata, which would otherwise pass.
    const lookalike = Buffer.from(JSON.stringify({ filename: "x.exe" }));
    const asMetadata = seal(itemKey, 0x40, "kurobako/v4/metadata", lookalike);
    expect(
      (await space.openItem(`${vector("Wrapped item key")}.${asMetadata}`, 48)).metadata,
    ).toMatchObject({
      kind: "file",
      filename: "x.exe",
    });
    const asBody = sealBody(bodyKeyBytes, lookalike).toString("base64url");
    await expect(space.openItem(`${vector("Wrapped item key")}.${asBody}`, 48)).rejects.toThrow();
    await expect(
      opened.open(Buffer.from(vector("Sealed metadata"), "base64url")),
    ).rejects.toThrow();
  });

  test("file types and names: k.mjs describes files as the server does", () => {
    const head = (...bytes: number[]) => new Uint8Array([...bytes, ...new Array(12).fill(0)]);
    const ascii = (text: string) => [...text].map((character) => character.charCodeAt(0));
    const svg = (text: string) => new TextEncoder().encode(text);
    const samples = [
      head(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
      head(0xff, 0xd8, 0xff, 0xe0),
      head(...ascii("GIF89a")),
      head(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP")),
      head(0, 0, 0, 0x1c, ...ascii("ftypavif")),
      head(0, 0, 0, 0x1c, ...ascii("ftypheic")),
      head(0, 0, 0, 0x1c, ...ascii("ftypisom")),
      head(0, 0, 0, 0x1c, ...ascii("ftypmp42")),
      head(0, 0, 0, 0x14, ...ascii("ftypqt  ")),
      head(0, 0, 0, 0x1c, ...ascii("ftypM4A ")),
      head(0, 0, 0, 0x1c, ...ascii("ftyp3gp4")),
      head(...ascii("%PDF-1.7")),
      // Matroska and WebM: the EBML header, its DocType inside.
      head(
        0x1a,
        0x45,
        0xdf,
        0xa3,
        0x9f,
        0x42,
        0x86,
        0x81,
        0x01,
        0x42,
        0x82,
        0x88,
        ...ascii("matroska"),
      ),
      head(
        0x1a,
        0x45,
        0xdf,
        0xa3,
        0x9f,
        0x42,
        0x86,
        0x81,
        0x01,
        0x42,
        0x82,
        0x84,
        ...ascii("webm"),
      ),
      head(0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84, ...ascii("nope")),
      head(...ascii("ID3"), 4, 0, 0),
      head(...ascii("fLaC")),
      head(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVE")),
      head(...ascii("%PDF-1.7")),
      new Uint8Array([0x89, 0x50]),
      svg('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      svg(
        '\uFEFF<?xml version="1.0"?>\n<!-- by hand -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg\tviewBox="0 0 1 1">',
      ),
      // Entities are no image's business.
      svg('<!DOCTYPE svg [<!ENTITY a "b">]><svg>'),
      svg("<html><svg>"),
      svg("<svgs>"),
      // Past the first 1024 bytes, nothing is looked at.
      svg(`<!-- ${"x".repeat(1100)} --><svg>`),
    ];
    const kinds = samples.map((bytes) => detectMedia(bytes)?.extension ?? null);
    expect(kinds).toEqual([
      "png",
      "jpg",
      "gif",
      "webp",
      "avif",
      "heic",
      "mp4",
      "mp4",
      "mov",
      "m4a",
      null,
      "pdf",
      "mkv",
      "webm",
      null,
      "mp3",
      "flac",
      "wav",
      "pdf",
      null,
      "svg",
      "svg",
      null,
      null,
      null,
      null,
    ]);
    for (const bytes of samples) {
      for (const name of [
        "Voice 1.m4a",
        "photo.jpeg",
        "Report 2024.pdf",
        "",
        "-rf",
        "a/b/c.tar.gz",
        "noext",
      ]) {
        const server = detectMedia(bytes, name);
        expect(cliDetectMedia(bytes, name)).toEqual(server);
        const expected = server
          ? chosenMediaName(name || "file", server.extension, server.kind)
          : chosenFileName(name || "file");
        expect(fileMetadata(bytes, name)).toMatchObject({
          filename: expected,
          mime: server?.mime ?? "application/octet-stream",
        });
      }
    }
    // A phone's recording, which only its name tells from a video.
    for (const brand of ["isom", "mp42", "dash", "3gp4"]) {
      const bytes = head(0, 0, 0, 0x1c, ...ascii(`ftyp${brand}`));
      expect(detectMedia(bytes, "Voice 1.M4A")?.mime).toBe("audio/mp4");
    }
    expect(CLI_TEXT_PREVIEW_CHARS).toBe(TEXT_PREVIEW_CHARS);
  });

  test("k.mjs opens with an index of its sections, as they are", async () => {
    const source = await Bun.file(join(import.meta.dir, "..", "..", "src/sdk/k.mjs")).text();
    const found = (line: RegExp) => Array.from(source.matchAll(line), ([, at, name]) => [at, name]);
    const sections = found(/^\/\/ SECTION (\d+) - (.+)$/gm);
    expect(sections.length).toBeGreaterThan(0);
    expect(found(/^\/\/ {3}(\d\d) {2}(.+)$/gm)).toEqual(sections);
  });

  test("the protocol's version: k.mjs speaks the server's", () => {
    expect(K_PROTOCOL).toBe(PROTOCOL_VERSION);
  });

  test("versions: k.mjs says which server version it comes from", async () => {
    const pkg = (await Bun.file(join(import.meta.dir, "..", "..", "package.json")).json()) as {
      version: string;
    };
    expect(K_VERSION).toBe(pkg.version);
  });

  test("byte sizes", () => {
    for (const bytes of [
      0, 1, 999, 1000, 1500, 9999, 10_000, 999_999, 1_000_000, 123_456_789, 5e9,
    ]) {
      expect(cliFormatBytes(bytes)).toBe(pageFormatBytes(bytes));
    }
  });
});
