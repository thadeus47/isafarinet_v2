import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Checkout from "@/components/checkout/Checkout";
import { kmLabel } from "@/lib/geo/distance";
import { KIND_LABEL } from "@/lib/catalog/listings";
import { allListings, listingBySlug } from "@/lib/catalog/store";
import { destBySlug } from "@/lib/catalog/places";
import { paymentsMode, primaryName } from "@/lib/payments/provider";
import "../../hub.css";

export async function generateStaticParams() {
  return (await allListings()).map((l) => ({ slug: l.slug }));
}

export const metadata = { title: "Request to book · Safarinet", robots: { index: false } };

// The page chrome renders at once; the request streams in, so navigation stays instant.
export default function BookPage({ params }: PageProps<"/book/[slug]">) {
  return (
    <div className="page">
      <Suspense fallback={<main className="book"><p className="muted" role="status">Loading…</p></main>}>
        <Book params={params} />
      </Suspense>
    </div>
  );
}

async function Book({ params }: { params: PageProps<"/book/[slug]">["params"] }) {
  const l = await listingBySlug((await params).slug);
  if (!l) notFound();
  const dest = destBySlug(l.dest)!;
  const payments = paymentsMode();
  const gateways = { mpesa: primaryName("mpesa"), card: primaryName("card") };
  return (
    <>
      <header className="pbar">
        <Link className="xbar__mark" href="/" aria-label="Safarinet home">
          <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path d="M3 24 L12 11 L17 17.5 L21 12.5 L29 24 Z" fill="currentColor" /></svg>
          <span>Safarinet</span>
        </Link>
        <a className="pbar__back" href={`/listing/${l.slug}`}>← Back to {l.title.split(",")[0]}</a>
      </header>
      <main className="book">
        {l.sample && <p className="tag">Sample listing</p>}
        <h1 className="listing__title">Request to book</h1>
        <p className="listing__meta">{l.title} · {KIND_LABEL[l.kind]} · {kmLabel(l.km)} from {dest.name}</p>
        <Suspense fallback={<p className="muted">Loading your request…</p>}>
          <Checkout listing={l} payments={payments} gateways={gateways} />
        </Suspense>
      </main>
    </>
  );
}
