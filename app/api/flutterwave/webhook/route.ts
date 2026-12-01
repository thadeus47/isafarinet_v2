import { settle } from "@/lib/bookings/store";
import { validHash } from "@/lib/payments/flutterwave";

// Flutterwave sends the secret hash from the dashboard in verif-hash. As with
// Paystack, settle() verifies with Flutterwave before anything is recorded.
export async function POST(request: Request) {
  if (!validHash(request.headers.get("verif-hash"))) return new Response("Invalid signature", { status: 401 });
  const event = await request.json().catch(() => null) as { event?: string; data?: { tx_ref?: string; status?: string; payment_type?: string } } | null;
  const reference = event?.data?.tx_ref;
  console.info("[flutterwave]", event?.event, reference, event?.data?.status, event?.data?.payment_type);
  if (!reference) return new Response("ok");
  try {
    const s = await settle(reference, { event });
    console.info("[flutterwave] settled", reference, s.status, s.booking?.status ?? "no booking");
  } catch (e) {
    console.error("[flutterwave] could not settle", reference, e);
    return new Response("Retry later", { status: 503 });
  }
  return new Response("ok");
}
