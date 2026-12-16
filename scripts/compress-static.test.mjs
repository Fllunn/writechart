import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { compressStatic, MANIFEST } from "./compress-static.mjs";

const text = "function flowchart() { return 'блок-схема'; }\n".repeat(200);

let dist;

beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), "compress-static-"));
  mkdirSync(join(dist, "assets"));
});

afterEach(() => {
  rmSync(dist, { recursive: true, force: true });
});

const put = (path, content) => writeFileSync(join(dist, path), content);
const read = (path) => readFileSync(join(dist, path));
const files = (dir = "assets") => readdirSync(join(dist, dir)).toSorted();

/** All files under dist with their bytes, for comparing two runs. */
function snapshot() {
  return readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .toSorted()
    .map((path) => [path, readFileSync(path).toString("base64")]);
}

describe("compressStatic", () => {
  it.each(["index-a1.js", "chunk.mjs", "index.css", "grammar.wasm", "logo.svg", "data.json"])(
    "writes .gz and .br next to %s that unpack to the original bytes",
    (name) => {
      put(`assets/${name}`, text);
      compressStatic(dist);
      expect(gunzipSync(read(`assets/${name}.gz`)).toString()).toBe(text);
      expect(brotliDecompressSync(read(`assets/${name}.br`)).toString()).toBe(text);
    },
  );

  it("compresses index.html and .txt files outside assets/", () => {
    put("index.html", `<html>${text}</html>`);
    put("robots.txt", text);
    compressStatic(dist);
    expect(gunzipSync(read("index.html.gz")).toString()).toBe(`<html>${text}</html>`);
    expect(brotliDecompressSync(read("robots.txt.br")).toString()).toBe(text);
  });

  it("writes gzip without a file name and with zero time", () => {
    put("assets/index.js", text);
    compressStatic(dist);
    const header = read("assets/index.js.gz");
    expect(header[3] & 0x08, "FNAME flag").toBe(0);
    expect(header.readUInt32LE(4), "MTIME").toBe(0);
  });

  it("skips fonts, images and unknown extensions", () => {
    for (const name of ["font.woff2", "font.woff", "image.png", "notes.unknown"]) {
      put(`assets/${name}`, text);
    }
    compressStatic(dist);
    expect(files()).toEqual(["font.woff", "font.woff2", "image.png", "notes.unknown"]);
  });

  it("does not write a compressed copy that is not smaller than the original", () => {
    put("assets/tiny.js", "1");
    compressStatic(dist);
    expect(files()).toEqual(["tiny.js"]);
  });

  it("gives the same bytes on a second run and does not compress .gz or .br again", () => {
    put("index.html", `<html>${text}</html>`);
    put("assets/index.js", text);
    put("assets/font.woff2", text);
    compressStatic(dist);
    const first = snapshot();
    compressStatic(dist);
    expect(snapshot()).toEqual(first);
    expect(files()).not.toContain("index.js.gz.gz");
    expect(files()).not.toContain("index.js.br.gz");
  });

  it("lists every file of assets/ with .gz and .br in a sorted manifest", () => {
    put("index.html", `<html>${text}</html>`);
    put("assets/z.js", text);
    put("assets/a.css", text);
    put("assets/font.woff2", text);
    compressStatic(dist);
    expect(read(MANIFEST).toString()).toBe(
      ["a.css", "a.css.br", "a.css.gz", "font.woff2", "z.js", "z.js.br", "z.js.gz", ""].join("\n"),
    );
    expect(files(".")).not.toContain(`${MANIFEST}.gz`);
  });

  it("fails on a folder without assets/", () => {
    rmSync(join(dist, "assets"), { recursive: true });
    expect(() => compressStatic(dist)).toThrow("assets");
  });
});
