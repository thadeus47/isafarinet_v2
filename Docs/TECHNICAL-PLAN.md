# Safarinet: Technical Build Plan

Kenya 3D tourism platform · Next.js 16 app in this repo · 18 Nov 2026 · @thadeus

How Safarinet is built, how each part connects to the others, how a booking moves from a tap on the map to a deposit in KES, and what is still left before launch.

**11** map hubs · **6** terrain regions + **12** destination patches · **58** real places · **290** sample listings · **3** payment gateways · **7** API routes · bookings stored in Postgres

## What changed since the 6 Oct plan

- **The explore-to-checkout path is built.** `/explore`, `/explore/[hub]/[dest]`, `/listing/[slug]`, `/book/[slug]` and `/booking/[ref]` all exist and are statically generated.
- **Payments have three gateways, not one.** Paystack is primary, Daraja is an opt-in direct M-Pesa path, and Flutterwave is tried only on a 5xx outage. The gateway is written into the reference (`SFN-P-`, `SFN-D-`, `SFN-F-`).
- **The terrain pipeline is simpler than planned.** A Python bake writes heightfield `.bin` files and JPEG plates from AWS Terrain Tiles and Sentinel-2 2016. There is no glTF, Draco or KTX2 step, and no drei.
- **Lite mode is a hand-built OpenStreetMap tile view**, not MapLibre. It loads only the tiles for where the camera is heading.
- **Two deferred features shipped early.** Region music is synthesised in `lib/audio/engine.ts` (no Howler, no audio files), and time-of-day lighting runs from `lib/sky.ts`.
- **Hubs grew from 6 to 11.** The coast now has Diani, Mombasa, Kilifi, Watamu, Malindi and Lamu, all sharing the coast terrain region.
- **Prices show in KES and USD** at the day's rate from open.er-api.com, cached a day, with a fallback of 129 KES per USD.
- **Phase 3 is built (1 Dec 2026):** Payload CMS 3 runs inside the app at `/admin`, on Neon Postgres with uploads in Vercel Blob. The 290 sample listings were seeded into it, and pages read from it. Bookings and payments are stored, and webhooks settle them by asking the gateway.
- **Still not started:** the booking workflow, partner notifications, email and WhatsApp. Listing content is still sample data.

## 1 · Big picture

*One Next.js app on Vercel; the map is a client island; everything that costs money runs on the server.*

```mermaid
flowchart LR
  G[Guest browser] -->|pages, SSG| APP[Next.js app on Vercel]
  G -->|heightfields, plates, posters| CDN[(public/terrain on CDN)]
  G -->|lite tiles| OSM[OpenStreetMap tiles]
  APP -->|quote, charge, status| PAY{provider.ts}
  PAY --> PS[Paystack]
  PAY -.->|MPESA_PROVIDER=daraja| DJ[Daraja]
  PAY -.->|5xx only| FW[Flutterwave]
  APP -->|daily rate| FX[open.er-api.com]
  PS -->|webhook| APP
  DJ -->|callback| APP
  FW -->|webhook| APP
  APP -->|catalog, bookings| DB[(Neon Postgres via Payload)]
  APP -.->|planned| WF[Vercel Workflow 24 h timer]
  WF -.-> N[Email + WhatsApp]
```

Solid lines run today. Dotted lines are opt-in or planned.

**The key architecture call:** render the Kenya terrain ourselves in three.js from a pre-baked heightfield, instead of streaming Mapbox or Cesium tiles. The map shows regions, not streets, so a static mesh is enough. It removes per-map-load fees and gives full art direction for fly-ins.

| Layer | Plan (6 Oct) | Today |
| --- | --- | --- |
| Framework | Next.js App Router, TypeScript | Next.js 16.4, React 19.3 |
| 3D | three.js + React Three Fiber + drei | three.js 0.169 + R3F 9, custom shaders, no drei |
| Animation | GSAP | GSAP 3.15 + ScrollTrigger via `@gsap/react` |
| Lite map | MapLibre + free vector tiles | Own OSM raster tile view (`LiteMap.tsx`) |
| Styling | Tailwind + shadcn/ui | Tailwind 4 + hand-written CSS (`globals.css`, `hub.css`) |
| Audio | Howler.js | Web Audio synth (`lib/audio/engine.ts`) |
| CMS and admin | Payload CMS 3 | Payload 3.94 at `/admin`; sample catalog seeded |
| Database | Postgres (Neon) | Neon via Vercel Marketplace; migrations in `migrations/` |
| Media | Cloudinary | kie.ai script writes WebP to `public/media` (none yet) |
| Payments | Paystack, Flutterwave backup | Paystack + Daraja + Flutterwave failover |
| Background jobs | Vercel Workflow | Not started |
| Email, WhatsApp | Resend, Meta Cloud API | Not started; trip share uses a `wa.me` link |
| Analytics, errors | PostHog, Sentry | Not started |
| Testing | Vitest, Playwright | `playwright-core` screenshot walks only |

## 2 · Every part, area by area

*What each area does, how it links to the rest, and where it differs from the plan.*

### 3D map and terrain

```mermaid
flowchart LR
  T[AWS Terrain Tiles] --> B[build_data.py]
  S[Sentinel-2 2016] --> B
  NE[Natural Earth border] --> B
  B --> M[meta.json + mask]
  B --> H[country, 6 region, 12 dest .bin]
  B --> C[matching -c.jpg plates]
  H --> W[lib/geo/world.ts]
  M --> W
  W --> SC[Scene.tsx + shaders.ts]
  C --> SC
  R[lib/runtime.ts] --> CR[CameraRig.ts]
  CR --> SC
```

`scripts/terrain/build_data.py` downloads and caches tiles, then writes one country heightfield, six region patches and twelve destination patches. `lib/geo/world.ts` shares the projection and elevation lookups between the DOM and the scene, so pins sit on the real ground. `lib/runtime.ts` is the per-frame bridge between ScrollTrigger and the camera.

**Note:** Lamu sits outside the baked patches and uses the coarser country terrain until a Lamu patch is added. Keep to the 2016 Sentinel-2 layer: later years are CC BY-NC-SA.

### Lite mode

```mermaid
flowchart LR
  P[lib/prefs.ts] -->|saveData, 3G or slower, ≤2 GB memory, no WebGL| L[Lite]
  P -->|otherwise| D[3D]
  U[3D / Lite switch] --> P
  L --> LM[LiteMap.tsx: OSM tiles + Kenya outline]
  D --> SC[Scene.tsx]
```

The same pins and cards render on a flat OpenStreetMap. It loads about 35 tiles for the country view and 20 for a hub, and never fetches terrain. The choice is stored per visitor, and the page says why lite was picked.

**Note:** the default `tile.openstreetmap.org` server allows light use only. Set `NEXT_PUBLIC_TILE_URL` before real traffic.

### Catalog and pricing

```mermaid
flowchart LR
  PL[places.ts: 11 hubs, 58 places, real] --> LI[listings.ts: 5 per place, sample]
  LI --> Q[quote.ts]
  FX[fx.ts: daily KES per USD] --> PR[Price.tsx]
  Q --> PR
  Q --> BB[BookingBox.tsx]
  Q --> API["/api/pay/*"]
```

Each place gets three stays (camp, lodge, hotel) and two experiences (tour, activity), so 58 places give 290 listings. Prices are per room-night, per person or per group. `quote()` is the only pricing function: the "from" price, the booking box and the payment routes all call it, so the browser never sets an amount.

**Note:** listings, prices, rooms, reviews, availability and the 30% deposit rate are sample data, labelled on every page. Payload replaces them.

### Payments

```mermaid
flowchart LR
  CO[Checkout.tsx] -->|/api/pay/mpesa or /card| PV[provider.ts]
  PV --> PS[paystack.ts]
  PV -.-> DJ[daraja.ts]
  PV -.-> FW[flutterwave.ts]
  PS -->|charge.success| WH1["/api/paystack/webhook"]
  DJ --> WH2["/api/daraja/callback/token"]
  FW --> WH3["/api/flutterwave/webhook"]
  CO -->|poll| ST["/api/pay/status"]
  ST --> PV
```

`provider.ts` picks the gateway order, tries each one, and stops on a refusal (4xx) but moves on after an outage (5xx). Webhook signatures are checked against the raw body, and handlers key on the reference so retries are harmless.

**Note:** the webhooks only verify and log. Storing the booking and starting the 24-hour workflow is the next build step.

### Trip save and share

`lib/trip/store.ts` keeps saved regions in the URL hash and `localStorage`, so a shared link reopens the same trip with no account. The landing page flies the saved route over real terrain (`lib/trip/route.ts`). `TripPlan.tsx` adds nights per stop, a sample "from" stay price, and a "Send this trip on WhatsApp" link.

**Note:** nights are not persisted yet, and the WhatsApp message leaves out prices because they are sample.

## 3 · Booking workflow

*Each request is a durable workflow that ends in a confirmation or a refund, so none can be forgotten.*

```mermaid
stateDiagram-v2
  [*] --> pending_payment: request form sent
  pending_payment --> awaiting_partner: verified charge webhook
  pending_payment --> abandoned: 30 min
  awaiting_partner --> confirmed: partner taps Confirm
  awaiting_partner --> declined: partner taps Decline
  awaiting_partner --> expired: 24 h
  declined --> refunded: refund webhook
  expired --> refunded: refund webhook
  confirmed --> completed: after the experience date
  confirmed --> cancelled: under policy
```

Today the flow stops after `pending_payment`: the deposit can be taken and its status shown on `/booking/[ref]`, but nothing is stored and no partner is told.

### Worked example: a 3-night lodge stay for 3 guests

Illustrative numbers with a sample room price and the fallback rate.

**KES 18,000** room-night, sleeps 2 → *⌈3 ÷ 2⌉ = 2 rooms* → **2 rooms** × 3 nights → *× 18,000* → **KES 108,000** total → *× 30%* → **KES 32,400** deposit, charged in KES → *÷ 129* → **≈ USD 251** shown beside it

The balance of KES 75,600 is collected under the payment terms the PRD still has to settle. Check: `quote()` rounds the deposit once and sets balance = total − deposit, so the two always add up.

### Steps to finish the workflow

1. **Store bookings**
   - Add Postgres (Neon via the Vercel Marketplace) and the Booking and Payment collections.
   - Write the booking row with a frozen price snapshot and the FX rate used.
2. **Start the workflow from the webhook**
   - On a verified `charge.success`, start `bookingWorkflow(bookingId)` and move the state to `awaiting_partner`.
3. **Notify the partner**
   - Send WhatsApp and email with signed, single-use Confirm and Decline links. No partner login.
4. **Race the reply against 24 h**
   - `Promise.race` of the reply hook and `sleep("24h")`. Confirm, or refund through the same gateway that charged.
5. **Tell the guest every change**
   - Email and WhatsApp on confirm, decline, expiry and refund.

```ts
export async function bookingWorkflow(bookingId: string) {
  "use workflow";
  await notifyPartner(bookingId);              // WhatsApp + email, signed confirm/decline links
  const reply = await Promise.race([
    partnerReplyHook(bookingId),               // resumed by the confirm/decline endpoint
    sleep("24h").then(() => "expired" as const),
  ]);
  if (reply === "confirmed") return confirmBooking(bookingId);
  await refundDeposit(bookingId);              // refund through the charging gateway, idempotent
  await notifyGuest(bookingId, reply);
}
```

## 4 · Build plan

*The 3D map passed its spike; the money path is now the critical path.*

1. **Terrain and 3D map** · done
   - Baked terrain, scroll choreography, explore mode, posters, lite mode, sound and light.
2. **Catalog pages and checkout** · done on sample data
   - Explore, listing, book and booking-status pages; `quote()`; three gateways with failover.
3. **Data layer and admin** · next
   - Payload CMS 3 inside the app, Postgres, the ten collections below, media upload.
4. **Booking workflow and notifications** · after 3
   - Vercel Workflow, signed partner links, Resend, WhatsApp Cloud API.
5. **Launch readiness** · last
   - PostHog funnel events, Sentry, Vitest for `quote()` and state changes, Playwright booking on phone viewports, Lighthouse CI.

Partner signing and legal sign-off (PRD Phase 0) run in parallel and gate the public launch, not the build. Keep Paystack in test mode until legal clears live payments.

### Performance budgets

| Budget | 3D mode | Lite mode |
| --- | --- | --- |
| JS on first load (gzipped) | ≤ 350 KB, three.js and GSAP split out | ≤ 170 KB, no three.js |
| Data before the map is interactive | ≤ 3 MB | ≤ 600 KB |
| Time to interactive map | ≤ 4 s, mid-range Android on Wi-Fi | ≤ 5 s, mid-range Android on 3G |
| Frame rate | ≥ 30 fps mid-range Android; 60 fps desktop | n/a |
| Experience page LCP (p75) | ≤ 2.5 s | ≤ 2.5 s |

`scripts/map-perf.mjs` measures the map. Tune these with real-user data after launch.

### Decisions to make before building further

- [x] Payload CMS or a hand-built admin: **Payload** (decided 1 Dec 2026).
- [ ] WhatsApp provider: Meta Cloud API directly (cheaper, needs business verification) or Twilio (faster setup).
- [ ] Deposit size (30% today is a placeholder), and whether the balance is collected online or paid on the day.
- [ ] Exchange-rate source for settlement, and who absorbs swings between quote and charge.
- [ ] A tile provider for lite mode before real traffic.
- [ ] Team size and launch date, to firm up the schedule.

## 5 · Every module

*What lives where, grouped by area. **new** = added since the 6 Oct plan; *planned* = not built.*

### Pages · 7 built, 2 planned

| Path | What it does |
| --- | --- |
| `app/page.tsx` | Landing: scroll flight over Kenya, trip composer, route flight, trip planner |
| `app/explore/page.tsx` | Tap-driven map of all hubs |
| `app/explore/[hub]/page.tsx` | Hub fly-in with nearby places |
| `app/explore/[hub]/[dest]/page.tsx` | A place with its stays and tours plotted around it **new** |
| `app/listing/[slug]/page.tsx` | Gallery or satellite hero, rooms, reviews, availability **new** |
| `app/book/[slug]/page.tsx` | Checkout: M-Pesa STK push or card |
| `app/booking/[ref]/page.tsx` | Guest booking and payment status |
| `app/trip/[slug]` | Shared itinerary page · *planned (today the trip lives in the URL hash)* |
| `app/(payload)/admin` | Admin UI · *planned* |

### API routes · 7 built

| Path | What it does |
| --- | --- |
| `app/api/pay/mpesa/route.ts` | Starts an M-Pesa charge through `provider.ts` |
| `app/api/pay/card/route.ts` | Starts a card charge |
| `app/api/pay/status/route.ts` | Looks up a payment by reference |
| `app/api/paystack/webhook/route.ts` | Verifies and logs Paystack events |
| `app/api/daraja/callback/[token]/route.ts` | Daraja STK callback, guarded by a secret path token **new** |
| `app/api/flutterwave/webhook/route.ts` | Flutterwave webhook **new** |
| `app/api/fx/route.ts` | Today's KES per USD rate **new** |
| `app/api/partner/respond` | Signed confirm and decline links · *planned* |

### Components · 17 files

| Path | What it does |
| --- | --- |
| `components/map3d/Scene.tsx`, `shaders.ts`, `geometry.ts` | R3F scene: terrain, sky, clouds, route |
| `components/map3d/CameraRig.ts` | Scroll and explore camera modes |
| `components/landing/Landing.tsx` | Page markup and ScrollTrigger choreography |
| `components/landing/TripPlan.tsx` | Nights per stop, stay totals, WhatsApp share **new** |
| `components/explore/ExploreMap.tsx` | Explore shell: hub pins, pop-out cards, listing markers |
| `components/explore/LiteMap.tsx` | OSM lite map |
| `components/listing/SatHero.tsx` | Satellite hero used while photos are missing **new** |
| `components/listing/Gallery.tsx`, `Pano.tsx`, `PanoLazy.tsx` | Photos and panoramas |
| `components/listing/BookingBox.tsx` | Dates, guests, quick-pick open nights, sticky book bar |
| `components/checkout/Checkout.tsx` | Summary, M-Pesa and card |
| `components/catalog/Photo.tsx`, `Price.tsx` | Photo with pending state; KES + USD price |
| `components/chrome/Controls.tsx` | Sound, light and 3D / Lite toggles |

### Library · 21 files

| Path | What it does |
| --- | --- |
| `lib/catalog/places.ts` | 11 hubs and 58 places, real coordinates |
| `lib/catalog/listings.ts` | 290 sample listings and availability |
| `lib/catalog/quote.ts` | The one pricing function and the deposit rate |
| `lib/catalog/fx.ts` | Daily FX with fallback **new** |
| `lib/catalog/media.ts`, `media.json` | Photo manifest (empty until `scripts/media.mjs` runs) |
| `lib/payments/provider.ts` | Gateway order, failover, references |
| `lib/payments/paystack.ts`, `daraja.ts`, `flutterwave.ts` | Gateway clients **new** (Daraja, Flutterwave) |
| `lib/payments/request.ts`, `errors.ts` | Request validation and gateway errors |
| `lib/geo/world.ts`, `distance.ts`, `kenya-outline.ts` | Projection, elevation, distances, border |
| `lib/trip/store.ts`, `route.ts` | Saved places and route geometry |
| `lib/audio/engine.ts` | Synthesised region music **new** |
| `lib/sky.ts` | Time-of-day lighting **new** |
| `lib/prefs.ts` | Map mode, light and sound preferences |
| `lib/runtime.ts` | ScrollTrigger-to-scene bridge |
| `lib/pricing`, `lib/notify`, `workflows/booking.ts`, `collections/` | *planned* |

### Scripts · 7

| Path | What it does |
| --- | --- |
| `scripts/terrain/build_data.py` | Bakes heightfields and plates into `public/terrain` |
| `scripts/posters.mjs` | Renders first-paint and fallback posters |
| `scripts/media.mjs` | Generates WebP photos with kie.ai |
| `scripts/shoot.mjs`, `shoot-flow.mjs` | Screenshot walks of the landing and full flow |
| `scripts/map-perf.mjs` | Flies the explore map to places, times frames and photographs arrivals |
| `scripts/sheet.py` | Contact sheet of screenshots |

---

Counts are from the repo on 18 Nov 2026: `lib/catalog/places.ts`, `public/terrain`, and the `app/` tree. Listing counts and prices are sample data.
