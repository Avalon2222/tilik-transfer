/**
 * Reads which program last saved an image, from the file bytes: EXIF "Software",
 * XMP "CreatorTool", a Photoshop block in JPEGs, or a PNG text chunk. Phone
 * screenshots normally carry none of these; editors and receipt generators do.
 */

const KNOWN_EDITORS = /photoshop|picsart|snapseed|canva|lightroom|gimp|pixlr|meitu|polarr|bukti|receipt|editor|fotor/i;

export function imageFormat(bytes: Uint8Array): "jpeg" | "png" | "webp" | "other" {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return "webp";
  return "other";
}

const ascii = (bytes: Uint8Array, start: number, end: number) => {
  let s = "";
  for (let i = start; i < end && i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  return s;
};

function exifSoftware(bytes: Uint8Array, start: number, length: number): string {
  // "Exif\0\0" then a TIFF header.
  if (ascii(bytes, start, start + 4) !== "Exif") return "";
  const tiff = start + 6;
  const little = bytes[tiff] === 0x49;
  const u16 = (o: number) => (little ? bytes[o]! | (bytes[o + 1]! << 8) : (bytes[o]! << 8) | bytes[o + 1]!);
  const u32 = (o: number) => (little ? (bytes[o]! | (bytes[o + 1]! << 8) | (bytes[o + 2]! << 16)) + bytes[o + 3]! * 0x1000000 : bytes[o]! * 0x1000000 + ((bytes[o + 1]! << 16) | (bytes[o + 2]! << 8) | bytes[o + 3]!));
  const ifd = tiff + u32(tiff + 4);
  if (ifd + 2 > start + length) return "";
  const entries = u16(ifd);
  for (let i = 0; i < entries; i++) {
    const e = ifd + 2 + i * 12;
    if (u16(e) === 0x0131) {
      const count = u32(e + 4);
      const at = count <= 4 ? e + 8 : tiff + u32(e + 8);
      return ascii(bytes, at, at + count).replace(/\0+$/, "").trim();
    }
  }
  return "";
}

export function readSoftware(bytes: Uint8Array): string {
  const format = imageFormat(bytes);
  if (format === "jpeg") {
    let i = 2;
    while (i + 4 < bytes.length && bytes[i] === 0xff) {
      const marker = bytes[i + 1]!;
      const length = (bytes[i + 2]! << 8) | bytes[i + 3]!;
      if (marker === 0xda) break; // start of scan
      const body = i + 4;
      if (marker === 0xe1) {
        const sw = exifSoftware(bytes, body, length - 2);
        if (sw) return sw;
        const text = ascii(bytes, body, body + length - 2);
        const tool = /CreatorTool(?:>|=")([^<"]+)/.exec(text);
        if (tool) return tool[1]!.trim();
      }
      if (marker === 0xed && ascii(bytes, body, body + 13) === "Photoshop 3.0") return "Adobe Photoshop";
      i = body + length - 2;
    }
    return "";
  }
  if (format === "png") {
    let i = 8;
    while (i + 8 < bytes.length) {
      const length = ((bytes[i]! << 24) >>> 0) + ((bytes[i + 1]! << 16) | (bytes[i + 2]! << 8) | bytes[i + 3]!);
      const type = ascii(bytes, i + 4, i + 8);
      if (type === "tEXt" || type === "iTXt") {
        const data = ascii(bytes, i + 8, i + 8 + length);
        const [key, ...rest] = data.split("\0");
        const value = rest.join(" ").replace(/\0/g, " ").trim();
        if (/software|creator|comment/i.test(key!) && value) return value;
      }
      if (type === "IEND") break;
      i += 12 + length;
    }
  }
  return "";
}

export const looksLikeEditor = (software: string) => KNOWN_EDITORS.test(software);

/* ---------- writing a PNG text chunk (used to build the fake-receipt sample) ---------- */

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function withPngText(png: Uint8Array, key: string, value: string): Uint8Array {
  const data = new TextEncoder().encode(`${key}\0${value}`);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(new TextEncoder().encode("tEXt"), 4);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  // Insert right after IHDR (8-byte signature + 25-byte IHDR chunk).
  const at = 33;
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, at), 0);
  out.set(chunk, at);
  out.set(png.subarray(at), at + chunk.length);
  return out;
}

/* ---------- JPEG quality from the quantisation table ---------- */

const STD_LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];

function scaledSum(quality: number): number {
  const scale = quality < 50 ? 5000 / quality : 200 - quality * 2;
  let sum = 0;
  for (const v of STD_LUMA) sum += Math.min(255, Math.max(1, Math.floor((v * scale + 50) / 100)));
  return sum;
}

/**
 * Estimates the quality (1..100) a JPEG was last saved at, from its first
 * (luminance) quantisation table, assuming the common IJG tables. 0 = unknown.
 */
export function jpegQuality(bytes: Uint8Array): number {
  if (imageFormat(bytes) !== "jpeg") return 0;
  let i = 2;
  while (i + 4 < bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1]!;
    const length = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (marker === 0xda) break;
    if (marker === 0xdb) {
      const info = bytes[i + 4]!;
      const sixteen = info >> 4 === 1;
      let sum = 0;
      for (let k = 0; k < 64; k++) sum += sixteen ? (bytes[i + 5 + k * 2]! << 8) | bytes[i + 6 + k * 2]! : bytes[i + 5 + k]!;
      let best = 0;
      let bestDiff = Infinity;
      for (let q = 1; q <= 100; q++) {
        const d = Math.abs(scaledSum(q) - sum);
        if (d < bestDiff) {
          bestDiff = d;
          best = q;
        }
      }
      return best;
    }
    i += 2 + length;
  }
  return 0;
}
