// Bookings and payments in Postgres (Payload). Two entry points:
//   recordStarted()  when a pay route has started a charge: a pending booking
//                    with its price frozen, plus a pending payment row.
//   settle()         when anything says the payment may have moved (a webhook,
//                    the Daraja callback, the status poll, the status page). It
//                    never trusts the caller: it asks the gateway that took the
//                    money, checks the amount, and only then moves the booking
//                    on. Keyed on the reference, so running it twice is harmless.
import "server-only";
import config from "@payload-config";
import { getPayload } from "payload";
import { DEPOSIT_RATE } from "@/lib/catalog/quote";
import { getFx } from "@/lib/catalog/fx";
import { paymentStatus, type ProviderId, type Started, type Status } from "@/lib/payments/provider";
import type { BookingRequest } from "@/lib/payments/request";
import { quote } from "@/lib/catalog/quote";
import type { Booking, Payment } from "@/payload-types";

const db = () => getPayload({ config });

export async function recordStarted(r: BookingRequest, method: "mpesa" | "card", started: Started) {
  const payload = await db();
  const q = quote(r.listing, { optionId: r.optionId, guests: r.guests, nights: r.nights });
  const option = r.listing.options.find((o) => o.id === r.optionId);
  const listingDoc = (await payload.find({ collection: "listings", where: { slug: { equals: r.listing.slug } }, limit: 1, depth: 0, select: {} })).docs[0];
  const fx = (await getFx().catch(() => null))?.kesPerUsd;
  const booking = await payload.create({
    collection: "bookings",
    data: {
      ref: started.reference, status: "pending_payment",
      listing: listingDoc?.id, listingSlug: r.listing.slug, listingTitle: r.listing.title,
      optionCode: r.optionId, optionName: option?.name ?? r.optionId,
      startDate: r.date, nights: r.nights, guests: r.guests,
      guestName: r.name, guestEmail: r.email, guestPhone: r.phone || undefined,
      totalKes: r.total, depositKes: r.deposit, balanceKes: r.total - r.deposit,
      depositRate: DEPOSIT_RATE, fxKesPerUsd: fx ?? undefined, sample: r.listing.sample,
      quoteLines: q.ok ? q.lines : null,
      method, provider: started.provider,
    },
  });
  await payload.create({
    collection: "payments",
    data: {
      reference: started.reference, status: "pending", booking: booking.id,
      provider: started.provider, method, checkoutId: started.checkoutId,
      amountKes: r.deposit,
    },
  });
  return booking;
}

async function paymentBy(field: "reference" | "checkoutId", value: string): Promise<Payment | undefined> {
  const payload = await db();
  return (await payload.find({ collection: "payments", where: { [field]: { equals: value } }, limit: 1, depth: 0 })).docs[0];
}

export type Settled = { status: Status["status"]; message: string; payment?: Payment; booking?: Booking; gateway?: Status };

/**
 * Asks the gateway how the payment stands and records it.
 * `event` is the already-verified webhook body, kept for the audit trail.
 */
export async function settle(reference: string, opts: { checkoutId?: string | null; event?: unknown } = {}): Promise<Settled> {
  const payload = await db();
  const payment = await paymentBy("reference", reference);
  if (payment?.status === "success") {
    const booking = typeof payment.booking === "object" ? payment.booking ?? undefined
      : payment.booking ? await payload.findByID({ collection: "bookings", id: payment.booking, depth: 0 }) : undefined;
    return { status: "success", message: payment.message ?? "", payment, booking };
  }

  // The stored checkout id wins: a caller-supplied one could point at someone else's paid prompt.
  const gateway = await paymentStatus(reference, payment ? payment.checkoutId : opts.checkoutId);
  if (!payment) {
    // The charge started but its row was never written (the database was down at the time).
    // The gateway is the record of truth; flag it loudly so staff can reconcile it by hand.
    console.error(`[bookings] no payment row for ${reference}; gateway says ${gateway.status}`, gateway.metadata ?? {});
    return { status: gateway.status, message: gateway.message, gateway };
  }
  if (gateway.status === "pending") return { status: "pending", message: gateway.message, payment, gateway };

  const booking = payment.booking
    ? await payload.findByID({ collection: "bookings", id: typeof payment.booking === "object" ? payment.booking.id : payment.booking, depth: 0 })
    : undefined;

  // Daraja's query reports no amount, but an STK push can only be paid in the amount we sent,
  // and the checkout id above is our stored one, so a success there is the full deposit.
  const paidKes = gateway.amountKes ?? (payment.provider === "daraja" && payment.checkoutId ? payment.amountKes : undefined);
  // Paid, but not what we asked for: never confirm on a short (or tampered) amount.
  const short = gateway.status === "success" && (paidKes === undefined || paidKes < payment.amountKes);
  const status = gateway.status === "success" && !short ? "success" : "failed";
  const message = short ? `Paid ${paidKes ?? "an unknown amount"} KES, expected ${payment.amountKes} KES` : gateway.message;
  if (short) console.error(`[bookings] ${reference}: ${message}`);

  const updated = await payload.update({
    collection: "payments", id: payment.id, overrideAccess: true,
    data: {
      status, message, paidKes, channel: gateway.channel,
      settledAt: new Date().toISOString(),
      ...(opts.event !== undefined ? { lastEvent: opts.event as Record<string, unknown> } : {}),
    },
  });

  let b = booking;
  if (status === "success" && booking?.status === "pending_payment") {
    // Phase 4 starts the 24-hour partner workflow here (TECHNICAL-PLAN §3).
    b = await payload.update({ collection: "bookings", id: booking.id, data: { status: "awaiting_partner" } });
  }
  return { status, message, payment: updated, booking: b, gateway };
}

/** Daraja's callback names the CheckoutRequestID, not our reference. */
export async function referenceForCheckout(checkoutId: string) {
  return (await paymentBy("checkoutId", checkoutId))?.reference;
}

export async function bookingByRef(ref: string) {
  const payload = await db();
  return (await payload.find({ collection: "bookings", where: { ref: { equals: ref } }, limit: 1, depth: 0 })).docs[0];
}

export type { ProviderId };
