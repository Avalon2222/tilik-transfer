import type { OcrLine } from "./parse.ts";

/**
 * Reads the text of a screenshot in the browser (tesseract.js, WebAssembly).
 * The engine and language data are served from /ocr on this site; nothing is
 * uploaded. Used when the AI mode is off or busy.
 */

type TesseractWorker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
let worker: Promise<TesseractWorker> | null = null;

function getWorker(onProgress?: (p: number) => void): Promise<TesseractWorker> {
  if (!worker) {
    worker = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker(["ind", "eng"], 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr/",
        langPath: "/ocr",
        workerBlobURL: false,
        gzip: true,
        logger: (m) => {
          if (m.status === "recognizing text") onProgress?.(0.4 + m.progress * 0.6);
          else if (typeof m.progress === "number") onProgress?.(m.progress * 0.4);
        },
      });
    })();
    worker.catch(() => (worker = null));
  }
  return worker;
}

/** Upscales small screenshots: tesseract reads ~30 px text best. */
async function prepare(blob: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob);
  const scale = bitmap.width < 900 ? 900 / bitmap.width : bitmap.width > 1600 ? 1600 / bitmap.width : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

export async function readText(blob: Blob, onProgress?: (p: number) => void): Promise<{ text: string; lines: OcrLine[] }> {
  const w = await getWorker(onProgress);
  const canvas = await prepare(blob);
  const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
  const lines: OcrLine[] = [];
  for (const block of data.blocks || []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        const b = line.bbox;
        lines.push({ text: line.text.trim(), box: { x: b.x0 / canvas.width, y: b.y0 / canvas.height, w: (b.x1 - b.x0) / canvas.width, h: (b.y1 - b.y0) / canvas.height } });
      }
    }
  }
  lines.sort((a, b) => (a.box!.y - b.box!.y) || (a.box!.x - b.box!.x));
  return { text: data.text, lines: mergeRows(lines) };
}

/** Label and value of one receipt row often come out as two lines: join lines on the same row. */
function mergeRows(lines: OcrLine[]): OcrLine[] {
  const out: OcrLine[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    if (prev?.box && line.box) {
      const midA = prev.box.y + prev.box.h / 2;
      const midB = line.box.y + line.box.h / 2;
      if (Math.abs(midA - midB) < Math.min(prev.box.h, line.box.h) * 0.6) {
        const left = prev.box.x <= line.box.x ? prev : line;
        const right = left === prev ? line : prev;
        const x = Math.min(prev.box.x, line.box.x);
        const y = Math.min(prev.box.y, line.box.y);
        out[out.length - 1] = {
          text: `${left.text} ${right.text}`,
          box: { x, y, w: Math.max(prev.box.x + prev.box.w, line.box.x + line.box.w) - x, h: Math.max(prev.box.y + prev.box.h, line.box.y + line.box.h) - y },
        };
        continue;
      }
    }
    out.push(line);
  }
  return out;
}
