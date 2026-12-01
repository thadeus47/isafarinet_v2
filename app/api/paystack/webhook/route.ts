import { settle } from "@/lib/bookings/store";
import { validSignature } from "@/lib/payments/paystack";

// Paystack calls this on charge.success and friends. The signature is checked
// against the raw body before anything is trusted, and even then settle() asks
// Paystack for the payment rather than believing the body. Keyed on the
// reference, so a retried event is harmless.
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  const event = JSON.parse(raw) as { event: string; data?: { reference?: string; status?: string; channel?: string } };
  const reference = event.data?.reference;
  console.info("[paystack]", event.event, reference, event.data?.status, event.data?.channel);
  if (!reference || !event.event.startsWith("charge.")) return new Response("ok");
  try {
    const s = await settle(reference, { event });
    console.info("[paystack] settled", reference, s.status, s.booking?.status ?? "no booking");
  } catch (e) {
    // A 5xx makes Paystack retry later, when the database or gateway is back.
    console.error("[paystack] could not settle", reference, e);
    return new Response("Retry later", { status: 503 });
  }
  return new Response("ok");
}
