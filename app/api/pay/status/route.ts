import { GatewayError } from "@/lib/payments/errors";
import { paymentStatus, validReference } from "@/lib/payments/provider";

// Polled by checkout while the guest answers the M-Pesa prompt.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const reference = q.get("reference") ?? "";
  if (!validReference(reference)) return Response.json({ error: "Unknown reference." }, { status: 400 });
  try {
    const v = await paymentStatus(reference, q.get("checkout"));
    return Response.json({ status: v.status, message: v.message });
  } catch (e) {
    const err = e instanceof GatewayError ? e : new GatewayError("Could not check the payment.");
    return Response.json({ error: err.message }, { status: err.status });
  }
}
