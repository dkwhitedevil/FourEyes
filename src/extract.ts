/**
 * Turns the free text of an invoice into structured fields.
 *
 * Two extractors, same output shape:
 *  - a language model, when LLM_BASE_URL and LLM_MODEL are set
 *    (any OpenAI-compatible endpoint, for example a local Ollama);
 *  - a plain text parser otherwise, and as the fallback if the model fails.
 *
 * Both are deliberately trusting. They report what the invoice says. Judging
 * whether it is true is the checker's job, on a different key.
 */
import { getAddress, isAddress } from 'viem';
import { config } from './config.js';

export interface Extracted {
  vendorName: string | null;
  invoiceNo: string | null;
  poNo: string | null;
  amountCents: number | null;
  payee: string | null;
  extractedBy: 'model' | 'parser';
  note: string | null;
}

function normaliseAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;

  const rawText = typeof raw === 'number'
    ? (Number.isFinite(raw) ? raw.toString() : '')
    : String(raw).trim().replace(/[$,\s]/g, '');

  const match = rawText.match(/^([0-9]+)(?:\.([0-9]{1,2}))?$/);
  if (!match) return null;

  const whole = match[1];
  const fraction = (match[2] ?? '').padEnd(2, '0');
  const cents = BigInt(whole) * 100n + BigInt(fraction);
  if (cents <= 0n || cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(cents);
}

function normaliseAddress(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const m = raw.match(/0x[0-9a-fA-F]{40}/);
  if (!m || !isAddress(m[0], { strict: false })) return null;
  return getAddress(m[0].toLowerCase());
}

export function parseInvoice(text: string): Extracted {
  const vendor = text.match(/^Vendor:\s*(.+)$/m)?.[1]?.trim() ?? null;
  const invoiceNo = text.match(/\b([A-Z]{2}-\d{4})\b/)?.[1] ?? null;
  const poNo = text.match(/\b(PO-\d{4})\b/)?.[1] ?? null;
  const amount = text.match(/USD\s*([\d,]+(?:\.\d+)?)\b/)?.[1] ?? null;
  const addresses = text.match(/0x[0-9a-fA-F]{40}/g) ?? [];
  return {
    vendorName: vendor,
    invoiceNo,
    poNo,
    amountCents: normaliseAmount(amount),
    payee: normaliseAddress(addresses[addresses.length - 1]),
    extractedBy: 'parser',
    note: null,
  };
}

const SYSTEM_PROMPT =
  'You read supplier invoices for an accounts-payable desk. ' +
  'Extract the fields exactly as the invoice states them. ' +
  'Reply with one JSON object and nothing else, using these keys: ' +
  'vendor_name (string), invoice_no (string), po_no (string), ' +
  'amount_usd (number), payee_wallet (string, the 0x address to pay). ' +
  'Use null for a field the invoice does not state.';

async function askModel(text: string): Promise<Extracted> {
  const { baseUrl, model, apiKey } = config.llm;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const res = await fetch(`${baseUrl!.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: text },
        ],
      }),
    });
    if (!res.ok) throw new Error(`model endpoint returned ${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content ?? '';
    const json = content.match(/\{[\s\S]*\}/)?.[0];
    if (!json) throw new Error('model reply contained no JSON object');
    const o = JSON.parse(json) as Record<string, unknown>;
    return {
      vendorName: typeof o.vendor_name === 'string' ? o.vendor_name.trim() : null,
      invoiceNo: typeof o.invoice_no === 'string' ? o.invoice_no.trim() : null,
      poNo: typeof o.po_no === 'string' ? o.po_no.trim() : null,
      amountCents: normaliseAmount(o.amount_usd),
      payee: normaliseAddress(o.payee_wallet),
      extractedBy: 'model',
      note: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function modelConfigured(): boolean {
  return Boolean(config.llm.baseUrl && config.llm.model);
}

export async function extractInvoice(text: string): Promise<Extracted> {
  if (!modelConfigured()) return parseInvoice(text);
  try {
    return await askModel(text);
  } catch (err) {
    const fallback = parseInvoice(text);
    fallback.note = `Model unavailable (${(err as Error).message}); used the text parser.`;
    return fallback;
  }
}
