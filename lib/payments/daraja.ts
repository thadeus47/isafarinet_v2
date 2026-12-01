// Daraja, Safaricom's own M-Pesa API, server side only (PRD: direct M-Pesa).
// Lower fees and more control than going through Paystack, at the cost of
// running the STK push ourselves. Env:
//   DARAJA_ENV              sandbox (default) or production
//   DARAJA_CONSUMER_KEY, DARAJA_CONSUMER_SECRET
//   DARAJA_SHORTCODE        paybill or head-office number
//   DARAJA_PASSKEY          the Lipa na M-Pesa Online passkey
//   DARAJA_TILL             optional: a till number, which switches to Buy Goods
//   DARAJA_CALLBACK_TOKEN   a long random string; Daraja does not sign callbacks
import "server-only";
import { GatewayError } from "./errors";

const base = () => (process.env.DARAJA_ENV === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke");

export const darajaReady = () => Boolean(
  process.env.DARAJA_CONSUMER_KEY && process.env.DARAJA_CONSUMER_SECRET && process.env.DARAJA_SHORTCODE && process.env.DARAJA_PASSKEY && process.env.DARAJA_CALLBACK_TOKEN,
);
export const darajaTest = () => process.env.DARAJA_ENV !== "production";

let token: { value: string; exp: number } | null = null;

async function auth() {
  if (token && token.exp > Date.now()) return token.value;
  const basic = Buffer.from(`${process.env.DARAJA_CONSUMER_KEY}:${process.env.DARAJA_CONSUMER_SECRET}`).toString("base64");
  const r = await fetch(`${base()}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${basic}` }, cache: "no-store" });
  const j = await r.json().catch(() => null) as { access_token?: string; expires_in?: string } | null;
  if (!r.ok || !j?.access_token) throw new GatewayError("M-Pesa could not be reached. Please try again in a minute.", 502);
  // Refresh a minute early so a token never expires mid-request.
  token = { value: j.access_token, exp: Date.now() + (Number(j.expires_in ?? 3599) - 60) * 1000 };
  return token.value;
}

/** YYYYMMDDHHmmss in Nairobi time, which is what Daraja signs against. */
function stamp() {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const v = (t: string) => p.find((x) => x.type === t)!.value;
  return `${v("year")}${v("month")}${v("day")}${v("hour")}${v("minute")}${v("second")}`;
}
function password(ts: string) {
  return Buffer.from(`${process.env.DARAJA_SHORTCODE}${process.env.DARAJA_PASSKEY}${ts}`).toString("base64");
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(base() + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${await auth()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body), cache: "no-store",
  });
  const j = await r.json().catch(() => null) as (T & { errorMessage?: string; errorCode?: string }) | null;
  if (!j) throw new GatewayError(`M-Pesa returned ${r.status}.`, 502);
  // "The transaction is being processed" comes back as an error while the guest decides.
  if (!r.ok && j.errorCode !== "500.001.1001") throw new GatewayError(j.errorMessage || `M-Pesa returned ${r.status}.`, r.status >= 500 ? 502 : 400);
  return j;
}

/** Sends the STK prompt. `phone` is +2547XXXXXXXX or +2541XXXXXXXX. */
export async function stkPush(i: { phone: string; amountKes: number; reference: string; callbackUrl: string }) {
  const ts = stamp();
  const till = process.env.DARAJA_TILL;
  const msisdn = i.phone.replace(/^\+/, "");
  const r = await post<{ CheckoutRequestID: string; ResponseCode: string; CustomerMessage?: string; ResponseDescription?: string }>("/mpesa/stkpush/v1/processrequest", {
    BusinessShortCode: process.env.DARAJA_SHORTCODE, Password: password(ts), Timestamp: ts,
    TransactionType: till ? "CustomerBuyGoodsOnline" : "CustomerPayBillOnline",
    Amount: Math.round(i.amountKes), PartyA: msisdn, PartyB: till || process.env.DARAJA_SHORTCODE, PhoneNumber: msisdn,
    CallBackURL: i.callbackUrl,
    // Shown on the guest's phone: at most 12 and 13 characters.
    AccountReference: i.reference.replace(/^SFN-D-/, "").slice(0, 12), TransactionDesc: "Safarinet dep",
  });
  if (r.ResponseCode !== "0") throw new GatewayError(r.ResponseDescription || "M-Pesa did not accept the request.", 400);
  return { checkoutId: r.CheckoutRequestID, text: r.CustomerMessage ?? null };
}

/** Asks Daraja how a prompt ended. Trusted over the callback, which is unsigned. */
export async function stkQuery(checkoutId: string) {
  const ts = stamp();
  const r = await post<{ ResultCode?: string | number; ResultDesc?: string; errorCode?: string }>("/mpesa/stkpushquery/v1/query", {
    BusinessShortCode: process.env.DARAJA_SHORTCODE, Password: password(ts), Timestamp: ts, CheckoutRequestID: checkoutId,
  });
  if (r.errorCode === "500.001.1001" || r.ResultCode === undefined) return { status: "pending" as const, message: "Waiting for the PIN" };
  const code = String(r.ResultCode);
  return { status: code === "0" ? "success" as const : "failed" as const, message: r.ResultDesc ?? "" };
}
