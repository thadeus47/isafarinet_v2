// Real places. Coordinates come from Wikipedia and OpenStreetMap (checked
// 2026-10-26); every distance on the site is computed from them. Nothing in
// this file is sample data: listings, prices and reviews live in listings.ts.
import type { RegionId } from "@/lib/geo/world";

export type Hub = {
  /** The URL segment. The six launch hubs share their id with their terrain region. */
  id: string;
  /** Terrain patch, photo look, music and listing vocabulary come from the region. */
  region: RegionId;
  /** The hub town, as the map pin names it. */
  town: string;
  name: string;
  lat: number; lon: number;
  /** Camera heading when the map flies in, degrees. */
  head: number;
};

export type Destination = {
  slug: string;
  hub: string;
  region: RegionId;
  name: string;
  lat: number; lon: number;
  /** One plain line about the place. */
  line: string;
  /** Compass bearings (deg) that stay on land, for plotting nearby stays. */
  spread: [number, number];
  /** How far out stays sit, km. */
  reach: [number, number];
  /** One guided tour and one activity offered at this place. */
  tour: string;
  activity: string;
};

export const HUBS: Hub[] = [
  { id: "coast", region: "coast", town: "Diani", name: "South Coast", lat: -4.316, lon: 39.586, head: 62 },
  { id: "mombasa", region: "coast", town: "Mombasa", name: "North Coast", lat: -4.0435, lon: 39.6682, head: 40 },
  { id: "kilifi", region: "coast", town: "Kilifi", name: "Kilifi Creek", lat: -3.6333, lon: 39.85, head: 40 },
  { id: "watamu", region: "coast", town: "Watamu", name: "Watamu Marine Park", lat: -3.35, lon: 40.0166, head: 35 },
  { id: "malindi", region: "coast", town: "Malindi", name: "Malindi and Marafa", lat: -3.2166, lon: 40.1166, head: 30 },
  { id: "lamu", region: "coast", town: "Lamu", name: "Lamu Archipelago", lat: -2.2717, lon: 40.902, head: 30 },
  { id: "tsavo", region: "tsavo", town: "Voi", name: "Tsavo", lat: -3.396, lon: 38.556, head: 292 },
  { id: "nairobi", region: "nairobi", town: "Nairobi", name: "Nairobi", lat: -1.373, lon: 36.858, head: 338 },
  { id: "mtkenya", region: "mtkenya", town: "Nanyuki", name: "Mt Kenya", lat: 0.006, lon: 37.073, head: 112 },
  { id: "naivasha", region: "naivasha", town: "Naivasha", name: "Naivasha", lat: -0.833, lon: 36.352, head: 332 },
  { id: "mara", region: "mara", town: "Talek", name: "Maasai Mara", lat: -1.444, lon: 35.211, head: 292 },
];

const PLACES: Omit<Destination, "region">[] = [
  // Tsavo
  { slug: "tsavo-east", hub: "tsavo", name: "Tsavo East", lat: -2.7786, lon: 38.7717,
    line: "Open plains of red earth along the Galana and Voi rivers. Coordinates mark the park centre.",
    spread: [0, 360], reach: [4, 14], tour: "Full-day game drive across Tsavo East", activity: "Sundowner at a waterhole" },
  { slug: "tsavo-west", hub: "tsavo", name: "Tsavo West", lat: -2.906, lon: 38.066,
    line: "Volcanic hills and lava flows around Kilaguni, with the Mzima Springs close by.",
    spread: [0, 360], reach: [3, 12], tour: "Game drive to Mzima Springs", activity: "Shetani lava flow walk" },
  { slug: "lugard-falls", hub: "tsavo", name: "Lugard Falls", lat: -3.0405, lon: 38.6965,
    line: "Rapids where the Galana River runs through grooved rock, on the road between Tsavo East's south and north.",
    spread: [0, 360], reach: [3, 11], tour: "Morning drive to Lugard Falls", activity: "Guided walk along the Galana" },
  { slug: "mudanda-rock", hub: "tsavo", name: "Mudanda Rock", lat: -3.1773, lon: 38.5257,
    line: "A long rock outcrop above a seasonal pool where elephants come to drink.",
    spread: [0, 360], reach: [3, 10], tour: "Afternoon drive to Mudanda Rock", activity: "Rock-top viewing at the pool" },
  // Around Voi. Added 2026-10-29; coordinates from OpenStreetMap (Nominatim).
  // Lodges are named only as landmarks: the listings here are still samples.
  { slug: "voi-gate", hub: "tsavo", name: "Voi Gate", lat: -3.3467, lon: 38.5667,
    line: "The Tsavo East entrance beside Voi town, with Voi Safari Lodge on the ridge above a busy waterhole. Coordinates mark the lodge at park HQ.",
    spread: [0, 360], reach: [2, 9], tour: "Morning game drive from Voi Gate", activity: "Waterhole watch from the ridge" },
  { slug: "taita-hills-sanctuary", hub: "tsavo", name: "Taita Hills Sanctuary", lat: -3.529, lon: 38.2421,
    line: "A private sanctuary below the Taita Hills, home to the Salt Lick Safari Lodge, raised on stilts over its waterholes.",
    spread: [0, 360], reach: [2, 9], tour: "Taita Hills Sanctuary game drive", activity: "Night drive in the sanctuary" },
  { slug: "aruba-dam", hub: "tsavo", name: "Aruba Dam", lat: -3.3517, lon: 38.819,
    line: "A dam on the Voi River in Tsavo East where elephants and buffalo gather in the dry months. Coordinates mark the lodge by the dam.",
    spread: [0, 360], reach: [3, 11], tour: "Full-day drive along the Voi River to Aruba", activity: "Birding walk at the dam" },
  { slug: "mzima-springs", hub: "tsavo", name: "Mzima Springs", lat: -2.9835, lon: 38.0217,
    line: "Clear pools in Tsavo West fed from under the Chyulu Hills, with hippos, crocodiles and an underwater viewing room.",
    spread: [0, 360], reach: [3, 11], tour: "Mzima Springs and Shetani drive", activity: "Underwater hide at Mzima" },
  { slug: "ngulia-hills", hub: "tsavo", name: "Ngulia Hills", lat: -3.014, lon: 38.2106,
    line: "An escarpment in Tsavo West above the Ngulia rhino sanctuary, known for its bird-ringing nights in November and December. Coordinates mark Ngulia Safari Lodge.",
    spread: [0, 360], reach: [3, 10], tour: "Ngulia rhino sanctuary drive", activity: "Escarpment sundowner" },
  { slug: "lake-chala", hub: "tsavo", name: "Lake Chala", lat: -3.3117, lon: 37.7124,
    line: "A deep blue crater lake on the Tanzanian border near Taveta, with Kilimanjaro behind it on clear mornings.",
    spread: [350, 470], reach: [2, 8], tour: "Lake Chala and Taveta day trip", activity: "Crater rim walk" },
  { slug: "lake-jipe", hub: "tsavo", name: "Lake Jipe", lat: -3.6019, lon: 37.7648,
    line: "A reed-fringed lake on the Tanzanian border at the far edge of Tsavo West, good for birds and quiet canoe trips.",
    spread: [340, 460], reach: [2, 8], tour: "Lake Jipe birding drive", activity: "Canoe trip with local fishermen" },
  // Coast
  { slug: "diani-beach", hub: "coast", name: "Diani Beach", lat: -4.3222, lon: 39.575,
    line: "A long white beach south of Mombasa, behind a coral reef.",
    spread: [190, 350], reach: [1, 5], tour: "Reef snorkelling trip", activity: "Colobus forest walk" },
  { slug: "shimba-hills", hub: "coast", name: "Shimba Hills", lat: -4.2572, lon: 39.3878,
    line: "Coastal forest and grassland on a plateau above the sea, home to sable antelope.",
    spread: [0, 360], reach: [3, 9], tour: "Shimba Hills game drive", activity: "Sheldrick Falls hike" },
  { slug: "wasini-island", hub: "coast", name: "Wasini Island", lat: -4.6639, lon: 39.378,
    line: "A small island off Shimoni, next to the Kisite-Mpunguti marine park.",
    spread: [300, 420], reach: [1, 6], tour: "Dhow trip to Kisite-Mpunguti", activity: "Coral garden walk on Wasini" },
  { slug: "mombasa-old-town", hub: "mombasa", name: "Mombasa Old Town", lat: -4.0628, lon: 39.6797,
    line: "Narrow streets and carved doors around Fort Jesus, built in 1593.",
    spread: [180, 360], reach: [1, 6], tour: "Old Town and Fort Jesus walk", activity: "Swahili street-food evening" },
  // Mombasa and Lamu. Added 2026-10-28; coordinates are approximate and are
  // flagged in each line until they are checked against OpenStreetMap.
  { slug: "haller-park", hub: "mombasa", name: "Haller Park", lat: -4.013, lon: 39.721,
    line: "Old cement quarries at Bamburi turned back into forest and ponds, with giraffes and giant tortoises. Coordinates are approximate.",
    spread: [180, 330], reach: [1, 5], tour: "Haller Park and Bamburi half day", activity: "Feeding time at the giraffe platform" },
  { slug: "nyali-beach", hub: "mombasa", name: "Nyali Beach", lat: -4.041, lon: 39.719,
    line: "A reef-sheltered beach just north of Tudor Creek. Coordinates are approximate.",
    spread: [200, 340], reach: [1, 4], tour: "Glass-bottom boat over the marine park", activity: "Kitesurf taster at low tide" },
  { slug: "jumba-la-mtwana", hub: "mombasa", name: "Jumba la Mtwana", lat: -3.945, lon: 39.770,
    line: "Coral-stone ruins of a 14th-century Swahili town among baobabs above the shore. Coordinates are approximate.",
    spread: [200, 340], reach: [1, 5], tour: "Mtwapa creek and ruins tour", activity: "Sunset dhow on Mtwapa Creek" },
  { slug: "lamu-old-town", hub: "lamu", name: "Lamu Old Town", lat: -2.2717, lon: 40.902,
    line: "A UNESCO-listed Swahili town of coral-stone houses, carved doors and donkey lanes, with no cars.",
    spread: [180, 300], reach: [0.6, 3], tour: "Old Town walk with a local historian", activity: "Swahili cooking afternoon" },
  { slug: "shela", hub: "lamu", name: "Shela", lat: -2.2925, lon: 40.9145,
    line: "A whitewashed village at the start of twelve kilometres of empty dune beach. Coordinates are approximate.",
    spread: [250, 340], reach: [0.5, 3], tour: "Dhow sail from Shela to Manda", activity: "Dune walk at sunrise" },
  { slug: "takwa-ruins", hub: "lamu", name: "Takwa Ruins", lat: -2.289, lon: 40.970,
    line: "The ruins of a walled Swahili town on Manda Island, reached by boat through the mangroves. Coordinates are approximate.",
    spread: [300, 400], reach: [1, 4], tour: "Mangrove channel trip to Takwa", activity: "Snorkelling at Manda Toto" },
  { slug: "matondoni", hub: "lamu", name: "Matondoni", lat: -2.251, lon: 40.853,
    line: "A fishing village on the west of Lamu Island where dhows are still built by hand. Coordinates are approximate.",
    spread: [40, 160], reach: [0.5, 3], tour: "Dhow yard visit and village walk", activity: "Crab fishing in the creek" },
  // North Coast hubs: Mombasa, Kilifi, Watamu. Added 2026-10-29; coordinates
  // from OpenStreetMap (Nominatim). Kept after Lamu so coast title indices hold.
  { slug: "bamburi-beach", hub: "mombasa", name: "Bamburi Beach", lat: -3.9906, lon: 39.7373,
    line: "A wide, reef-sheltered beach north of Mombasa, with the Mombasa Marine Park just offshore.",
    spread: [200, 340], reach: [1, 5], tour: "Mombasa Marine Park snorkel trip", activity: "Camel ride along the beach at low tide" },
  { slug: "bofa-beach", hub: "kilifi", name: "Bofa Beach", lat: -3.5994, lon: 39.884,
    line: "A long, quiet beach just north of Kilifi Creek, where the kitesurfers launch at high tide.",
    spread: [180, 340], reach: [1, 5], tour: "Kilifi Creek sunset dhow cruise", activity: "Kitesurf lesson at Bofa" },
  { slug: "watamu-beach", hub: "watamu", name: "Watamu Beach", lat: -3.35, lon: 40.0166,
    line: "White-sand bays on the edge of Watamu Marine National Park, where turtles nest and the reef is a short swim out.",
    spread: [210, 340], reach: [1, 5], tour: "Watamu Marine Park snorkel trip", activity: "Turtle conservation visit" },
  { slug: "mida-creek", hub: "watamu", name: "Mida Creek", lat: -3.3555, lon: 39.9699,
    line: "A tidal creek of mangroves south of Watamu, with a boardwalk over the mud flats and wading birds at low tide.",
    spread: [200, 380], reach: [1, 5], tour: "Mida Creek canoe trip at high tide", activity: "Mangrove boardwalk walk" },
  { slug: "gede-ruins", hub: "watamu", name: "Gede Ruins", lat: -3.3068, lon: 40.0179,
    line: "The coral-stone remains of a Swahili town abandoned in the 17th century, in the forest behind Watamu.",
    spread: [180, 380], reach: [1, 5], tour: "Gede Ruins guided walk", activity: "Kipepeo butterfly house visit" },
  { slug: "arabuko-sokoke", hub: "watamu", name: "Arabuko Sokoke Forest", lat: -3.3496, lon: 39.8555,
    line: "The largest coastal forest left in East Africa, home to the golden-rumped elephant shrew. Coordinates mark the forest centre.",
    spread: [0, 360], reach: [2, 8], tour: "Arabuko Sokoke forest drive", activity: "Dawn birding walk" },
  { slug: "malindi", hub: "malindi", name: "Malindi Old Town", lat: -3.2236, lon: 40.1299,
    line: "An old Swahili trading town with a Portuguese chapel and the pillar Vasco da Gama left in 1498. Coordinates mark the pillar.",
    spread: [200, 340], reach: [1, 5], tour: "Malindi Old Town heritage walk", activity: "Sunset at the Vasco da Gama Pillar" },
  // South Coast, Tiwi to Shimoni. Same source and date.
  { slug: "tiwi-beach", hub: "coast", name: "Tiwi Beach", lat: -4.2723, lon: 39.5977,
    line: "A quiet stretch of sand north of Diani, with rock pools and a lagoon at low tide.",
    spread: [200, 340], reach: [1, 4], tour: "Tiwi lagoon snorkel trip", activity: "Rock-pool walk at low tide" },
  { slug: "galu-kinondo", hub: "coast", name: "Galu Kinondo Beach", lat: -4.366, lon: 39.56,
    line: "The calm southern end of Diani: wide sand, shallow water behind the reef and a steady kitesurf wind.",
    spread: [200, 340], reach: [1, 4], tour: "Kitesurf course at Galu", activity: "Stand-up paddle in the lagoon" },
  { slug: "kaya-kinondo", hub: "coast", name: "Kaya Kinondo", lat: -4.3949, lon: 39.5459,
    line: "A sacred Digo forest by the shore, part of the UNESCO-listed Mijikenda Kaya forests, entered only with a local guide.",
    spread: [200, 340], reach: [1, 4], tour: "Kaya Kinondo forest walk with a Digo guide", activity: "Kinondo village visit" },
  { slug: "chale-island", hub: "coast", name: "Chale Island", lat: -4.445, lon: 39.5343,
    line: "A small forested island off the Kwale shore, reached by boat across the lagoon.",
    spread: [250, 340], reach: [2, 5], tour: "Boat trip to Chale Island", activity: "Snorkelling off Chale" },
  { slug: "funzi-island", hub: "coast", name: "Funzi Island", lat: -4.5795, lon: 39.4373,
    line: "A mangrove-ringed island south of Msambweni, reached by dhow up the Ramisi River. Coordinates mark Funzi village.",
    spread: [280, 400], reach: [1.5, 5], tour: "Funzi dhow and Ramisi River trip", activity: "Sandbank lunch at low tide" },
  { slug: "shimoni-caves", hub: "coast", name: "Shimoni Caves", lat: -4.6474, lon: 39.3805,
    line: "Coral caves at Shimoni, said to have held captives before the dhows sailed, now a community-run site.",
    spread: [300, 420], reach: [1, 5], tour: "Shimoni caves and village walk", activity: "Dolphin watching off Shimoni" },
  { slug: "mwaluganje", hub: "coast", name: "Mwaluganje Elephant Sanctuary", lat: -4.1174, lon: 39.4567,
    line: "A community-run elephant sanctuary on the northern edge of the Shimba Hills. Coordinates mark the conservancy centre.",
    spread: [0, 360], reach: [2, 8], tour: "Mwaluganje elephant drive", activity: "Elephant dung paper workshop" },
  // Kilifi, the rest of its hub. Same source and date.
  { slug: "mnarani-ruins", hub: "kilifi", name: "Mnarani Ruins", lat: -3.6417, lon: 39.8473,
    line: "The coral-stone mosques and tombs of an old Swahili town on the south bank of Kilifi Creek, by the bridge. Coordinates mark Mnarani village.",
    spread: [180, 360], reach: [1, 5], tour: "Mnarani Ruins and creek walk", activity: "Creek kayak at high tide" },
  { slug: "takaungu", hub: "kilifi", name: "Takaungu", lat: -3.6833, lon: 39.85,
    line: "An old Swahili village on a small creek mouth south of Kilifi, with a quiet beach below low cliffs. Coordinates are approximate.",
    spread: [190, 350], reach: [1, 5], tour: "Takaungu village and creek walk", activity: "Cliff-top beach afternoon" },
  { slug: "kuruwitu", hub: "kilifi", name: "Kuruwitu", lat: -3.8047, lon: 39.8331,
    line: "A marine reserve run by the local fishing community, who closed their reef to fishing and now guide snorkellers over it.",
    spread: [200, 340], reach: [1, 5], tour: "Kuruwitu reef snorkel with a community guide", activity: "Glass-bottom canoe over the reef" },
  // Malindi, the rest of its hub. Same source and date.
  { slug: "malindi-marine-park", hub: "malindi", name: "Malindi Marine Park", lat: -3.2596, lon: 40.1337,
    line: "One of Kenya's first marine parks, set up in 1968, with coral gardens and turtles a short boat ride south of town.",
    spread: [250, 360], reach: [1.5, 5], tour: "Glass-bottom boat over the coral gardens", activity: "Snorkelling at the coral gardens" },
  { slug: "marafa", hub: "malindi", name: "Hell's Kitchen, Marafa", lat: -3.0333, lon: 39.95,
    line: "A canyon of red, pink and white sandstone ridges inland from Malindi, at its best at sunset. Coordinates mark Marafa village.",
    spread: [0, 360], reach: [1, 6], tour: "Hell's Kitchen sunset trip", activity: "Canyon walk with a village guide" },
  { slug: "mambrui", hub: "malindi", name: "Mambrui", lat: -3.1145, lon: 40.158,
    line: "A quiet Swahili village north of Malindi, with tall white dunes near where the Sabaki River meets the sea.",
    spread: [200, 340], reach: [1, 5], tour: "Sabaki River mouth birding trip", activity: "Dune walk at Mambrui" },
  // Nairobi
  { slug: "nairobi-national-park", hub: "nairobi", name: "Nairobi National Park", lat: -1.3733, lon: 36.8589,
    line: "Savannah on the edge of the city, with the skyline behind the giraffes.",
    spread: [180, 360], reach: [3, 9], tour: "Early game drive in the park", activity: "Ivory Burning Site picnic" },
  { slug: "giraffe-centre", hub: "nairobi", name: "Giraffe Centre", lat: -1.3761, lon: 36.7461,
    line: "A raised platform in Lang'ata where you meet Rothschild's giraffes at eye level.",
    spread: [0, 360], reach: [1, 5], tour: "Giraffe Centre and Karen half day", activity: "Nature trail walk" },
  { slug: "karen-blixen-museum", hub: "nairobi", name: "Karen Blixen Museum", lat: -1.352, lon: 36.7125,
    line: "The farmhouse below the Ngong Hills where Karen Blixen lived from 1917 to 1931.",
    spread: [0, 360], reach: [1, 5], tour: "Karen heritage tour", activity: "Garden tea afternoon" },
  { slug: "ngong-hills", hub: "nairobi", name: "Ngong Hills", lat: -1.4, lon: 36.633,
    line: "A ridge of four knuckle-shaped peaks along the edge of the Rift Valley.",
    spread: [0, 180], reach: [2, 8], tour: "Ngong Hills ridge hike", activity: "Wind farm viewpoint ride" },
  // Mt Kenya
  { slug: "ol-pejeta", hub: "mtkenya", name: "Ol Pejeta", lat: 0.0224, lon: 36.8584,
    line: "A conservancy on the equator between the Aberdares and Mt Kenya. Coordinates are approximate.",
    spread: [0, 360], reach: [3, 10], tour: "Ol Pejeta game drive", activity: "Chimpanzee sanctuary visit" },
  { slug: "nanyuki-equator", hub: "mtkenya", name: "The Equator, Nanyuki", lat: -0.0001, lon: 37.0702,
    line: "The equator marker on the Nyeri to Nanyuki road.",
    spread: [0, 360], reach: [1, 5], tour: "Nanyuki town and equator stop", activity: "Coriolis demonstration" },
  { slug: "sirimon-gate", hub: "mtkenya", name: "Sirimon Gate", lat: 0.0052, lon: 37.2466,
    line: "The northern trailhead into Mt Kenya National Park.",
    spread: [180, 360], reach: [2, 8], tour: "Day hike to Old Moses", activity: "Forest birding walk" },
  { slug: "lewa", hub: "mtkenya", name: "Lewa", lat: 0.2, lon: 37.417,
    line: "A wildlife conservancy north of Mt Kenya. Coordinates mark the conservancy, not a gate.",
    spread: [0, 360], reach: [3, 10], tour: "Lewa game drive", activity: "Horseback ride" },
  // Naivasha
  { slug: "hells-gate", hub: "naivasha", name: "Hell's Gate", lat: -0.9158, lon: 36.3133,
    line: "A gorge between red cliffs, one of the few parks in Kenya you can cycle through.",
    spread: [0, 360], reach: [2, 8], tour: "Cycle Hell's Gate gorge", activity: "Gorge walk with a guide" },
  { slug: "crescent-island", hub: "naivasha", name: "Crescent Island", lat: -0.777, lon: 36.4087,
    line: "A sanctuary on Lake Naivasha where you walk among giraffes, zebras and wildebeest.",
    spread: [140, 300], reach: [1, 6], tour: "Boat ride and Crescent Island walk", activity: "Hippo-spotting boat ride" },
  { slug: "lake-naivasha", hub: "naivasha", name: "Lake Naivasha", lat: -0.7586, lon: 36.3554,
    line: "A freshwater lake in the Rift Valley, known for hippos and birdlife.",
    spread: [180, 330], reach: [2, 7], tour: "Lake boat ride", activity: "Fish eagle feeding" },
  { slug: "mount-longonot", hub: "naivasha", name: "Mount Longonot", lat: -0.9162, lon: 36.4473,
    line: "A dormant volcano with a walk around its crater rim.",
    spread: [0, 360], reach: [3, 9], tour: "Crater rim hike", activity: "Sunrise summit walk" },
  // Maasai Mara
  { slug: "talek", hub: "mara", name: "Talek Gate", lat: -1.4432, lon: 35.2073,
    line: "The gate by the Talek River, on the eastern side of the reserve.",
    spread: [0, 360], reach: [2, 9], tour: "Full-day Mara game drive", activity: "Maasai village visit" },
  { slug: "sekenani", hub: "mara", name: "Sekenani Gate", lat: -1.521, lon: 35.3374,
    line: "The main southeastern entrance to the reserve.",
    spread: [0, 360], reach: [2, 8], tour: "Morning game drive from Sekenani", activity: "Bush breakfast" },
  { slug: "musiara", hub: "mara", name: "Musiara", lat: -1.2987, lon: 35.0636,
    line: "Marshland in the north of the reserve, near the Mara River crossings.",
    spread: [0, 360], reach: [2, 8], tour: "River crossing drive", activity: "Hot air balloon flight" },
  { slug: "mara-triangle", hub: "mara", name: "Mara Triangle", lat: -1.2584, lon: 34.9976,
    line: "The western part of the reserve, below the Oloololo escarpment. Coordinates mark Oloololo Gate.",
    spread: [60, 200], reach: [2, 8], tour: "Mara Triangle game drive", activity: "Escarpment sundowner" },
];

const REGION_OF = Object.fromEntries(HUBS.map((h) => [h.id, h.region])) as Record<string, RegionId>;
export const DESTINATIONS: Destination[] = PLACES.map((d) => ({ ...d, region: REGION_OF[d.hub] }));

export const hubById = (id: string) => HUBS.find((h) => h.id === id);
export const destBySlug = (slug: string) => DESTINATIONS.find((d) => d.slug === slug);
export const destsOf = (hub: string) => DESTINATIONS.filter((d) => d.hub === hub);
