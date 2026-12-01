import Link from "next/link";
import { Suspense } from "react";
import { bookingByRef, settle, type Settled } from "@/lib/bookings/store";
import { listingBySlug } from "@/lib/catalog/store";
import { money } from "@/lib/catalog/quote";
import { PROVIDER_NAME, providerOf, validReference } from "@/lib/payments/provider";
import "../../hub.css";

export const metadata = { title: "Your booking request · Safarinet", robots: { index: false } };

async function Status({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { ref } = await params;
  const c = (await searchParams).c;
  if (!validReference(ref)) return <p>That booking reference is not valid.</p>;
  let v: Settled;
  try { v = await settle(ref, { checkoutId: typeof c === "string" ? c : null }); }
  catch (e) {
    if ((e as { status?: number }).status === 503) return <p>Payments are not connected on this preview, so there is nothing to look up.</p>;
    return <p>We could not find a payment with reference <span className="nums">{ref}</span>. If you were charged, contact us with this reference.</p>;
  }

  // The stored booking first; the gateway's copy of the metadata covers a row that was never written.
  const b = v.booking ?? await bookingByRef(ref);
  const gm = (v.gateway?.metadata ?? {}) as Record<string, string | number>;
  const md = {
    listing: b?.listingSlug ?? gm.listing, date: b?.startDate ?? gm.date,
    guests: b?.guests ?? gm.guests, total_kes: b?.totalKes ?? gm.total_kes,
  };
  const amountKes = v.payment?.paidKes ?? v.gateway?.amountKes;
  const channel = v.payment?.channel ?? v.gateway?.channel;
  const l = await listingBySlug(String(md.listing ?? ""));
  const paid = v.status === "success";
  const failed = v.status === "failed";
  return (
    <>
      <p className={`state state--${paid ? "ok" : "wait"}`}>{paid ? "Deposit received" : failed ? "Payment not completed" : "Waiting for payment"}</p>
      <h1 className="listing__title">{paid ? "Request sent to the operator." : failed ? "Nothing was taken." : "We have not received the deposit yet."}</h1>
      <dl className="sum">
        <div><dt>Reference</dt><dd className="nums">{ref}</dd></div>
        {l && <div><dt>Listing</dt><dd>{l.title}</dd></div>}
        {md.date && <div><dt>Start date</dt><dd className="nums">{String(md.date)}</dd></div>}
        {md.guests && <div><dt>Guests</dt><dd className="nums">{String(md.guests)}</dd></div>}
        {amountKes != null && <div><dt>Deposit</dt><dd className="nums">{money(amountKes)}{channel ? ` · ${channel}` : ""}</dd></div>}
        <div><dt>Paid through</dt><dd>{PROVIDER_NAME[providerOf(ref)]}</dd></div>
        {md.total_kes && <div><dt>Total</dt><dd className="nums">{money(Number(md.total_kes))}</dd></div>}
      </dl>
      {paid && (
        <ol className="co__steps">
          <li>The operator has 24 hours to confirm.</li>
          <li>If they decline or do not answer, the deposit is refunded in full.</li>
          <li>We will tell you by email and WhatsApp either way.</li>
        </ol>
      )}
      <p className="bookbox__fine">
        This is a preview: the listing is sample data, and the operator notification and the 24-hour refund timer are not built yet.
        {!paid && !failed && " If you just approved the M-Pesa prompt, refresh this page in a moment."}
      </p>
      {l && <p><a className="btn btn--ghost" href={`/explore/${l.hub}/${l.dest}`}>Back to the map</a></p>}
    </>
  );
}

export default function BookingPage({ params, searchParams }: PageProps<"/booking/[ref]">) {
  return (
    <div className="page">
      <header className="pbar">
        <Link className="xbar__mark" href="/" aria-label="Safarinet home">
          <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path d="M3 24 L12 11 L17 17.5 L21 12.5 L29 24 Z" fill="currentColor" /></svg>
          <span>Safarinet</span>
        </Link>
      </header>
      <main className="book book--status">
        <Suspense fallback={<p className="muted">Checking your payment…</p>}>
          <Status params={params} searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
