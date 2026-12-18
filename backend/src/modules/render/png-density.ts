// Плотность печати в PNG (блок pHYs), как у PNG-экспорта сайта: 300 dpi.
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const chunkOverhead = 12; // Длина, тип и CRC.

export const printDpi = 300;
const pixelsPerMeter = Math.round(printDpi / 0.0254);

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function densityChunk(): Uint8Array {
  const payload = 9;
  const chunk = new Uint8Array(chunkOverhead + payload);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, payload);
  chunk.set([112, 72, 89, 115], 4); // pHYs
  view.setUint32(8, pixelsPerMeter);
  view.setUint32(12, pixelsPerMeter);
  view.setUint8(16, 1); // Единица — метр.
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  return chunk;
}

/** PNG с блоком pHYs 300 dpi перед первым IDAT; прежний pHYs заменяется. */
export function withPrintDensity(png: Uint8Array): Uint8Array {
  if (!pngSignature.every((byte, index) => png[index] === byte)) {
    throw new Error("Некорректная сигнатура PNG");
  }
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let offset = pngSignature.length;
  while (offset + chunkOverhead <= png.length) {
    const end = offset + view.getUint32(offset) + chunkOverhead;
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8));
    if (type === "pHYs" || type === "IDAT") {
      const rest = png.subarray(type === "pHYs" ? end : offset);
      const density = densityChunk();
      const result = new Uint8Array(offset + density.length + rest.length);
      result.set(png.subarray(0, offset));
      result.set(density, offset);
      result.set(rest, offset + density.length);
      return result;
    }
    offset = end;
  }
  throw new Error("Не удалось записать плотность PNG");
}
