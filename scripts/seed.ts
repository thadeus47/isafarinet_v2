// Loads the SAMPLE catalog (lib/catalog/listings.ts) into Payload.
//   npm run seed
// Safe to re-run: listings are matched on slug and updated in place. A listing
// whose "sample" box was unticked in /admin is real partner data and is skipped.
import config from "@payload-config";
import { getPayload } from "payload";
import { SAMPLE_LISTINGS, sampleFullDates, type Listing } from "@/lib/catalog/listings";

const DAYS = 365;
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date());

const toData = (l: Listing) => ({
  title: l.title, slug: l.slug, kind: l.kind, sample: true,
  dest: l.dest, hub: l.hub, region: l.region, lat: l.lat, lon: l.lon, km: l.km,
  blurb: l.blurb, facts: l.facts, duration: l.duration,
  options: l.options.map((o) => ({ code: o.id, name: o.name, basis: o.basis, price: o.price, cap: o.cap, includes: o.includes, media: o.media })),
  gallery: l.gallery, pano: l.pano,
  fullDates: sampleFullDates(l.slug, today, DAYS),
  reviews: l.reviews,
});

const payload = await getPayload({ config });
const context = { skipRevalidate: true };
let created = 0, updated = 0, skipped = 0;

const existing = new Map(
  (await payload.find({ collection: "listings", pagination: false, depth: 0, select: { slug: true, sample: true } }))
    .docs.map((d) => [d.slug, d]),
);

// A few at a time: each listing writes several rows (options, reviews, text lists).
const queue = [...SAMPLE_LISTINGS];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let l = queue.shift(); l; l = queue.shift()) {
    const found = existing.get(l.slug);
    if (found && found.sample === false) { skipped++; continue; }
    if (found) { await payload.update({ collection: "listings", id: found.id, data: toData(l), context }); updated++; }
    else { await payload.create({ collection: "listings", data: toData(l), context }); created++; }
  }
}));

payload.logger.info(`Seeded ${SAMPLE_LISTINGS.length} sample listings: ${created} created, ${updated} updated, ${skipped} real listings left alone. Full days cover ${today} + ${DAYS} days.`);
process.exit(0);
