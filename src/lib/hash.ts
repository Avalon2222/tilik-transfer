/**
 * Difference hash ("dHash"): the picture shrunk to a small grid of grey pixels,
 * one bit per pair of neighbours (is the left one brighter?). Re-saved, resized
 * or slightly cropped copies of the same screenshot keep almost the same bits.
 */
export function dHash(gray: ArrayLike<number>, width = 9, height = 8): string {
  let bits = "";
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width - 1; x++) {
      bits += gray[y * width + x]! > gray[y * width + x + 1]! ? "1" : "0";
    }
  }
  let hex = "";
  for (let i = 0; i < bits.length; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

/** Number of different bits between two hex hashes of the same length. */
export function hamming(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return Math.max(a.length, b.length, 16) * 4;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}
