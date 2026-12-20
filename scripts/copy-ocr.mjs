// Copies the OCR engine (tesseract.js worker, WASM core, language data) into
// public/ocr so the browser loads it from this site, not from a CDN.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const out = join(process.cwd(), "public", "ocr");
mkdirSync(out, { recursive: true });

const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));
const files = [
  [join(pkgDir("tesseract.js"), "dist", "worker.min.js"), "worker.min.js"],
  ...["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"].map((f) => [join(pkgDir("tesseract.js-core"), f), f]),
  [join(pkgDir("@tesseract.js-data/ind"), "4.0.0_best_int", "ind.traineddata.gz"), "ind.traineddata.gz"],
  [join(pkgDir("@tesseract.js-data/eng"), "4.0.0_best_int", "eng.traineddata.gz"), "eng.traineddata.gz"],
];

for (const [from, to] of files) {
  if (!existsSync(from)) {
    console.warn(`[ocr] missing ${from}`);
    continue;
  }
  copyFileSync(from, join(out, to));
}
console.log(`[ocr] copied ${files.length} files to public/ocr`);
