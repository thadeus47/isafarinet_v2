import { timingSafeEqual } from "node:crypto";

// Daraja posts the STK result here. It is not signed, so the URL carries a
// secret token, and nothing here is trusted on its own: status checks ask
// Daraja directly (stkQuery). Like the Paystack webhook, the result is only
// logged until bookings are stored (TECHNICAL-PLAN: bookingWorkflow).
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const want = Buffer.from(process.env.DARAJA_CALLBACK_TOKEN ?? "");
  const got = Buffer.from((await params).token);
  if (!want.length || want.length !== got.length || !timingSafeEqual(want, got)) return new Response("Not found", { status: 404 });
  const body = await request.json().catch(() => null) as { Body?: { stkCallback?: { CheckoutRequestID?: string; ResultCode?: number; ResultDesc?: string } } } | null;
  const cb = body?.Body?.stkCallback;
  console.info("[daraja]", cb?.CheckoutRequestID, cb?.ResultCode, cb?.ResultDesc);
  // Daraja expects this exact acknowledgement.
  return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
