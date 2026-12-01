import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Photo from "@/components/catalog/Photo";
import BookingBox from "@/components/listing/BookingBox";
import Gallery from "@/components/listing/Gallery";
import PanoLazy from "@/components/listing/PanoLazy";
import SatHero from "@/components/listing/SatHero";
import { kmLabel } from "@/lib/geo/distance";
import { mediaSrc } from "@/lib/catalog/media";
import { isStay, KIND_LABEL } from "@/lib/catalog/listings";
import { allListings, listingBySlug } from "@/lib/catalog/store";
import { destBySlug, hubById } from "@/lib/catalog/places";
import "../../hub.css";
import Price from "@/components/catalog/Price";

export async function generateStaticParams() {
  return (await allListings()).map((l) => ({ slug: l.slug }));
}

export async function generateMetadata({ params }: PageProps<"/listing/[slug]">) {
  const l = await listingBySlug((await params).slug);
  return l ? { title: `${l.title} · Safarinet`, description: l.blurb } : {};
}

const BASIS = { room_night: "per room, per night", person: "per person", group: "per group" } as const;

// The page chrome renders at once; the listing streams in, so navigation stays instant.
export default function ListingPage({ params }: PageProps<"/listing/[slug]">) {
  return (
    <div className="page">
      <Suspense fallback={<PageLoading />}>
        <Listing params={params} />
      </Suspense>
    </div>
  );
}

function PageLoading() {
  return (
    <>
      <header className="pbar">
        <Link className="xbar__mark" href="/" aria-label="Safarinet home">
          <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path d="M3 24 L12 11 L17 17.5 L21 12.5 L29 24 Z" fill="currentColor" /></svg>
          <span>Safarinet</span>
        </Link>
      </header>
      <main className="listing"><p className="muted" role="status">Loading…</p></main>
    </>
  );
}

async function Listing({ params }: { params: PageProps<"/listing/[slug]">["params"] }) {
  const l = await listingBySlug((await params).slug);
  if (!l) notFound();
  const dest = destBySlug(l.dest)!, hub = hubById(l.hub)!;
  const stay = isStay(l.kind);
  const pano = l.pano ? mediaSrc(l.pano) : null;
  const from = Math.min(...l.options.map((o) => o.price));

  return (
    <>
      <header className="pbar">
        <Link className="xbar__mark" href="/" aria-label="Safarinet home">
          <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path d="M3 24 L12 11 L17 17.5 L21 12.5 L29 24 Z" fill="currentColor" /></svg>
          <span>Safarinet</span>
        </Link>
        <a className="pbar__back" href={`/explore/${hub.id}/${dest.slug}`}>← Back to the map at {dest.name}</a>
      </header>

      <main className="listing">
        <div className="listing__head">
          {l.sample && <p className="tag">Sample listing</p>}
          <h1 className="listing__title">{l.title}</h1>
          <p className="listing__meta nums">
            {KIND_LABEL[l.kind]} · {kmLabel(l.km)} from {dest.name} · {hub.town}, {hub.name} · <a href="#reviews">★ {l.rating.toFixed(1)} ({l.reviews.length} {l.sample ? "sample " : ""}reviews)</a>
          </p>
        </div>

        {/* Until a listing has a single photo, its first view is the real ground it sits on. */}
        {l.gallery.some((k) => mediaSrc(k))
          ? <Gallery keys={l.gallery} title={l.title} />
          : <SatHero lat={l.lat} lon={l.lon} title={l.title} landmark={dest} price={from} basis={BASIS[l.options[0].basis]} />}

        <div className="listing__cols">
          <div className="listing__main">
            <section aria-labelledby="about">
              <h2 id="about" className="sec__title">About</h2>
              <p className="listing__blurb">{l.blurb}</p>
              <ul className="facts">
                {l.duration && <li>{l.duration}</li>}
                {l.facts.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </section>

            {l.pano && (
              <section aria-labelledby="look">
                <h2 id="look" className="sec__title">Look around</h2>
                {pano ? <PanoLazy src={pano} label={`Panorama from ${l.title}`} /> : <p className="muted">The panorama for this listing has not been generated yet.</p>}
              </section>
            )}

            <section aria-labelledby="rooms">
              <h2 id="rooms" className="sec__title">{stay ? "Rooms" : "Options"}</h2>
              <ul className="rooms">
                {l.options.map((o) => (
                  <li key={o.id} className="room">
                    <Photo k={o.media} alt={o.name} sizes="(max-width: 860px) 100vw, 18rem" className="room__photo" />
                    <div className="room__body">
                      <h3>{o.name}</h3>
                      <p className="muted">{o.basis === "room_night" ? `Sleeps ${o.cap}` : o.basis === "group" ? `Up to ${o.cap} guests` : "Join a small group"} · {o.includes.join(" · ")}</p>
                      <p className="room__price nums"><Price kes={o.price} /> <small>{BASIS[o.basis]}</small></p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="reviews-h" id="reviews">
              <h2 className="sec__title" id="reviews-h"><span>Reviews</span> <small className="tag">Sample</small></h2>
              <p className="reviews__score nums"><strong>★ {l.rating.toFixed(1)}</strong> from {l.reviews.length} {l.sample ? "sample " : ""}reviews</p>
              <ul className="reviews">
                {l.reviews.map((r, i) => (
                  <li key={i} className="review">
                    <p className="review__who"><strong>{r.name}</strong> <span className="muted">{r.from} · {r.month}</span> <span className="review__stars" aria-label={`${r.rating} out of 5`}>{"★".repeat(r.rating)}</span></p>
                    <p>{r.text}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="where">
              <h2 id="where" className="sec__title">Where it is</h2>
              <p>{kmLabel(l.km)} from {dest.name}. {dest.line}</p>
              <p><a href={`/explore/${hub.id}/${dest.slug}`}>See it on the 3D map</a> · <Link href={`/explore/${hub.id}`}>Everything around {hub.town}</Link></p>
            </section>
          </div>

          <aside className="listing__side">
            <p className="listing__from nums">from <Price kes={from} strong /> <small>{BASIS[l.options[0].basis]}</small></p>
            <BookingBox listing={l} />
          </aside>
        </div>
      </main>
    </>
  );
}
