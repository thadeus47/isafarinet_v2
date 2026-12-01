// Paystack, server side only (TECHNICAL-PLAN: Paystack integration). Amounts
// are KES in, kobo-style subunits out. The secret key never reaches the browser.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { GatewayError } from "./errors";

const BASE = "https://api.paystack.co";

export class PaystackError extends GatewayError {}

export const paystackReady = () => Boolean(process.env.PAYSTACK_SECRET_KEY);
export const testMode = () => (process.env.PAYSTACK_SECRET_KEY ?? "").startsWith("sk_test_");

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new PaystackError("Payments are not connected yet: PAYSTACK_SECRET_KEY is not set.", 503);
  const r = await fetch(BASE + path, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const j = await r.json().catch(() => null) as { status?: boolean; message?: string; data?: T } | null;
  if (!r.ok || !j?.status) throw new PaystackError(j?.message || `Paystack returned ${r.status}.`, r.status >= 500 ? 502 : 400);
  return j.data as T;
}

export type ChargeInput = { email: string; amountKes: number; reference: string; metadata: Record<string, unknown> };

/** M-Pesa STK push: Paystack's mobile_money charge sends the prompt to the phone. */
export function chargeMpesa(i: ChargeInput & { phone: string }) {
  return call<{ reference: string; status: string; display_text?: string }>("/charge", {
    method: "POST",
    body: {
      email: i.email, amount: Math.round(i.amountKes * 100), currency: "KES", reference: i.reference, metadata: i.metadata,
      mobile_money: { phone: i.phone, provider: "mpesa" },
    },
  });
}

/** Card: initialise a transaction and send the guest to Paystack's hosted page. */
export function initCard(i: ChargeInput & { callbackUrl: string }) {
  return call<{ authorization_url: string; access_code: string; reference: string }>("/transaction/initialize", {
    method: "POST",
    body: {
      email: i.email, amount: Math.round(i.amountKes * 100), currency: "KES", reference: i.reference, metadata: i.metadata,
      callback_url: i.callbackUrl, channels: ["card"],
    },
  });
}

export type Verified = {
  status: string; reference: string; amount: number; currency: string; channel: string;
  gateway_response: string; paid_at: string | null; metadata: Record<string, unknown> | null;
};
export function verify(reference: string) {
  return call<Verified>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

/** Webhooks are signed with HMAC SHA-512 of the raw body, keyed by the secret key. */
export function validSignature(raw: string, signature: string | null) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || !signature) return false;
  const want = Buffer.from(createHmac("sha512", key).update(raw).digest("hex"));
  const got = Buffer.from(signature);
  return want.length === got.length && timingSafeEqual(want, got);
}
