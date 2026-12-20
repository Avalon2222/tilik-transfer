import type { Box } from "./types.ts";

/**
 * Error level analysis. A JPEG that is saved again at a known quality changes
 * a little everywhere; parts that were pasted or retyped after the last save
 * change by a different amount than the rest. We compare the brightness of
 * the picture with its re-saved copy, block by block, but only where there is
 * text or edges (flat areas say nothing), and report how strongly the most
 * deviant neighbourhood stands out from the typical text block.
 */
export type ElaStats = { ratio: number; box: Box | null; median: number; peak: number };

const BLOCK = 8;

const luma = (d: ArrayLike<number>, i: number) => 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;

export function elaStats(original: ArrayLike<number>, resaved: ArrayLike<number>, width: number, height: number): ElaStats {
  const bw = Math.floor(width / BLOCK);
  const bh = Math.floor(height / BLOCK);
  const err = new Float32Array(bw * bh);
  const textured = new Uint8Array(bw * bh);

  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      let sum = 0;
      let mean = 0;
      let sq = 0;
      for (let y = 0; y < BLOCK; y++) {
        for (let x = 0; x < BLOCK; x++) {
          const i = ((by * BLOCK + y) * width + bx * BLOCK + x) * 4;
          const a = luma(original, i);
          sum += Math.abs(a - luma(resaved, i));
          mean += a;
          sq += a * a;
        }
      }
      const n = BLOCK * BLOCK;
      const variance = sq / n - (mean / n) ** 2;
      err[by * bw + bx] = sum / n;
      textured[by * bw + bx] = variance > 120 ? 1 : 0;
    }
  }

  const values: number[] = [];
  for (let i = 0; i < err.length; i++) if (textured[i]) values.push(err[i]!);
  if (values.length < 20) return { ratio: 1, box: null, median: 0, peak: 0 };
  values.sort((a, b) => a - b);
  const median = Math.max(0.12, values[Math.floor(values.length / 2)]!);

  // Strongest 3×3 neighbourhood of textured blocks.
  let peak = 0;
  let peakAt = -1;
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      if (!textured[by * bw + bx]) continue;
      let s = 0;
      let c = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = bx + dx;
          const y = by + dy;
          if (x < 0 || y < 0 || x >= bw || y >= bh || !textured[y * bw + x]) continue;
          s += err[y * bw + x]!;
          c++;
        }
      }
      if (c < 4) continue;
      const local = s / c;
      if (local > peak) {
        peak = local;
        peakAt = by * bw + bx;
      }
    }
  }
  if (peakAt < 0) return { ratio: 1, box: null, median, peak: 0 };

  // Region around the peak: connected hot textured blocks (gaps of one block allowed).
  const hot = (i: number) => textured[i] === 1 && err[i]! >= Math.max(median * 1.8, peak * 0.5);
  const seen = new Uint8Array(bw * bh);
  const stack = [peakAt];
  seen[peakAt] = 1;
  let minX = bw, minY = bh, maxX = 0, maxY = 0, count = 0;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % bw;
    const y = Math.floor(i / bw);
    count++;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
        const j = ny * bw + nx;
        if (seen[j] || !hot(j)) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  const box = count >= 2 ? { x: (minX * BLOCK) / width, y: (minY * BLOCK) / height, w: ((maxX - minX + 1) * BLOCK) / width, h: ((maxY - minY + 1) * BLOCK) / height } : null;
  // A tiny absolute difference is noise, however it compares to the rest.
  const ratio = peak < 0.6 ? Math.min(peak / median, 2) : peak / median;
  return { ratio, box, median, peak };
}
