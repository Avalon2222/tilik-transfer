import { readWithModel } from "@/lib/ai";
import { LIMIT_PER_WINDOW, originAllowed, rateLimit } from "@/lib/guard";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_IMAGE = 3_000_000; // characters of the data URL (~2.2 MB of JPEG)

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

/** GET: is the AI mode switched on? (Only says whether a key exists.) */
export async function GET() {
  return json(200, { ai: Boolean(process.env.GROQ_API_KEY) });
}

/**
 * Reads a transfer screenshot with a vision model. The picture is passed to the
 * model and dropped: nothing is stored or logged except how the answer was made.
 * Without GROQ_API_KEY, or when the model is busy, the browser reads the
 * screenshot itself with OCR.
 */
export async function POST(request: Request) {
  if (!originAllowed(request.headers)) return json(403, { error: "forbidden" });
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0]!.trim() || "anon";
  const quota = rateLimit(ip);
  const quotaHeaders = { "RateLimit-Limit": String(LIMIT_PER_WINDOW), "RateLimit-Remaining": String(quota.remaining), "RateLimit-Reset": String(quota.resetSeconds) };
  if (quota.blocked) return json(200, { mode: "unavailable", reason: "rate_limit" }, quotaHeaders);

  let body: { image?: unknown; lang?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > MAX_IMAGE + 200) return json(413, { error: "too_large" }, quotaHeaders);
    body = JSON.parse(raw || "{}");
  } catch {
    return json(400, { error: "bad_request" }, quotaHeaders);
  }
  const image = typeof body.image === "string" ? body.image : "";
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) return json(400, { error: "bad_image" }, quotaHeaders);
  const lang = body.lang === "en" ? "en" : "id";

  const key = process.env.GROQ_API_KEY;
  if (!key) return json(200, { mode: "unavailable", reason: "no_key" }, quotaHeaders);

  const started = Date.now();
  const result = await readWithModel(key, image, lang);
  console.info("[read]", JSON.stringify({ mode: result.fields ? "ai" : "ocr", model: result.model || null, attempts: result.attempts, ms: Date.now() - started }));
  if (!result.fields) return json(200, { mode: "unavailable", reason: "busy" }, quotaHeaders);
  return json(200, { mode: "ai", fields: result.fields, flags: result.flags, isReceipt: result.isReceipt, model: result.model }, quotaHeaders);
}
