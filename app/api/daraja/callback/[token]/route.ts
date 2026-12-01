import { timingSafeEqual } from "node:crypto";
import { referenceForCheckout, settle } from "@/lib/bookings/store";

// Daraja posts the STK result here. It is not signed, so the URL carries a
// secret token, and nothing here is trusted on its own: settle() asks Daraja
// directly (stkQuery) before recording anything.
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const want = Buffer.from(process.env.DARAJA_CALLBACK_TOKEN ?? "");
  const got = Buffer.from((await params).token);
  if (!want.length || want.length !== got.length || !timingSafeEqual(want, got)) return new Response("Not found", { status: 404 });
  const body = await request.json().catch(() => null) as { Body?: { stkCallback?: { CheckoutRequestID?: string; ResultCode?: number; ResultDesc?: string } } } | null;
  const cb = body?.Body?.stkCallback;
  console.info("[daraja]", cb?.CheckoutRequestID, cb?.ResultCode, cb?.ResultDesc);
  if (cb?.CheckoutRequestID) {
    try {
      const reference = await referenceForCheckout(cb.CheckoutRequestID);
      if (reference) {
        const s = await settle(reference, { checkoutId: cb.CheckoutRequestID, event: body });
        console.info("[daraja] settled", reference, s.status, s.booking?.status ?? "no booking");
      } else console.error("[daraja] no payment row for", cb.CheckoutRequestID);
    } catch (e) {
      // Daraja does not retry; the status poll and the status page settle it instead.
      console.error("[daraja] could not settle", cb.CheckoutRequestID, e);
    }
  }
  // Daraja expects this exact acknowledgement.
  return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
