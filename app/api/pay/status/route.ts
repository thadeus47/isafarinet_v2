import { settle } from "@/lib/bookings/store";
import { GatewayError } from "@/lib/payments/errors";
import { validReference } from "@/lib/payments/provider";

// Polled by checkout while the guest answers the M-Pesa prompt. Settling here
// as well as in the webhooks means a booking moves on even if a webhook is lost.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const reference = q.get("reference") ?? "";
  if (!validReference(reference)) return Response.json({ error: "Unknown reference." }, { status: 400 });
  try {
    const v = await settle(reference, { checkoutId: q.get("checkout") });
    return Response.json({ status: v.status, message: v.message });
  } catch (e) {
    const err = e instanceof GatewayError ? e : new GatewayError("Could not check the payment.");
    return Response.json({ error: err.message }, { status: err.status });
  }
}
