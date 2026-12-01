// Flutterwave, the backup gateway (PRD: failover if Paystack is down). Card
// through the hosted page and M-Pesa through a mobile money charge. Env:
//   FLW_SECRET_KEY    FLWSECK_TEST-… in test mode
//   FLW_SECRET_HASH   the secret hash set on the dashboard, sent back on every webhook
import "server-only";
import { timingSafeEqual } from "node:crypto";
import { GatewayError } from "./errors";

const BASE = "https://api.flutterwave.com/v3";

export const flutterwaveReady = () => Boolean(process.env.FLW_SECRET_KEY);
export const flutterwaveTest = () => (process.env.FLW_SECRET_KEY ?? "").includes("TEST");

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(BASE + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined, cache: "no-store",
  });
  const j = await r.json().catch(() => null) as { status?: string; message?: string; data?: T } | null;
  if (!r.ok || j?.status !== "success") throw new GatewayError(j?.message || `Flutterwave returned ${r.status}.`, r.status >= 500 || !j ? 502 : 400);
  return j.data as T;
}

type Customer = { email: string; name: string; reference: string; amountKes: number; meta: Record<string, unknown> };

export async function flwMpesa(i: Customer & { phone: string }) {
  const d = await call<{ status?: string }>("/charges?type=mpesa", {
    tx_ref: i.reference, amount: Math.round(i.amountKes), currency: "KES",
    email: i.email, fullname: i.name, phone_number: i.phone.replace(/^\+/, ""), meta: i.meta,
  });
  return { status: d.status ?? "pending" };
}

export async function flwCard(i: Customer & { callbackUrl: string }) {
  const d = await call<{ link: string }>("/payments", {
    tx_ref: i.reference, amount: Math.round(i.amountKes), currency: "KES", redirect_url: i.callbackUrl,
    customer: { email: i.email, name: i.name }, payment_options: "card", meta: i.meta,
    customizations: { title: "Safarinet deposit" },
  });
  return { url: d.link };
}

export async function flwVerify(reference: string) {
  const d = await call<{ status: string; amount: number; currency: string; payment_type?: string; processor_response?: string; meta?: Record<string, unknown> | null }>(
    `/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`,
  );
  return d;
}

export function validHash(header: string | null) {
  const want = process.env.FLW_SECRET_HASH;
  if (!want || !header) return false;
  const a = Buffer.from(want), b = Buffer.from(header);
  return a.length === b.length && timingSafeEqual(a, b);
}
