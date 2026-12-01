// The Listing type and the pure helpers client components share, plus the
// SAMPLE generator. Listings now live in Payload (collections/Listings.ts) and
// pages read them through lib/catalog/store.ts. The generator below only feeds
// scripts/seed.ts: every listing, price, room, review and full day it makes is
// sample data, labelled "Sample listing" on the site. Titles are descriptions,
// not brand names, so none can be mistaken for a real business.
import { haversine, offset } from "@/lib/geo/distance";
import type { RegionId } from "@/lib/geo/world";
import { DESTINATIONS, type Destination } from "./places";

export type StayKind = "camp" | "lodge" | "hotel";
export type ExpKind = "tour" | "activity";
export type Kind = StayKind | ExpKind;
export type Basis = "room_night" | "person" | "group";

export type Option = {
  id: string;
  name: string;
  basis: Basis;
  /** KES. Per room per night, per person, or per group. */
  price: number;
  /** Guests per room, or the group cap. */
  cap: number;
  includes: string[];
  media: string;
};
export type Review = { name: string; from: string; rating: number; month: string; text: string };
export type Listing = {
  slug: string;
  kind: Kind;
  title: string;
  dest: string;
  /** Explore hub id, for links back to the map. */
  hub: string;
  region: RegionId;
  lat: number; lon: number;
  /** km from the destination point. */
  km: number;
  blurb: string;
  facts: string[];
  options: Option[];
  gallery: string[];
  pano?: string;
  reviews: Review[];
  rating: number;
  /** Tours and activities only. */
  duration?: string;
  /** Generated sample data, labelled as such on the site. */
  sample: boolean;
  /** Days with no space, YYYY-MM-DD. */
  full: string[];
};

/** The few fields the explore map needs per listing, so the client is not sent every review. */
export type MapListing = Pick<Listing, "slug" | "kind" | "title" | "dest" | "lat" | "lon"> & { from: number };
export const toMapListing = (l: Listing): MapListing =>
  ({ slug: l.slug, kind: l.kind, title: l.title, dest: l.dest, lat: l.lat, lon: l.lon, from: Math.min(...l.options.map((o) => o.price)) });

export const KIND_LABEL: Record<Kind, string> = { camp: "Tented camp", lodge: "Lodge", hotel: "Hotel", tour: "Tour", activity: "Activity" };
export const isStay = (k: Kind): k is StayKind => k === "camp" || k === "lodge" || k === "hotel";

/* ------------------------------------------------------------- seeding -- */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed: string) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r: () => number, a: number, b: number) => a + (b - a) * r();
const kes = (n: number) => Math.round(n / 500) * 500;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/* -------------------------------------------------------------- titles -- */
// One phrase per destination, in destination order within each region.
// Append only: an index that moves renames every listing after it.
const STAY_WORDS: Record<RegionId, Record<StayKind, string[]>> = {
  tsavo: {
    camp: ["Plains tented camp", "Lava-edge tented camp", "Riverbank tented camp", "Rock pool tented camp",
      "Gate ridge tented camp", "Sanctuary tented camp", "Dam side tented camp", "Spring-fed tented camp", "Rhino hill tented camp", "Crater rim tented camp", "Lakeshore tented camp"],
    lodge: ["Red-earth lodge", "Hill view lodge", "Galana bend lodge", "Waterhole lodge",
      "Ridge view lodge", "Sanctuary plains lodge", "Voi River lodge", "Chyulu foot lodge", "Ngulia slope lodge", "Chala forest lodge", "Jipe shore lodge"],
    hotel: ["Roadside garden hotel", "Mtito Andei rest house", "Voi town hotel", "Railway guesthouse",
      "Voi gate guesthouse", "Mwatate guesthouse", "Bachuma road guesthouse", "Chyulu gate guesthouse", "Tsavo River guesthouse", "Taveta town hotel", "Jipe village guesthouse"],
  },
  coast: {
    camp: ["Beach bandas", "Forest edge tented camp", "Island bandas", "Creek-side tented camp",
      "Bamburi forest bandas", "Reef-side bandas", "Baobab grove camp", "Rooftop bandas", "Dune edge bandas", "Mangrove camp", "Village bandas",
      "Bamburi garden bandas", "Kilifi creek tents", "Watamu bay bandas", "Creek-edge camp", "Ruins forest bandas", "Sokoke forest camp", "Malindi garden bandas",
      "Tiwi cliff bandas", "Galu palm bandas", "Kinondo forest bandas", "Chale shore camp", "Funzi island camp", "Shimoni channel bandas", "Cha Shimba hill tents",
      "Mnarani creek camp", "Takaungu cliff bandas", "Kuruwitu reef bandas",
      "Coral garden bandas", "Canyon edge camp", "Dune top bandas"],
    lodge: ["Palm grove lodge", "Plateau lodge", "Channel view lodge", "Old Town house",
      "Quarry garden lodge", "Lagoon lodge", "Creek view lodge", "Swahili courtyard house", "Shela beach house", "Manda channel lodge", "Dhow builders' house",
      "Reef view lodge", "Bofa cliff lodge", "Turtle bay lodge", "Mida creek house", "Gede forest villa", "Sokoke farm lodge", "Malindi courtyard house",
      "Tiwi lagoon lodge", "Galu beach villa", "Kinondo garden lodge", "Island view lodge", "Ramisi river lodge", "Shimoni point lodge", "Cha Shimba lodge",
      "Creek bridge lodge", "Takaungu house", "Reef reserve lodge",
      "Marine park lodge", "Marafa ridge lodge", "Sabaki river lodge"],
    hotel: ["Beach road hotel", "Kwale guesthouse", "Shimoni guesthouse", "Harbour hotel",
      "Links road hotel", "Nyali guesthouse", "Mtwapa guesthouse", "Seafront guesthouse", "Shela guesthouse", "Manda guesthouse", "Island guesthouse",
      "Bamburi beach hotel", "Kilifi town hotel", "Watamu village guesthouse", "Dabaso guesthouse", "Gede village guesthouse", "Forest gate guesthouse", "Malindi town hotel",
      "Tiwi road guesthouse", "Galu guesthouse", "Kinondo guesthouse", "Chale mainland guesthouse", "Bodo village guesthouse", "Shimoni village guesthouse", "Kwale town guesthouse",
      "Mnarani guesthouse", "Takaungu guesthouse", "Kuruwitu guesthouse",
      "Silversand road hotel", "Marafa guesthouse", "Mambrui guesthouse"],
  },
  nairobi: {
    camp: ["Park edge tented camp", "Lang'ata garden tents", "Karen forest tents", "Ridge tented camp"],
    lodge: ["Savannah lodge", "Garden manor lodge", "Farmhouse lodge", "Hillside lodge"],
    hotel: ["Lang'ata road hotel", "Karen guesthouse", "Ngong road hotel", "Kiserian guesthouse"],
  },
  mtkenya: {
    camp: ["Equator tented camp", "Riverside tents", "Moorland tented camp", "Northern plains camp"],
    lodge: ["Conservancy lodge", "Highland farm lodge", "Cedar forest lodge", "Escarpment lodge"],
    hotel: ["Nanyuki town hotel", "Equator guesthouse", "Timau road hotel", "Isiolo road guesthouse"],
  },
  naivasha: {
    camp: ["Gorge tented camp", "Lakeshore tents", "Papyrus edge camp", "Crater view tents"],
    lodge: ["Geothermal valley lodge", "Fever tree lodge", "Lakeside lodge", "Volcano foot lodge"],
    hotel: ["Moi South Lake hotel", "Lake road guesthouse", "Naivasha town hotel", "Longonot road guesthouse"],
  },
  mara: {
    camp: ["Talek river camp", "Sekenani valley camp", "Marsh edge camp", "Escarpment tented camp"],
    lodge: ["Plains lodge", "Hillside lodge", "Riverine lodge", "Triangle view lodge"],
    hotel: ["Talek village guesthouse", "Sekenani guesthouse", "Aitong guesthouse", "Lolgorian road guesthouse"],
  },
};

const STAY_BLURB: Record<StayKind, string> = {
  camp: "Canvas tents on raised decks, meals under the trees and a guide who knows the area. Full board.",
  lodge: "Rooms built from local stone and thatch, a verandah for the evening and a small pool. Full board.",
  hotel: "A simple, clean base with breakfast, for travellers who would rather spend on the days out.",
};
const STAY_FACTS: Record<StayKind, string[]> = {
  camp: ["Full board", "Solar power and hot showers", "Guided walks on request", "Wi-Fi in the main tent"],
  lodge: ["Full board", "Pool", "Game drives bookable at the lodge", "Wi-Fi in public areas"],
  hotel: ["Bed and breakfast", "Secure parking", "Wi-Fi", "Restaurant on site"],
};

const REVIEWERS = [
  ["Amina", "Mombasa"], ["Tom", "Manchester"], ["Wanjiru", "Nairobi"], ["Lukas", "Munich"], ["Achieng", "Kisumu"],
  ["Priya", "Leicester"], ["James", "Toronto"], ["Fatuma", "Lamu"], ["Sofia", "Lisbon"], ["Kipchoge", "Eldoret"],
  ["Hannah", "Melbourne"], ["Otieno", "Houston"], ["Marie", "Lyon"], ["Grace", "Nakuru"],
] as const;
const STAY_REVIEWS = [
  "The staff remembered how we took our tea by the second morning. Quiet nights, and the food was better than we expected.",
  "Good base for early drives. We were out by six and back for a late breakfast. Rooms were simple but spotless.",
  "We heard elephants moving past the tent at night. Our guide explained everything without rushing us.",
  "Fair value for where it is. The water pressure was weak one evening, but they fixed it quickly.",
  "Booked for two nights and wished we had stayed three. Ask for a room facing away from the kitchen.",
  "Lovely sunset from the verandah. Wi-Fi only really works near the main building, which we did not mind.",
];
const EXP_REVIEWS = [
  "Our guide spotted things we would never have seen and stopped whenever the kids had questions.",
  "Pickup was on time and the vehicle was in good shape. Bring a warm layer for the early start.",
  "Worth it. We booked through WhatsApp before and this was much easier.",
  "A long day but well paced, with a proper lunch stop. Park fees were explained clearly before we paid.",
  "Small group, never felt crowded. The guide's knowledge of birds was a bonus.",
];
const MONTHS = ["Jan 2026", "Feb 2026", "Mar 2026", "Apr 2026", "May 2026", "Jun 2026", "Jul 2026", "Aug 2026", "Sep 2026"];

function reviews(seed: string, pool: string[], n: number): Review[] {
  const r = rng(seed + ":rev");
  const used = new Set<number>();
  const out: Review[] = [];
  while (out.length < n) {
    const i = Math.floor(r() * pool.length);
    if (used.has(i)) continue;
    used.add(i);
    const [name, from] = REVIEWERS[Math.floor(r() * REVIEWERS.length)];
    out.push({ name, from, rating: r() < 0.7 ? 5 : 4, month: MONTHS[Math.floor(r() * MONTHS.length)], text: pool[i] });
  }
  return out;
}

/* ----------------------------------------------------------- generation -- */
function stay(d: Destination, i: number, kind: StayKind): Listing {
  const r = rng(`${d.slug}:${kind}`);
  const title = `${STAY_WORDS[d.region][kind][i]}, ${d.name}`;
  const deg = between(r, d.spread[0], d.spread[1]);
  const km = between(r, d.reach[0], d.reach[1]);
  const at = offset(d, km, deg);
  const v = 1 + (i % 2);
  const base = kind === "camp" ? between(r, 22000, 48000) : kind === "lodge" ? between(r, 16000, 38000) : between(r, 6000, 14000);
  const options: Option[] = kind === "camp" ? [
    { id: "classic-tent", name: "Classic tent", basis: "room_night", price: kes(base), cap: 2, includes: ["Full board", "En-suite bathroom"], media: "room-tent" },
    { id: "family-tent", name: "Family tent", basis: "room_night", price: kes(base * 1.6), cap: 4, includes: ["Full board", "Two bedrooms under one canvas"], media: "room-suite" },
  ] : kind === "lodge" ? [
    { id: "standard-room", name: "Standard room", basis: "room_night", price: kes(base), cap: 2, includes: ["Full board", "Verandah"], media: "room-lodge" },
    { id: "suite", name: "Suite", basis: "room_night", price: kes(base * 1.7), cap: 3, includes: ["Full board", "Sitting room", "Outdoor bath"], media: "room-suite" },
  ] : [
    { id: "double-room", name: "Double room", basis: "room_night", price: kes(base), cap: 2, includes: ["Breakfast"], media: "room-hotel" },
    { id: "twin-room", name: "Twin room", basis: "room_night", price: kes(base * 1.1), cap: 2, includes: ["Breakfast", "Two single beds"], media: "room-hotel" },
  ];
  const rev = reviews(`${d.slug}:${kind}`, STAY_REVIEWS, 3 + Math.floor(r() * 2));
  return {
    slug: slugify(title), kind, title, dest: d.slug, hub: d.hub, region: d.region, lat: at.lat, lon: at.lon, km: haversine(d, at),
    blurb: STAY_BLURB[kind], facts: STAY_FACTS[kind], options,
    gallery: [`${d.region}-${kind}-${v}`, options[0].media, kind === "hotel" ? "dining" : "bath", `${d.region}-${kind}-${3 - v}`, kind === "hotel" ? `dest-${d.slug}` : "dining", `dest-${d.slug}`],
    pano: (kind === "camp" && i % 2 === 0) || (kind === "lodge" && i % 2 === 1) ? `pano-${d.region}` : undefined,
    reviews: rev, rating: Math.round((rev.reduce((a, b) => a + b.rating, 0) / rev.length) * 10) / 10,
    sample: true, full: [],
  };
}

function experience(d: Destination, kind: ExpKind): Listing {
  const r = rng(`${d.slug}:${kind}`);
  const title = kind === "tour" ? d.tour : d.activity;
  const at = offset(d, between(r, 0.4, 1.6), between(r, 0, 360));
  const options: Option[] = kind === "tour" ? [
    { id: "shared", name: "Shared vehicle", basis: "person", price: kes(between(r, 5000, 14000)), cap: 1, includes: ["Guide", "Vehicle", "Water"], media: `${d.region}-tour` },
    { id: "private", name: "Private vehicle, up to 6", basis: "group", price: kes(between(r, 28000, 65000)), cap: 6, includes: ["Guide", "Private vehicle", "Lunch box"], media: `${d.region}-tour` },
  ] : [
    { id: "per-person", name: "Per person", basis: "person", price: kes(between(r, 2000, 9000)), cap: 1, includes: ["Guide"], media: `${d.region}-activity` },
  ];
  const rev = reviews(`${d.slug}:${kind}`, EXP_REVIEWS, 3);
  return {
    slug: slugify(`${title} ${d.slug}`), kind, title, dest: d.slug, hub: d.hub, region: d.region, lat: at.lat, lon: at.lon, km: haversine(d, at),
    blurb: kind === "tour"
      ? `A guided ${title.toLowerCase().includes("drive") ? "drive" : "outing"} with a local operator, starting near ${d.name}. Pickup from nearby stays can be arranged.`
      : `A short guided activity at ${d.name}, run by a local operator.`,
    facts: kind === "tour" ? ["Local guide", "Pickup from nearby stays", "Park fees paid at the gate, not included"] : ["Local guide", "Suitable for most fitness levels"],
    options,
    gallery: [`${d.region}-${kind}`, `dest-${d.slug}`, `${d.region}-${kind === "tour" ? "activity" : "tour"}`],
    reviews: rev, rating: Math.round((rev.reduce((a, b) => a + b.rating, 0) / rev.length) * 10) / 10,
    duration: kind === "tour" ? (title.startsWith("Full-day") ? "8 to 9 hours" : "3 to 4 hours") : "1 to 2 hours",
    sample: true, full: [],
  };
}

/** SAMPLE: the 290 generated listings, for scripts/seed.ts only. Pages read Payload. */
export const SAMPLE_LISTINGS: Listing[] = DESTINATIONS.flatMap((d) => {
  const i = DESTINATIONS.filter((x) => x.region === d.region).indexOf(d);
  return [stay(d, i, "camp"), stay(d, i, "lodge"), stay(d, i, "hotel"), experience(d, "tour"), experience(d, "activity")];
});

export const fromPrice = (ls: readonly (Listing | MapListing)[]) =>
  Math.min(...ls.map((l) => ("from" in l ? l.from : Math.min(...l.options.map((o) => o.price)))));

/* -------------------------------------------------------- availability -- */
/** A day is full when the listing says so. The operator still confirms every request. */
export function isFull(listing: Pick<Listing, "full">, iso: string) {
  return listing.full.includes(iso);
}

/** SAMPLE: about one day in six is full, for the next `days` days. Feeds the seed. */
export function sampleFullDates(slug: string, fromIso: string, days: number): string[] {
  const out: string[] = [];
  const d = new Date(fromIso + "T00:00Z");
  for (let i = 0; i < days; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    if (hash(`${slug}@${iso}`) % 6 === 0) out.push(iso);
  }
  return out;
}
