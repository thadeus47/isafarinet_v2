// The catalog as pages read it: listings from Payload, mapped to the Listing
// type the components already use. Cached under one tag; editing a listing in
// /admin marks it stale (collections/Listings.ts), so pages refresh on their
// next visit without a redeploy.
import "server-only";
import config from "@payload-config";
import { cacheLife, cacheTag } from "next/cache";
import { getPayload } from "payload";
import { CATALOG_TAG } from "@/collections/Listings";
import type { Listing as ListingDoc } from "@/payload-types";
import type { RegionId } from "@/lib/geo/world";
import { toMapListing, type Listing, type MapListing } from "./listings";

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function fromDoc(d: ListingDoc): Listing {
  return {
    slug: d.slug, kind: d.kind, title: d.title,
    dest: d.dest, hub: d.hub, region: d.region as RegionId,
    lat: d.lat, lon: d.lon, km: d.km,
    blurb: d.blurb, facts: d.facts ?? [],
    options: (d.options ?? []).map((o) => ({
      id: o.code, name: o.name, basis: o.basis, price: o.price, cap: o.cap,
      includes: o.includes ?? [], media: o.media ?? "",
    })),
    gallery: strings(d.gallery),
    pano: d.pano || undefined,
    reviews: (d.reviews ?? []).map((r) => ({ name: r.name, from: r.from, rating: r.rating, month: r.month, text: r.text })),
    rating: d.rating ?? 0,
    duration: d.duration || undefined,
    sample: d.sample ?? true,
    full: strings(d.fullDates),
  };
}

export async function allListings(): Promise<Listing[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("days");
  const payload = await getPayload({ config });
  const r = await payload.find({ collection: "listings", pagination: false, depth: 0, sort: "slug" });
  // Throwing keeps a failed or empty read out of the cache; returning [] would
  // be cached for days and make every listing look missing.
  if (r.docs.length === 0) throw new Error("Catalog read returned no listings");
  return r.docs.map(fromDoc);
}

export const listingBySlug = async (slug: string) => (await allListings()).find((l) => l.slug === slug);
export const listingsAt = async (dest: string) => (await allListings()).filter((l) => l.dest === dest);
export const mapListings = async (): Promise<MapListing[]> => (await allListings()).map(toMapListing);
