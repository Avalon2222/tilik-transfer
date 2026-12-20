import { dHash } from "./hash.ts";
import { elaStats } from "./ela.ts";
import { imageFormat, jpegQuality, readSoftware } from "./metadata.ts";
import type { ImageSignals } from "./types.ts";

/** Browser-only: measures an image file (fingerprint, compression traces, metadata). */

/** Re-save quality when the file's own quality is unknown. */
export const ELA_QUALITY = 0.9;
const MAX_SIDE = 1600;
/** 33×32 grey pixels → a 1024-bit fingerprint (fine enough to tell receipts of one bank apart). */
const HASH_W = 33;
const HASH_H = 32;

export type Analysis = { signals: ImageSignals; elaUrl: string };

async function decode(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob);
    } catch {
      /* fall through */
    }
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  return img;
}

const encode = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), type, quality));

export async function analyzeImage(blob: Blob): Promise<Analysis> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const format = imageFormat(bytes);
  const software = readSoftware(bytes);
  // Re-save at the file's own quality: areas saved many times barely change,
  // areas added in the last save change more.
  const quality = jpegQuality(bytes);
  const elaQuality = quality >= 50 ? quality / 100 : ELA_QUALITY;
  const image = await decode(blob);
  const width = image.width;
  const height = image.height;

  // fingerprint
  const tiny = document.createElement("canvas");
  tiny.width = HASH_W;
  tiny.height = HASH_H;
  const tctx = tiny.getContext("2d", { willReadFrequently: true })!;
  tctx.drawImage(image, 0, 0, HASH_W, HASH_H);
  const px = tctx.getImageData(0, 0, HASH_W, HASH_H).data;
  const gray: number[] = [];
  for (let i = 0; i < px.length; i += 4) gray.push(0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!);
  const hash = dHash(gray, HASH_W, HASH_H);

  // error level analysis, at the file's own resolution when possible
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const w = Math.max(8, Math.round(width * scale));
  const h = Math.max(8, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, w, h);
  const original = ctx.getImageData(0, 0, w, h);
  const resaved = await decode(await encode(canvas, "image/jpeg", elaQuality));
  ctx.drawImage(resaved, 0, 0, w, h);
  const again = ctx.getImageData(0, 0, w, h);
  const stats = scale === 1 && format === "jpeg" ? elaStats(original.data, again.data, w, h) : { ratio: 1, box: null };

  // heat map for the "edit traces" view
  const heat = ctx.createImageData(w, h);
  const a = original.data;
  const b = again.data;
  for (let i = 0; i < a.length; i += 4) {
    const d = (Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!)) / 3;
    const v = Math.min(255, d * 20);
    // a faint copy of the picture underneath, so you can see where things are
    const ghost = (255 - (0.299 * a[i]! + 0.587 * a[i + 1]! + 0.114 * a[i + 2]!)) * 0.16;
    heat.data[i] = Math.min(255, ghost + v * 1.6);
    heat.data[i + 1] = Math.min(255, ghost + v * 0.85);
    heat.data[i + 2] = Math.min(255, 36 + ghost * 1.4 + v * 0.3);
    heat.data[i + 3] = 255;
  }
  ctx.putImageData(heat, 0, 0);
  const elaUrl = URL.createObjectURL(await encode(canvas, "image/png"));
  if ("close" in image) image.close();
  if ("close" in resaved) resaved.close();

  return { signals: { hash, format, width, height, elaRatio: Math.round(stats.ratio * 100) / 100, elaBox: stats.box, software, quality }, elaUrl };
}

/** Downscaled JPEG data URL for sending to the AI model (keeps requests small). */
export async function toDataUrl(blob: Blob, maxSide = 1280, quality = 0.88): Promise<string> {
  const image = await decode(blob);
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  if ("close" in image) image.close();
  return canvas.toDataURL("image/jpeg", quality);
}
