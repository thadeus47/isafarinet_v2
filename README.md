# Safarinet

The Safarinet landing page is a live 3D map of Kenya. Scrolling flies the camera from the whole country to six launch regions. When the visitor saves places, the page flies their route over real terrain and gives them a link that reopens the same trip.

Product and architecture are covered in `Docs/PRD.md` and `Docs/TECHNICAL-PLAN.md`.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm start
```

To send sign-ups somewhere, set `NEXT_PUBLIC_SIGNUP_ENDPOINT` to a URL that accepts a JSON `POST` of `{ contact, consent, regions }`. Without it, the form says plainly that nothing was sent.

## Explore, listings and booking

`/explore` reuses the terrain scene, driven by taps instead of scroll. Tap a hub (or rest the pointer on it) and the camera flies in, and the nearby places pop out with a photo, the distance and a "from" price. Pick a place and a side panel lists the stays and tours plotted around it. Each listing has its own page (`/listing/[slug]`) with a gallery, a panorama where one exists, rooms, reviews and availability. From there, `/book/[slug]` takes a deposit by M-Pesa STK push or by card through Paystack.

- **Real data:** places, coordinates (Wikipedia and OpenStreetMap), and the distances computed from them.
- **Listings live in Payload** (Postgres), edited at `/admin`. They are seeded from the sample generator in `lib/catalog/listings.ts` and labelled "Sample listing" while their `sample` box is ticked. Prices, rooms, reviews and full days are sample data until partners sign. The deposit rate (`lib/catalog/quote.ts`) is still a placeholder.
- **Payments** (`lib/payments/provider.ts` picks the gateway):
  - **Paystack**, primary for card and M-Pesa: set `PAYSTACK_SECRET_KEY` (`sk_test_…` for test mode) and point its webhook at `/api/paystack/webhook`. The M-Pesa test number is `0710 000 000`.
  - **Daraja**, direct M-Pesa: set `MPESA_PROVIDER=daraja` plus `DARAJA_CONSUMER_KEY`, `DARAJA_CONSUMER_SECRET`, `DARAJA_SHORTCODE`, `DARAJA_PASSKEY` and a long random `DARAJA_CALLBACK_TOKEN` (`DARAJA_ENV=production` to go live, `DARAJA_TILL` for Buy Goods). Callbacks land on `/api/daraja/callback/<token>`. Daraja needs a public HTTPS `SITE_URL`.
  - **Flutterwave**, backup: set `FLW_SECRET_KEY` and `FLW_SECRET_HASH`, with its webhook at `/api/flutterwave/webhook`. It is tried only when the primary gateway fails with an outage (5xx), never after a refusal.
  - The gateway is written into the reference (`SFN-P-`, `SFN-D-`, `SFN-F-`), so status checks go to the right one. Optionally set `SITE_URL` for callbacks. With no keys, checkout says plainly that nothing was charged. Stripe waits for an entity abroad.
- **Prices** show in KES with USD beside them, at the day's rate from open.er-api.com (cached a day, `/api/fx`). Charges always settle in KES. If the rate source is down, `FX_KES_PER_USD` or a fixed 129 is used.
- **Photos:** `node scripts/media.mjs` generates them with kie.ai (needs `KIE_AI_API_KEY`). It writes WebP files to `public/media` and the list of available photos to `lib/catalog/media.json`. Rebuild afterwards. Until then, the map cards show the real satellite plate and the pages show "Photo pending".
- **Bookings are stored.** Starting a charge writes a `pending_payment` booking with its price frozen, plus a payment row. Webhooks, the Daraja callback, the status poll and the status page all call `settle()` (`lib/bookings/store.ts`). It asks the gateway for the real status, checks the amount, and moves the booking to `awaiting_partner`.
- **Not built yet:** partner notification and the 24-hour confirm-or-refund workflow (phase 4).

## Data and admin (Payload CMS)

Payload 3 runs inside this app. The admin is at `/admin`, and the REST API is at `/api/<collection>`. Data is in Neon Postgres and uploads go to Vercel Blob, both provisioned through Vercel (`vercel env pull .env.local` fetches the keys). Collections are in `collections/`, and the config is in `payload.config.ts`.

```bash
npm run migrate           # apply migrations (run before deploying a schema change)
npm run migrate:create x  # after changing a collection: write a migration named x
npm run generate:types    # refresh payload-types.ts
npm run seed              # load the sample catalog (safe to re-run; skips listings marked real)
```

- Development and production share one database, so schema changes only ever go through migrations (`push: false`).
- The first visit to `/admin` asks you to create the first staff account.
- Editing a listing marks the cached catalog stale, so pages update on their next visit without a redeploy.
- The Payload CLI needs Node 22.23.5+ or 26 (Vercel runs 26).

## Sound, light and lite mode

- **Music:** nothing plays until the visitor taps "Enter experience 🔊" on the landing, or the sound toggle that is always in the status bar and the map bar. Each region has its own bed, crossfaded as the camera moves (`lib/audio/engine.ts`). The beds are synthesised (taarab-style oud and waves at the coast, crickets and a soft pad in the Mara, a city beat for Nairobi), so no audio files ship. To use a licensed recording, put it in `public/audio/` and list it in `TRACKS`.
- **Time of day:** the map is lit for the current hour in Nairobi. The light button cycles Kenya now, sunrise, midday, sunset and night (`lib/sky.ts`).
- **Lite mode:** a flat OpenStreetMap with the same pins and cards (`components/explore/LiteMap.tsx`). It loads only the tiles for where the camera is heading (about 35 for the country view, 20 for a hub on a laptop screen), toned dark to match the site. The default is the free `tile.openstreetmap.org` server, which allows light use with the credit shown; before real traffic, set `NEXT_PUBLIC_TILE_URL` to a tile provider or your own server (same `{z}/{x}/{y}` pattern). If tiles fail, the Kenya outline underneath still shows. It turns on by itself when data saver is on, the connection reports 3G or slower, the device has 2 GB of memory or less, or WebGL is missing, and says why. The 3D / Lite switch overrides it, and the choice is remembered. Lite never fetches the terrain; on the landing the static poster stands in and the route flight is skipped.
- **Hubs:** Diani, Mombasa, Lamu, Voi, Nairobi, Nanyuki, Naivasha and Talek. Mombasa and Lamu share the coast's look, music and listing vocabulary. Lamu sits outside the baked terrain patches, so its 3D view uses the coarser country terrain until a Lamu patch is added to `scripts/terrain/build_data.py`. Coordinates for the new Mombasa and Lamu places are approximate and are marked in `lib/catalog/places.ts`.

`node scripts/shoot-flow.mjs --out lab/flow [--width 390 --height 844] [--reduced]` walks the whole flow and takes screenshots.

## Where things live

```text
app/(frontend)/         the site: layout, pages and global styles
app/(payload)/          Payload admin and REST routes (generated; do not edit)
app/api/                payment, webhook and FX routes
collections/            Payload collections: listings, bookings, payments, media, users
lib/bookings/           recordStarted() and settle(): bookings and payments in Postgres
components/landing/     page markup and GSAP ScrollTrigger choreography
components/map3d/       React Three Fiber scene: terrain, sky, clouds, route, camera rig (scroll and explore modes)
components/explore/     the explore map shell: hub pins, pop-out cards, listing markers
components/listing/     gallery, panorama, availability and booking box
components/checkout/    checkout: summary, M-Pesa and card
lib/catalog/            places (real), the Listing type and sample generator, store.ts (reads Payload), quote(), media manifest
lib/payments/           Paystack client and server-side request validation
lib/geo/world.ts        projection, heightfields and elevation lookups (shared by DOM and scene)
lib/trip/               saved places (URL hash and localStorage) and route geometry
lib/runtime.ts          per-frame bridge between ScrollTrigger and the scene
public/terrain/         baked heightfields, imagery, Kenya mask and posters
scripts/terrain/        the bake script that downloads tiles and writes public/terrain
scripts/shoot.mjs       screenshot walk used for visual verification
scripts/posters.mjs     renders the static first-paint and fallback posters
```

## Terrain data

```bash
python3 scripts/terrain/build_data.py     # needs numpy and Pillow; tiles are cached in scripts/terrain/cache
node scripts/posters.mjs --url http://localhost:3000   # then refresh the posters
```

The data sources, with the attribution shown on the page:

- **Imagery:** Sentinel-2 cloudless 2016 by EOX IT Services GmbH, CC BY 4.0.
- **Elevation:** Terrain Tiles on AWS Open Data (SRTM, GMTED2010, ETOPO1).
- **Border:** Natural Earth.

The later Sentinel-2 cloudless years are CC BY-NC-SA, so keep to the 2016 layer for commercial use.
