import { validHash } from "@/lib/payments/flutterwave";

// Flutterwave sends the secret hash from the dashboard in verif-hash. As with
// Paystack, the event is logged only until bookings are stored.
export async function POST(request: Request) {
  if (!validHash(request.headers.get("verif-hash"))) return new Response("Invalid signature", { status: 401 });
  const event = await request.json().catch(() => null) as { event?: string; data?: { tx_ref?: string; status?: string; payment_type?: string } } | null;
  console.info("[flutterwave]", event?.event, event?.data?.tx_ref, event?.data?.status, event?.data?.payment_type);
  return new Response("ok");
}
