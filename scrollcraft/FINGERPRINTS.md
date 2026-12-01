# Fingerprints

Every site you build with **scroll-craft** gets one row here, appended after it
ships. The registry exists so your next build can prove it is a different page
rather than a re-skin of one you already made.

This file is **yours**. It starts empty on purpose: the gate is about not
repeating *yourself*, so it has nothing to say until you have built something.

The rules and the gate live in the skill's
`references/uniqueness.md`. Short version:

**A new build must differ from EVERY row below on at least 4 of the 6
dimensions.** Four against each row individually, not four on average across the
table. If a planned build fails, change the plan. Never edit a row to make room
for it.

The six dimensions are: **grammar**, **nav treatment**, **hero device**,
**act-sequence shape**, **close pattern**, **signature move**.

Dimension 6 is free, because a signature move is unique by definition. So the
gate really asks for three more out of the remaining five, and a build that
changes only grammar and world will fail it.

---

## The registry

| Build | Grammar | Nav treatment | Hero device | Act-sequence shape | Close pattern | Signature move | World | Port |
|---|---|---|---|---|---|---|---|---|
| safarinet (2026-10-21) | Live surface (the page is the 3D map product) | App chrome: left region index that jumps the rail + bottom status bar with live ground readout, route profile, 3D/Flat switch and the one CTA | Real-data three.js terrain of Kenya already running: country lit, neighbours in shadow, slow drift, empty-state panel beside it | pin → flow(+count) → pan (6 regions, map flies to centred card) → flow (authored silence) → long pin (route flight, peak) → flow + clip-path reveal; 6 acts, ~13.7 viewport-heights | Trip card wipes up; one card holds the shareable trip link and the email/WhatsApp input with consent; map holds the drawn route | Save regions, then the camera flies YOUR route low over real elevation data while the line draws ahead and the status-bar ground profile fills; the trip link reopens it | Satellite + elevation (Sentinel-2 cloudless 2016, Terrain Tiles), golden haze | Next.js 16 + R3F + GSAP ScrollTrigger (engine not used, owner-directed stack) |

---

## What is taken

Add a bullet here whenever a build claims something a later build should avoid
reusing: a grammar, a nav treatment, a close pattern, a signature move, an
act-count-and-length band. The shared columns are what the next build inherits
as a constraint, so writing them down is the whole point.

- **Live surface built as a 3D map with a fixed WebGL canvas and acts as panels over it** (safarinet).
- **Nav as region index + telemetry status bar** (safarinet).
- **Signature: fly-your-own-saved-route with a filling ground profile and a shareable link that replays it** (safarinet).
- **Close as a single card holding a share link plus contact field** (safarinet).
- **Hub layer on the live surface** (safarinet, 2026-10-26, an extension of the same build rather than a new row): a tap-driven explore map where hubs fly in, places pop out as cards with leader lines, and listings plot around a place beside a side panel.
- **Act shape pin / flow / pan / flow / long pin / flow at ~13.7vh** (safarinet). Note: it lands inside the 13.6-13.8vh band the skill flags; the next build should move off it.

---

## Appending a row

After shipping, add one line to the table and one bullet to **What is taken** if
the build claimed something new. Fill every column. Say what the build shares
with existing rows.

Rows are append-only. A build that has been superseded stays in the table,
because the space it occupies is still occupied.

---

## Worked example

The skill's author kept a registry of twelve builds across eight page grammars.
If you want to see what a filled-in table looks like, and which shapes tend to
collide, read `EXAMPLES.md` in the scroll-craft repository. Treat it as
illustration only: those rows are somebody else's builds and they do **not**
constrain yours.
