// The listing's opening view while no photos exist: the real satellite plate
// under the stay, centred on its plotted point, with the landmark it is near.
// Server-rendered and pure CSS. Positions are in container-width units (cqw),
// so the same numbers hold at every screen size.
import Price from "@/components/catalog/Price";
import meta from "@/public/terrain/meta.json";
import { coord } from "@/lib/geo/world";
import { kmLabel } from "@/lib/geo/distance";

type Box = { w: number; e: number; s: number; n: number };
type Plate = { box: Box; tw: number; th: number; url: string };

const KM_LAT = 110.57;
const inside = (b: Box, lat: number, lon: number) => lon > b.w && lon < b.e && lat > b.s && lat < b.n;

/** Coarse to sharp, so a sharper plate always paints over the one beneath it. */
function platesUnder(lat: number, lon: number): Plate[] {
  const out: Plate[] = [{ box: meta.bbox, tw: meta.country.tex[0], th: meta.country.tex[1], url: "/terrain/country-c.jpg" }];
  if (inside(meta.corridor, lat, lon)) out.push({ box: meta.corridor, tw: meta.corridorTex[0], th: meta.corridorTex[1], url: "/terrain/corridor-c.jpg" });
  for (const [id, r] of Object.entries(meta.regions)) {
    if (inside(r.box, lat, lon)) out.push({ box: r.box, tw: r.tex, th: r.tex, url: `/terrain/r-${id}-c.jpg` });
  }
  for (const d of meta.detail) {
    if (inside(d.box, lat, lon)) out.push({ box: d.box, tw: d.tex, th: d.tex, url: `/terrain/d-${d.id}-c.jpg` });
  }
  return out;
}

const niceKm = (v: number) => [0.5, 1, 2, 5, 10, 20].reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const pct = (n: number) => `${n.toFixed(3)}%`;

export default function SatHero({ lat, lon, title, landmark, price, basis }: {
  lat: number; lon: number; title: string;
  landmark: { name: string; lat: number; lon: number };
  price: number; basis: string;
}) {
  const kmLon = 111.32 * Math.cos((lat * Math.PI) / 180);
  // Landmark offset from the stay, km east and km south.
  const dx = (landmark.lon - lon) * kmLon, dy = (lat - landmark.lat) * KM_LAT;
  const dist = Math.hypot(dx, dy);
  // Wide enough to hold the landmark in a 21:9 frame, never so tight the plate turns to mush.
  // The pin sits at 44% height on a wide screen, leaving the lower band for the price.
  const viewKm = Math.max(18, Math.abs(dx) * 2.6, Math.abs(dy) * 9);   // 9: clear of the coordinates chip above and the price band below
  const plates = platesUnder(lat, lon);
  const scaleKm = niceKm(viewKm / 6);

  // --z zooms in on narrow screens; --cy is where the pin sits vertically.
  const cq = (km: number) => `calc(var(--z) * ${(km / viewKm * 100).toFixed(3)}cqw)`;
  const at = (ex: number, sy: number) => ({ left: `calc(50% + ${cq(ex)})`, top: `calc(var(--cy) + ${cq(sy)})` });

  return (
    <figure className="sat" aria-label={`Satellite view of where ${title} is plotted, ${kmLabel(dist)} from ${landmark.name}`}>
      <div className="sat__view">
      <div className="sat__world" aria-hidden="true">
        {plates.map((p) => {
          const wKm = (p.box.e - p.box.w) * kmLon;
          const fx = (lon - p.box.w) / (p.box.e - p.box.w), fy = (p.box.n - lat) / (p.box.n - p.box.s);
          return (
            <span key={p.url} className="sat__plate" style={{
              backgroundImage: `url(${p.url})`, width: cq(wKm), aspectRatio: `${p.tw} / ${p.th}`,
              translate: `${pct(-fx * 100)} ${pct(-fy * 100)}`,
            }} />
          );
        })}
        {dist > 0.3 && (
          <>
            <span className="sat__leg" style={{ width: cq(dist), rotate: `${Math.atan2(dy, dx)}rad` }} />
            <span className="sat__mark" style={at(dx, dy)}><span>{landmark.name}</span></span>
          </>
        )}
        <span className="sat__pin" />
      </div>

      <div className="sat__shade" aria-hidden="true" />
      <p className="sat__read nums">Satellite · {coord(lat, lon)}{dist > 0.3 ? ` · ${kmLabel(dist)} to ${landmark.name}` : ""}</p>
      <div className="sat__scale nums" aria-hidden="true"><i style={{ width: cq(scaleKm) }} />{scaleKm} km</div>
      </div>

      <div className="sat__cta">
        <p className="sat__price nums">from <Price kes={price} strong /> <small>{basis}</small></p>
        <a className="btn btn--primary" href="#availability">Check dates</a>
      </div>
      <figcaption className="sat__credit">
        The real ground where this sample stay is plotted. Photos are on their way. Imagery: Sentinel-2 cloudless 2016 by EOX, CC BY 4.0.
      </figcaption>
    </figure>
  );
}
