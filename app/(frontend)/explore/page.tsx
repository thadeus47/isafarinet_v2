import Link from "next/link";
import { HUBS, destsOf } from "@/lib/catalog/places";

export default function ExploreKenya() {
  return (
    <section className="xpanel is-country" aria-labelledby="x-title">
      <h1 id="x-title" className="xpanel__title">Pick a hub.</h1>
      <p className="xpanel__lede">Tap a town on the map, or rest on it, and the camera flies in to the places around it.</p>
      <ul className="hublist">
        {HUBS.map((h) => (
          <li key={h.id}>
            <Link href={`/explore/${h.id}`} data-hl={`hub-${h.id}`}>
              <strong>{h.town}</strong><span>{h.name}</span><small className="nums">{destsOf(h.id).length} places</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
