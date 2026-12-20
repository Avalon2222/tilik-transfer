import { BANKS } from "./banks.ts";
import { fromWib, wib } from "./time.ts";
import { emptyFields } from "./types.ts";
import type { Fields, TransferStatus } from "./types.ts";
import { repairReference } from "./parse.ts";
import { DAYS } from "./time.ts";

/**
 * AI mode: a vision model reads the screenshot and returns the fields as JSON.
 * The model only reads; every verdict is made by the same rule engine as the
 * quick mode (mutations, accounts, reference numbers, image forensics), so the
 * AI can never "approve" a payment by itself.
 */

const API_URL = "https://api.groq.com/openai/v1/chat/completions";

type ModelChoice = { id: string; extra?: Record<string, unknown> };

/** Vision-capable models, tried in order. */
const MODELS: ModelChoice[] = [{ id: "qwen/qwen3.8-27b", extra: { reasoning_effort: "none" } }];

const DEADLINE_MS = 22_000;
const restingUntil = new Map<string, number>();

export const PROMPT = `You read screenshots of Indonesian bank transfer receipts and e-wallet payment receipts for a shop owner who wants to spot fake proofs of payment.
Read only what is visible. Never guess a value that is not on the image: use "" or 0.
Return one JSON object with exactly these keys:
{
 "is_receipt": true|false,            // is this a transfer/payment receipt at all?
 "app": "",                           // bank or wallet name shown in the app header
 "status_text": "",                   // the status line exactly as written, e.g. "Transfer Berhasil"
 "status": "success|pending|scheduled|failed|unknown",
 "amount": 0,                         // the transferred amount in whole rupiah, digits only (Rp1.285.000 -> 1285000)
 "date": "",                          // YYYY-MM-DD of the transfer
 "time": "",                          // HH:MM:SS (or HH:MM) of the transfer, not the phone clock in the status bar
 "day_name": "",                      // weekday name exactly as printed, e.g. "Senin"; "" if none
 "date_text": "",                     // the date/time line as written
 "sender_name": "", "sender_account": "",
 "recipient_name": "", "recipient_account": "",   // keep masked digits like •••• 1234 as written
 "reference": "",                     // reference / transaction number exactly as printed
 "method": "", "note": "",
 "visual_flags": []                   // up to 3 short notes (max 12 words each, in LANG) about visual oddities: mismatched fonts or sizes, misaligned digits, smudged patches, inconsistent colours, cut-off text. Only how the pixels look: never comment on the date, amount, names or any watermark/sample label, those are checked elsewhere. Empty if none.
}`;

function todayWib(): string {
  const d = wib(Date.now());
  return `${d.year}-${String(d.month + 1).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}

export type AiRead = { fields?: Fields; flags: string[]; isReceipt: boolean; model?: string; attempts: { model: string; result: string }[] };

const str = (v: unknown, max = 80) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

const STATUSES: TransferStatus[] = ["success", "pending", "scheduled", "failed", "unknown"];

export function toFields(raw: Record<string, unknown>): Fields {
  const f = emptyFields();
  const app = str(raw.app).toLowerCase();
  const bank = (Object.keys(BANKS) as (keyof typeof BANKS)[]).find((id) => app.includes(id));
  f.bank = bank ?? "";
  f.bankName = bank ? BANKS[bank].name : str(raw.app, 40);
  f.status = STATUSES.includes(raw.status as TransferStatus) ? (raw.status as TransferStatus) : "unknown";
  f.statusText = str(raw.status_text, 60);
  const amount = typeof raw.amount === "number" ? raw.amount : Number(String(raw.amount ?? "").replace(/[^\d]/g, ""));
  f.amount = Number.isFinite(amount) && amount > 0 && amount < 10_000_000_000 ? Math.round(amount) : 0;
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(raw.date, 10));
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(str(raw.time, 8));
  if (date) f.at = fromWib(Number(date[1]), Number(date[2]) - 1, Number(date[3]), time ? Number(time[1]) : 0, time ? Number(time[2]) : 0, time?.[3] ? Number(time[3]) : 0);
  f.dateText = str(raw.date_text, 60);
  f.timeText = time ? time[0] : "";
  const day = str(raw.day_name, 12).toLowerCase().replace("'", "");
  f.weekday = day ? [...DAYS.id, ...DAYS.en].findIndex((d) => d.toLowerCase() === day) % 7 : -1;
  f.senderName = str(raw.sender_name, 40).toUpperCase();
  f.senderAccount = str(raw.sender_account, 30);
  f.recipientName = str(raw.recipient_name, 40).toUpperCase();
  f.recipientAccount = str(raw.recipient_account, 30);
  f.reference = repairReference(str(raw.reference, 30).replace(/\s/g, "").toUpperCase());
  f.method = str(raw.method, 30);
  f.note = str(raw.note, 40).replace(/^-$/, "");
  return f;
}

export async function readWithModel(key: string, image: string, lang: "id" | "en"): Promise<AiRead> {
  const deadline = Date.now() + DEADLINE_MS;
  const attempts: AiRead["attempts"] = [];
  const preferred = (process.env.VISION_MODEL || "").trim();
  const models = preferred ? [{ id: preferred }, ...MODELS.filter((m) => m.id !== preferred)] : MODELS;

  for (const model of models) {
    const remaining = deadline - Date.now();
    if (remaining < 2000) break;
    if ((restingUntil.get(model.id) ?? 0) > Date.now()) {
      attempts.push({ model: model.id, result: "resting" });
      continue;
    }
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: model.id,
          temperature: 0,
          max_completion_tokens: 700,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: PROMPT.replace("LANG", lang === "id" ? "Indonesian" : "English") },
            {
              role: "user",
              content: [
                { type: "text", text: `Today is ${todayWib()} (WIB). Read this receipt. JSON only.` },
                { type: "image_url", image_url: { url: image } },
              ],
            },
          ],
          ...(model.extra || {}),
        }),
        signal: AbortSignal.timeout(remaining),
      });
      if (!response.ok) {
        const problem = (await response.json().catch(() => null)) as { error?: { code?: unknown; type?: unknown } } | null;
        const code = String(problem?.error?.code || problem?.error?.type || "").replace(/[^a-z0-9_]/gi, "").slice(0, 40);
        attempts.push({ model: model.id, result: `${response.status}${code ? ` ${code}` : ""}` });
        if (response.status === 429) {
          const wait = Number(response.headers.get("retry-after")) || 20;
          restingUntil.set(model.id, Date.now() + Math.min(60, Math.max(5, wait)) * 1000);
        }
        if (response.status === 401 || response.status === 403) break;
        continue;
      }
      const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const content = (data.choices?.[0]?.message?.content || "").replace(/^```(?:json)?|```$/g, "").trim();
      const parsed = JSON.parse(content) as Record<string, unknown>;
      const flags = (Array.isArray(parsed.visual_flags) ? parsed.visual_flags : []).map((v) => str(v, 90)).filter(Boolean).slice(0, 3);
      attempts.push({ model: model.id, result: "ok" });
      return { fields: toFields(parsed), flags, isReceipt: parsed.is_receipt !== false, model: model.id, attempts };
    } catch (error) {
      attempts.push({ model: model.id, result: (error as Error).name || "error" });
    }
  }
  return { flags: [], isReceipt: true, attempts };
}
