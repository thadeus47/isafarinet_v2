// Every photo the hub layer shows. Each one is generated (scripts/media.mjs)
// from one preamble plus one scene, and is captioned on the site as sample
// imagery. `available` is written by the script; a key that is not in it
// falls back to the real satellite crop or a plain swatch, never a broken image.
import available from "./media.json";
import { DESTINATIONS, HUBS } from "./places";

export const PREAMBLE =
  "Documentary travel photograph for a Kenyan safari magazine. Full-frame camera, 35mm lens, natural light, " +
  "late afternoon sun, warm but true colour, gentle film grain, deep shadows kept open. Real places, real materials, " +
  "nothing staged. No text, no signage, no logos, no watermark, no people looking at the camera.";

type Entry = { scene: string; ar: "16:9" | "4:3" | "3:2" | "21:9" };

const HUB_LOOK: Record<string, string> = {
  tsavo: "red laterite earth, doum palms and dry commiphora bush, Taita Hills on the horizon",
  coast: "coral rag, coconut palms, white sand and turquoise Indian Ocean water",
  nairobi: "highland savannah with acacia trees, Ngong Hills in the distance",
  mtkenya: "high equatorial grassland, cedar forest, the jagged peaks of Mt Kenya far off",
  naivasha: "yellow fever acacia woodland on a Rift Valley lakeshore, volcanic hills behind",
  mara: "rolling golden grass plains with lone balanites trees, big open sky",
};

const scenes: Record<string, Entry> = {
  "room-tent": { scene: "Interior of a canvas safari tent: four-poster bed with white linen, wooden floor, campaign chest, rolled-up flaps showing bush outside.", ar: "3:2" },
  "room-lodge": { scene: "Stone and thatch lodge bedroom: king bed, kikoi throws, carved wooden furniture, wide window onto the bush.", ar: "3:2" },
  "room-hotel": { scene: "Simple bright town hotel double room: neat bed, small desk, ceiling fan, window with green garden outside.", ar: "3:2" },
  "room-suite": { scene: "Spacious safari suite with a sitting area, copper bath tub by an open deck, afternoon light.", ar: "3:2" },
  bath: { scene: "Open-air safari bathroom: stone basin, rain shower on a wooden deck screened by reeds.", ar: "3:2" },
  dining: { scene: "Dinner table laid outside a safari camp at dusk: lanterns, enamel plates, bush silhouettes.", ar: "3:2" },
};

for (const d of DESTINATIONS) {
  scenes[`dest-${d.slug}`] = { scene: `${d.name}, Kenya. ${d.line} Landscape view, ${HUB_LOOK[d.region]}.`, ar: "4:3" };
}
// One set per region: the coast's three hubs share their stays' photography.
for (const h of HUBS.filter((x) => x.id === x.region)) {
  const look = HUB_LOOK[h.id];
  scenes[`${h.id}-camp-1`] = { scene: `Exterior of a small tented safari camp: canvas tents on raised wooden decks, ${look}.`, ar: "3:2" };
  scenes[`${h.id}-camp-2`] = { scene: `A single canvas safari tent with a shaded verandah and two chairs, ${look}, low sun.`, ar: "3:2" };
  scenes[`${h.id}-lodge-1`] = { scene: `Safari lodge of stone and thatch with a long verandah and a small pool, ${look}.`, ar: "3:2" };
  scenes[`${h.id}-lodge-2`] = { scene: `Lodge lounge deck at sunset overlooking a waterhole, ${look}.`, ar: "3:2" };
  scenes[`${h.id}-hotel-1`] = { scene: `Modest two-storey town hotel with a garden courtyard and bougainvillea, ${h.town}, Kenya.`, ar: "3:2" };
  scenes[`${h.id}-hotel-2`] = { scene: `Guesthouse garden with a few cottages and a shaded terrace, near ${h.town}, Kenya.`, ar: "3:2" };
  scenes[`${h.id}-tour`] = { scene: `Open-sided safari vehicle with guests seen from behind, watching wildlife, ${look}.`, ar: "3:2" };
  scenes[`${h.id}-activity`] = { scene: `A guide leading a small group on foot, seen from behind, ${look}.`, ar: "3:2" };
  scenes[`pano-${h.id}`] = { scene: `Very wide panorama from a camp deck, sweeping horizon, ${look}.`, ar: "21:9" };
}

export const MEDIA = scenes;
export type MediaKey = keyof typeof scenes;

const have = new Set<string>(available as string[]);
export const hasMedia = (key: string) => have.has(key);
export const mediaSrc = (key: string) => (have.has(key) ? `/media/${key}.webp` : null);
