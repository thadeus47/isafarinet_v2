# Safarinet: scroll-craft brief

**Self-authored under explicit creative delegation.** On 2026-10-21 the owner answered the
interview with "use your judgment". Every answer below is an authored decision. Each one is
grounded in `Docs/PRD.md` and `Docs/TECHNICAL-PLAN.md`, and the sources are marked:

- **[PRD]** means the evidence comes from the owner's own documents.
- **[Authored]** means the decision is mine.

No user quotations are invented.

## Stack (owner direction, mid-build)

The owner asked for the stack in `Docs/TECHNICAL-PLAN.md`:

- **Next.js App Router with TypeScript**, built in the project root.
- **three.js through React Three Fiber.** The terrain is a client island loaded with `next/dynamic` and `ssr: false`.
- **GSAP ScrollTrigger for all scroll choreography.** It replaces the vanilla scrollcraft engine.
- **Terrain data** is baked by `scripts/terrain/build_data.py` into `public/terrain/`.

## The page

- **What it is.** A pre-launch landing page for Safarinet that doubles as a working demo of the product: a 3D map of Kenya where travellers explore regions and book local experiences. **[PRD]**
- **Who it's for.** International visitors and the diaspora. Domestic travellers are served too. **[PRD]**
- **What the visitor must believe by the end.** "I can picture Kenya now, and I know where I'd go." **[Authored, from the PRD bet: "for a trip people can't yet picture, discovery beats search"]**
- **The one action.** Leave an email or WhatsApp number to hear when regions open. **[PRD CAP-1]** The label is **Notify me**, the same everywhere on the page. A secondary, non-competing utility is the visitor's own trip link. **[PRD SAVE-1/2]**

## The eight topics

1. **Vibe.** Instrument-grade, sunlit, unhurried, real. **[Authored]** References:
   - The opening of *Out of Africa* (1985): the biplane over the Rift.
   - Satellite plates from an atlas.
   - The quiet HUD of a flight sim at dawn.
2. **The scroll journey.** **[Authored, from the PRD user flow]**
   - The visitor first sees the whole country, lit and alive.
   - They are told why a map comes before a search box.
   - They browse the six launch regions and save the ones they would wake up in.
   - The map pauses on their choices.
   - It flies their own route low over the real terrain.
   - It ends on their trip, a link to share it, and a field to be told when it opens.
3. **The energy curve.** The opening is calm and the browsing is lively. Then comes a deliberate hush, followed by the most intense stretch, the route flight. The ending is quiet and certain. **[Authored]**
4. **Feeling and the one moment.** See the feeling curve and the peak below. **[Authored]**
5. **The thing no other site does.** You pick places while flying over Kenya. The page then flies **your** route, low over real elevation data and down into the Rift Valley, and hands you a link that flies a friend along the same route. **[Authored, from the PRD's save-and-share loop]**
6. **How far from premium-minimal.** Toward **dense**: an information-forward instrument with small mono data labels and real readouts, on a dark ground. It is not luxury-minimal. **[Authored]**
7. **One unbroken world, or distinct scenes?** One world, the real country, but as a live surface the visitor operates rather than a pre-rendered flight. The map is the product, so the page *is* the map. **[Authored]**
8. **Existing assets.** None were supplied. No kie.ai key is set, so nothing is generated. The world is built from open data, which is honest for a product whose whole pitch is a real map: **[Authored]**
   - **Terrain:** Mapzen/AWS Terrain Tiles (SRTM and others).
   - **Imagery:** Sentinel-2 cloudless 2016 by EOX (CC BY 4.0).
   - **Borders:** Natural Earth (public domain).

## Hard content rules

- No invented partners, prices, reviews, ratings, availability or launch dates. Each region shows the PRD's real rule: it opens once five local operators confirm.
- Every number on the page is either computed in the page from the elevation data and coordinates, or is a published fact:
  - Mt Kenya: 5,199 m.
  - Indian Ocean: 0 m.
- The signup has no backend yet. The form must say exactly that rather than fake a success.

## Journey (beats)

1. **Arrival**: the country, before any choice.
2. **Recognition**: you cannot search for a place you cannot picture.
3. **Range**: six regions, each one a place you can see.
4. **Pause**: what you chose.
5. **Payoff**: your trip, flown.
6. **Commitment**: keep the link, and be told when it opens.

## The feeling curve

| # | Feeling | What on screen causes it |
|---|---|---|
| 1 | **Curiosity** | Kenya lit in warm low sun, its neighbours in shadow, drifting slowly. Six pins wait. |
| 2 | **Recognition** | The camera tips from map view down to the horizon as a short help note names the problem. |
| 3 | **Appetite** | Region cards slide sideways and the camera arcs to each one. Real elevation reads out. A Save toggle sits under the thumb. |
| 4 | **Stillness** | The camera lifts high and waits. Only the saved pins stay lit. Almost no copy. **(Authored silence: this act is meant to be nearly empty.)** |
| 5 | **Awe (PEAK)** | The camera drops low and flies the visitor's own route. The line draws itself across the real terrain, over the Aberdares and down into the Rift, while the ground profile fills in along the bottom. |
| 6 | **Resolve** | The route settles on a trip card with real distances, a link to keep, and a field with a cursor in it. |

## The peak

> "I picked three places and it flew me between them, really low, right off the edge
> of a mountain range and down into the Rift Valley, drawing the line behind me."

The peak is in act 5. It gets the largest span on the page, the only high-detail corridor imagery, and the authored silence of act 4 in front of it.

## Tell-someone sentence

> It's the site where you pick a few places in Kenya and it flies you along your own
> route over the real mountains, then gives you a link that flies your friend the same way.

## Authored silence

Act 4 ("Your Kenya, so far") is intentionally almost empty: a high, still camera, a short list of saved places, nothing else. It is not dead scroll.

---

## Addendum 2026-10-26: hub to booking layer

The owner asked for the flow behind the map, in these words:

> Hover or tap a hub (e.g. Voi): The camera flies in and nearby destinations pop out, such as Tsavo East, Tsavo West, Lugard Falls and Mudanda Rock. Each shows a small card with a photo, distance and "from KES X".
> Select a destination: A side panel opens with hotels, lodges and camps plotted around it, plus tours and activities.
> Detail page: Gallery, 360° photos if available, rooms, reviews and availability.
> Book and pay: Checkout with M-Pesa STK push or card.

Decisions the owner made on 2026-10-26, in the interview:

- **Scope.** Extend the live map. The scroll landing stays as it is. A new `/explore` surface reuses the same terrain scene, driven by taps instead of scroll. Detail and checkout are standard pages, as the PRD's two-layer design says.
- **Content.** Use labelled sample data. Places and coordinates are real (Wikipedia and OpenStreetMap), and distances are great-circle distances computed from them. Every lodge, camp, hotel, tour, price, room, review and availability day is a **sample**, marked "Sample listing" wherever it appears, and lives in one seed module that the CMS replaces later. Sample names must not match real businesses.
- **Payments.** Paystack in test mode, per `Docs/TECHNICAL-PLAN.md`. M-Pesa uses the `mobile_money` charge, which sends the STK push. Card uses transaction initialise and redirect. The server recomputes every amount and verifies webhooks with HMAC SHA-512. Without keys the checkout says plainly that nothing was charged.
- **Photos.** Generated through kie.ai from one style preamble. They are never presented as a specific real lodge, and they are captioned as sample imagery. Until the key is set, destinations fall back to the real satellite crop at their coordinates.

Hard rules that still hold: no invented statistics; no em dashes; nothing depends on hover (hover is a shortcut, tap is the path, per MAP-4); and no claim that a booking is confirmed when it is a request.

### Feeling for the new layer

| Step | Feeling | Cause |
|---|---|---|
| Hub | Arrival | The camera drops into Voi and four real places rise out of the ground with photos and distances |
| Destination | Choosing | The camera settles on one place; stays and tours appear around it on the real terrain, mirrored in a list |
| Detail | Trust | Photos, rooms, reviews and an honest availability calendar on a calm page |
| Pay | Certainty | One price breakdown, then the phone buzzes with the M-Pesa prompt |

Peak for this layer: "I tapped Voi and the map dived in, and Lugard Falls and Mudanda Rock popped up with how far they were and what they cost."
