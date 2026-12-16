// Pre-compression of the built frontend for deployment (ADR-0025): .gz and .br next to text files,
// and assets.txt with the file names of assets/. Usage: node scripts/compress-static.mjs <dist>
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

/** Release file with the sorted names of all files in assets/, compressed copies included. */
export const MANIFEST = "assets.txt";

// Fonts and images are compressed already; anything not listed here is left as is.
const COMPRESSIBLE = new Set([".js", ".mjs", ".css", ".html", ".wasm", ".svg", ".json", ".txt"]);

/** Relative paths of all files under `dir`, with `/` as the separator, sorted. */
function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .toSorted();
}

/** Gzip at level 9; zlib writes no file name and a zero time, so equal input gives equal bytes. */
function gzip(bytes) {
  return gzipSync(bytes, { level: 9 });
}

function brotli(bytes) {
  return brotliCompressSync(bytes, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
    },
  });
}

/** Writes `<path>.gz` and `<path>.br`, each only when it is smaller than the original. */
function compressFile(path) {
  const bytes = readFileSync(path);
  for (const [suffix, compress] of [
    [".gz", gzip],
    [".br", brotli],
  ]) {
    const packed = compress(bytes);
    if (packed.length < bytes.length) writeFileSync(path + suffix, packed);
  }
}

/**
 * Compresses text files under `dist` and writes the assets/ list to `dist/assets.txt`.
 * Running it again on the same folder gives the same bytes.
 *
 * @param {string} dist built frontend: index.html and assets/
 */
export function compressStatic(dist) {
  const assets = join(dist, "assets");
  if (!existsSync(assets)) throw new Error(`No assets folder in ${dist}`);
  for (const file of listFiles(dist)) {
    if (file !== MANIFEST && COMPRESSIBLE.has(extname(file))) compressFile(join(dist, file));
  }
  writeFileSync(
    join(dist, MANIFEST),
    listFiles(assets)
      .map((name) => `${name}\n`)
      .join(""),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dist] = process.argv.slice(2);
  if (!dist) {
    console.error("Usage: node scripts/compress-static.mjs <dist>");
    process.exit(1);
  }
  compressStatic(dist);
}
