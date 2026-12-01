import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Photo from "@/components/catalog/Photo";
import { haversine, kmLabel } from "@/lib/geo/distance";
import { isStay, KIND_LABEL, type Listing } from "@/lib/catalog/listings";
import { listingsAt } from "@/lib/catalog/store";
import { DESTINATIONS, destBySlug, destsOf, hubById } from "@/lib/catalog/places";
import Price from "@/components/catalog/Price";

export function generateStaticParams() {
  return DESTINATIONS.map((d) => ({ hub: d.hub, dest: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/explore/[hub]/[dest]">) {
  const d = destBySlug((await params).dest);
  return d ? { title: `Stays and tours near ${d.name} · Safarinet` } : {};
}

const unit = (l: Listing) => {
  const b = l.options[0].basis;
  return b === "room_night" ? "night" : b === "group" ? "group" : "person";
};

function Row({ l }: { l: Listing }) {
  const from = Math.min(...l.options.map((o) => o.price));
  return (
    <li>
      {/* A full page load: the detail page is a plain page and should not keep the map running behind it. */}
      <a href={`/listing/${l.slug}`} className="lrow" data-hl={l.slug}>
        <Photo k={l.gallery[0]} alt="" sizes="96px" className="lrow__photo" />
        <span className="lrow__body">
          <strong>{l.title.split(",")[0]}</strong>
          <span className="lrow__meta nums">{KIND_LABEL[l.kind]} · {kmLabel(l.km)} away · ★ {l.rating.toFixed(1)}{l.pano ? " · 360°" : ""}</span>
          <span className="lrow__price nums">from <Price kes={from} /> <small>/ {unit(l)}</small></span>
        </span>
      </a>
    </li>
  );
}

// The panel frame renders at once; its contents stream in, so navigation stays instant.
export default function DestPage({ params }: PageProps<"/explore/[hub]/[dest]">) {
  return (
    <section className="xpanel is-dest" aria-labelledby="x-title">
      <Suspense fallback={<PanelLoading />}>
        <DestPanel params={params} />
      </Suspense>
    </section>
  );
}

function PanelLoading() {
  return <p className="xpanel__lede" role="status">Loading…</p>;
}

async function DestPanel({ params }: { params: PageProps<"/explore/[hub]/[dest]">["params"] }) {
  const { hub: hubId, dest: slug } = await params;
  const dest = destBySlug(slug), hub = hubById(hubId);
  if (!dest || !hub || dest.hub !== hub.id) notFound();
  const ls = await listingsAt(dest.slug);
  const stays = ls.filter((l) => isStay(l.kind)), exps = ls.filter((l) => !isStay(l.kind));
  // Step through the places around the same town without going back; the map flies between them.
  const sibs = destsOf(hub.id), at = sibs.findIndex((d) => d.slug === dest.slug), n = sibs.length;
  const prev = sibs[(at - 1 + n) % n], next = sibs[(at + 1) % n];
  return (
    <>
      <div className="xpanel__top">
        <Link href={`/explore/${hub.id}`} className="xpanel__back">← {hub.town}</Link>
        {n > 1 && (
          <nav className="xstep" aria-label={`Places near ${hub.town}`}>
            <Link href={`/explore/${hub.id}/${prev.slug}`} rel="prev" aria-label={`Previous place: ${prev.name}`} title={`${prev.name} (← key)`}>‹</Link>
            <span className="xstep__n nums">{at + 1} of {n}</span>
            <Link href={`/explore/${hub.id}/${next.slug}`} rel="next" aria-label={`Next place: ${next.name}`} title={`${next.name} (→ key)`}>›</Link>
          </nav>
        )}
      </div>
      <Photo k={`dest-${dest.slug}`} alt={dest.name} sizes="(max-width: 860px) 100vw, 26rem" className="xpanel__hero" priority />
      <h1 id="x-title" className="xpanel__title">{dest.name}</h1>
      <p className="xpanel__lede">{dest.line}</p>
      <p className="xpanel__fact nums">{kmLabel(haversine(hub, dest))} from {hub.town}</p>

      <h2 className="xpanel__h"><span>Stays</span><small>{stays.length} sample listings</small></h2>
      <ul className="lrows">{stays.map((l) => <Row key={l.slug} l={l} />)}</ul>

      <h2 className="xpanel__h"><span>Tours and activities</span><small>{exps.length} sample listings</small></h2>
      <ul className="lrows">{exps.map((l) => <Row key={l.slug} l={l} />)}</ul>

      <p className="xpanel__fine">Every stay, tour, price and review here is sample data. Positions on the map are illustrative.</p>
    </>
  );
}
