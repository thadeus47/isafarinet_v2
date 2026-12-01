import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Photo from "@/components/catalog/Photo";
import { fromLabel, haversine } from "@/lib/geo/distance";
import { fromPrice } from "@/lib/catalog/listings";
import { allListings } from "@/lib/catalog/store";
import { HUBS, destsOf, hubById } from "@/lib/catalog/places";
import Price from "@/components/catalog/Price";
import DestStrip from "@/components/explore/DestStrip";

export function generateStaticParams() {
  return HUBS.map((h) => ({ hub: h.id }));
}

export async function generateMetadata({ params }: PageProps<"/explore/[hub]">) {
  const h = hubById((await params).hub);
  return h ? { title: `${h.town}, ${h.name} · Safarinet` } : {};
}

// The panel frame renders at once; its contents stream in, so navigation stays instant.
export default function HubPage({ params }: PageProps<"/explore/[hub]">) {
  return (
    <section className="xpanel is-hub" aria-labelledby="x-title">
      <Suspense fallback={<p className="xpanel__lede" role="status">Loading…</p>}>
        <HubPanel params={params} />
      </Suspense>
    </section>
  );
}

async function HubPanel({ params }: { params: PageProps<"/explore/[hub]">["params"] }) {
  const hub = hubById((await params).hub);
  if (!hub) notFound();
  const dests = destsOf(hub.id);
  const listings = await allListings();
  const listingsAt = (slug: string) => listings.filter((l) => l.dest === slug);
  const far = Math.max(...dests.map((d) => haversine(hub, d)));
  return (
    <>
      <p className="label">{hub.name}</p>
      <h1 id="x-title" className="xpanel__title">{hub.town}</h1>
      <p className="xpanel__lede nums">{dests.length} places within {Math.ceil(far / 5) * 5} km. Pick one to see stays and tours around it.</p>
      <DestStrip hub={hub.id} count={dests.length}>
        {dests.map((d, i) => (
          <li key={d.slug}>
            <Link href={`/explore/${hub.id}/${d.slug}`} data-hl={d.slug}>
              <Photo k={`dest-${d.slug}`} alt={d.name} sizes="120px" className="destlist__photo" />
              <span className="destlist__body">
                <strong><span className="destlist__n nums" aria-hidden="true">{i + 1}</span>{d.name}</strong>
                <span className="nums">{fromLabel(haversine(hub, d), hub.town)}</span>
                <span className="nums">from <Price kes={fromPrice(listingsAt(d.slug))} /> <small>sample</small></span>
              </span>
            </Link>
          </li>
        ))}
      </DestStrip>
      <p className="xpanel__fine">Places and distances are real. Prices are sample data until local partners sign.</p>
    </>
  );
}
