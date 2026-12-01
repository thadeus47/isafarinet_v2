import { validSignature } from "@/lib/payments/paystack";

// Paystack calls this on charge.success and friends. The signature is checked
// against the raw body before anything is trusted. Handling is keyed on the
// reference, so a retried event is harmless.
//
// Not built yet: storing the booking and starting the 24-hour confirm-or-refund
// workflow (TECHNICAL-PLAN: bookingWorkflow). Until then the event is logged only.
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  const event = JSON.parse(raw) as { event: string; data?: { reference?: string; status?: string; channel?: string } };
  console.info("[paystack]", event.event, event.data?.reference, event.data?.status, event.data?.channel);
  return new Response("ok");
}
