// The one door to payments (TECHNICAL-PLAN: PaymentProvider). Booking code
// asks for "M-Pesa" or "card"; this file picks the gateway:
//   Paystack     primary, card and M-Pesa in one integration
//   Daraja       direct M-Pesa when MPESA_PROVIDER=daraja (lower fees)
//   Flutterwave  backup, tried only when the primary gateway itself fails (5xx)
// Stripe comes later, once there is an entity abroad. The gateway is written
// into the booking reference (SFN-P-, SFN-D-, SFN-F-), so a status lookup goes
// to the right place without a database.
import "server-only";
import { randomBytes } from "node:crypto";
import { darajaReady, darajaTest, stkPush, stkQuery } from "./daraja";
import { GatewayError } from "./errors";
import { flutterwaveReady, flutterwaveTest, flwCard, flwMpesa, flwVerify } from "./flutterwave";
import { chargeMpesa, initCard, paystackReady, testMode, verify } from "./paystack";

export type ProviderId = "paystack" | "daraja" | "flutterwave";
const CODE: Record<ProviderId, string> = { paystack: "P", daraja: "D", flutterwave: "F" };
export const PROVIDER_NAME: Record<ProviderId, string> = { paystack: "Paystack", daraja: "M-Pesa (Safaricom)", flutterwave: "Flutterwave" };

export type Charge = { email: string; name: string; amountKes: number; metadata: Record<string, unknown> };
export type Started = { provider: ProviderId; reference: string; text?: string | null; checkoutId?: string; url?: string };
export type Status = {
  status: "success" | "failed" | "pending";
  message: string;
  amountKes?: number;
  channel?: string;
  metadata?: Record<string, unknown> | null;
};

const READY: Record<ProviderId, () => boolean> = { paystack: paystackReady, daraja: darajaReady, flutterwave: flutterwaveReady };

export function newReference(p: ProviderId) {
  return `SFN-${CODE[p]}-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}
/** References made before providers existed have no code and are Paystack's. */
export function providerOf(reference: string): ProviderId {
  const c = /^SFN-([PDF])-/.exec(reference)?.[1];
  return c === "D" ? "daraja" : c === "F" ? "flutterwave" : "paystack";
}
export const validReference = (r: string) => /^SFN-[A-Z0-9-]{6,40}$/.test(r);
export const validCheckoutId = (c: string) => /^ws_CO_[A-Za-z0-9_]{6,80}$/.test(c);

function order(method: "mpesa" | "card"): ProviderId[] {
  const first: ProviderId[] = method === "mpesa" && process.env.MPESA_PROVIDER === "daraja" ? ["daraja", "paystack"] : ["paystack"];
  return [...first, "flutterwave"].filter((p, i, a) => a.indexOf(p) === i && READY[p as ProviderId]()) as ProviderId[];
}

/** "off" when no gateway is configured; "test" when every configured gateway is in test mode. */
export function paymentsMode(): "off" | "test" | "live" {
  const live = order("mpesa").concat(order("card"));
  if (!live.length) return "off";
  const test = (p: ProviderId) => (p === "paystack" ? testMode() : p === "daraja" ? darajaTest() : flutterwaveTest());
  return live.every(test) ? "test" : "live";
}
export const primaryName = (method: "mpesa" | "card") => PROVIDER_NAME[order(method)[0] ?? "paystack"];

/** Tries each gateway in order; a refusal (4xx) stops, an outage (5xx) moves to the backup. */
async function failover<T>(method: "mpesa" | "card", run: (p: ProviderId) => Promise<T>): Promise<T> {
  const list = order(method);
  if (!list.length) throw new GatewayError("Payments are not connected yet: no payment gateway keys are set.", 503);
  let last: unknown;
  for (const p of list) {
    try { return await run(p); }
    catch (e) {
      last = e;
      const status = e instanceof GatewayError ? e.status : 502;
      if (status < 500) throw e;
      console.warn(`[payments] ${p} failed (${status}), trying the next gateway`);
    }
  }
  throw last instanceof GatewayError ? last : new GatewayError("The payment could not be started.");
}

export function startMpesa(c: Charge & { phone: string; origin: string }): Promise<Started> {
  return failover("mpesa", async (p) => {
    const reference = newReference(p);
    if (p === "daraja") {
      const r = await stkPush({ phone: c.phone, amountKes: c.amountKes, reference, callbackUrl: `${c.origin}/api/daraja/callback/${process.env.DARAJA_CALLBACK_TOKEN}` });
      return { provider: p, reference, checkoutId: r.checkoutId, text: r.text };
    }
    if (p === "flutterwave") {
      await flwMpesa({ email: c.email, name: c.name, reference, amountKes: c.amountKes, phone: c.phone, meta: c.metadata });
      return { provider: p, reference, text: null };
    }
    const r = await chargeMpesa({ email: c.email, amountKes: c.amountKes, reference, phone: c.phone, metadata: c.metadata });
    return { provider: p, reference: r.reference ?? reference, text: r.display_text ?? null };
  });
}

export function startCard(c: Charge & { origin: string }): Promise<Started> {
  return failover("card", async (p) => {
    const reference = newReference(p);
    const callbackUrl = `${c.origin}/booking/${reference}`;
    if (p === "flutterwave") {
      const r = await flwCard({ email: c.email, name: c.name, reference, amountKes: c.amountKes, callbackUrl, meta: c.metadata });
      return { provider: p, reference, url: r.url };
    }
    const r = await initCard({ email: c.email, amountKes: c.amountKes, reference, metadata: c.metadata, callbackUrl });
    return { provider: p, reference: r.reference, url: r.authorization_url };
  });
}

const PAYSTACK_STATUS: Record<string, Status["status"]> = { success: "success", failed: "failed", abandoned: "failed", reversed: "failed" };

/** How a payment stands, asked of the gateway that took it. Daraja needs its CheckoutRequestID too. */
export async function paymentStatus(reference: string, checkoutId?: string | null): Promise<Status> {
  const p = providerOf(reference);
  if (!READY[p]()) throw new GatewayError("Payments are not connected on this preview.", 503);
  if (p === "daraja") {
    if (!checkoutId || !validCheckoutId(checkoutId)) throw new GatewayError("This M-Pesa request cannot be looked up without its checkout id.", 400);
    return stkQuery(checkoutId);
  }
  if (p === "flutterwave") {
    const v = await flwVerify(reference);
    return {
      status: v.status === "successful" ? "success" : v.status === "failed" ? "failed" : "pending",
      message: v.processor_response ?? "", amountKes: v.amount, channel: v.payment_type === "mpesa" ? "M-Pesa" : v.payment_type, metadata: v.meta ?? null,
    };
  }
  const v = await verify(reference);
  return {
    status: PAYSTACK_STATUS[v.status] ?? "pending", message: v.gateway_response,
    amountKes: v.amount / 100, channel: v.channel === "mobile_money" ? "M-Pesa" : v.channel, metadata: v.metadata,
  };
}
