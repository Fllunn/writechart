const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const chunkOverhead = 12; // Length, type and CRC.
const pixelsPerMeter = 11_811; // 300 dpi.

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function printDensityChunk(): Uint8Array<ArrayBuffer> {
  const payloadLength = 9;
  const chunk = new Uint8Array(chunkOverhead + payloadLength);
  const fields = new DataView(chunk.buffer);
  fields.setUint32(0, payloadLength);
  chunk.set([112, 72, 89, 115], 4); // pHYs
  fields.setUint32(8, pixelsPerMeter);
  fields.setUint32(12, pixelsPerMeter);
  fields.setUint8(16, 1); // The physical unit is the metre.
  fields.setUint32(17, crc32(chunk.subarray(4, 17)));
  return chunk;
}

/** Обновляет pHYs PNG из Canvas. По спецификации этот блок идёт перед IDAT. */
export function withPngPrintDensity(png: Uint8Array): Uint8Array<ArrayBuffer> {
  if (!pngSignature.every((byte, index) => png[index] === byte)) {
    throw new Error("Некорректная сигнатура PNG");
  }

  const fields = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let offset = pngSignature.length;
  while (offset + chunkOverhead <= png.length) {
    const end = offset + fields.getUint32(offset) + chunkOverhead;
    if (end > png.length) break;

    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8));
    if (type === "pHYs" || type === "IDAT") {
      const density = printDensityChunk();
      const suffix = png.subarray(type === "pHYs" ? end : offset);
      const result = new Uint8Array(offset + density.length + suffix.length);
      result.set(png.subarray(0, offset));
      result.set(density, offset);
      result.set(suffix, offset + density.length);
      return result;
    }
    offset = end;
  }
  throw new Error("Не удалось записать плотность PNG");
}
