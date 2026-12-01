"use client";
// The end of the landing: the saved route becomes a plan. Nights per stop, the
// sample "from" price of a room, a running total, and two ways forward:
// send the trip to someone on WhatsApp, or go and look at the stays.
import { useState } from "react";
import { fmt, NAME, type RegionId } from "@/lib/geo/world";
import Price from "@/components/catalog/Price";

export type StayPlan = { stays: number; from: number };
export type PlanStop = { id: RegionId; detail: string; km: number };
export type PlanFact = { label: string; value: string; note?: string };

// A first guess a visitor can change: longer where the days are slower.
const DEFAULT_NIGHTS: Record<RegionId, number> = { coast: 3, tsavo: 2, nairobi: 1, mtkenya: 2, naivasha: 1, mara: 2 };
const nightsLabel = (n: number) => `${n} night${n === 1 ? "" : "s"}`;

export default function TripPlan({ stops, plans, link, crowKm, facts }: {
  stops: PlanStop[];
  plans: Record<RegionId, StayPlan>;
  link: string;
  crowKm: number;
  facts: PlanFact[];
}) {
  const [nights, setNights] = useState(DEFAULT_NIGHTS);
  const bump = (id: RegionId, d: number) => setNights((n) => ({ ...n, [id]: Math.min(14, Math.max(1, n[id] + d)) }));

  const total = stops.reduce((a, s) => a + nights[s.id], 0);
  const staysFrom = stops.reduce((a, s) => a + plans[s.id].from * nights[s.id], 0);
  const first = stops[0]?.id;

  // Prices are sample data, so they stay out of the message; the plan itself is real.
  const message = [
    "My Kenya trip, planned on Safarinet:",
    ...stops.map((s, i) => `${i + 1}. ${NAME[s.id]}: ${nightsLabel(nights[s.id])}`),
    `${nightsLabel(total)}${crowKm ? `, ${fmt(crowKm)} km as the crow flies` : ""}.`,
    link,
  ].join("\n");
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(message)}`;

  return (
    <article className="trip plan">
      <div className="plan__head">
        <h2 className="trip__title">Your trip</h2>
        <p className="plan__total nums" aria-live="polite">{nightsLabel(total)} · {stops.length} stops</p>
      </div>
      <ol className="plan__stops">
        {stops.map((s, i) => {
          const p = plans[s.id], n = nights[s.id];
          return (
            <li key={s.id}>
              <span className="plan__n" aria-hidden="true">{i + 1}</span>
              <div className="plan__where">
                <p className="plan__name">{NAME[s.id]} <small>{s.detail}{i ? ` · ${fmt(s.km)} km` : ""}</small></p>
                <p className="plan__price">
                  {p.from > 0 && <>From <Price kes={p.from} /> a night · </>}
                  {/* A full page load: the explore map runs its own scene. */}
                  <a href={`/explore/${s.id}`}>See {p.stays} stays →</a>
                </p>
              </div>
              <div className="plan__step" role="group" aria-label={`Nights in ${NAME[s.id]}`}>
                <button type="button" onClick={() => bump(s.id, -1)} disabled={n <= 1} aria-label={`One night fewer in ${NAME[s.id]}`}>−</button>
                <output className="nums">{n}</output>
                <button type="button" onClick={() => bump(s.id, 1)} disabled={n >= 14} aria-label={`One more night in ${NAME[s.id]}`}>+</button>
              </div>
            </li>
          );
        })}
      </ol>

      <dl className="trip__facts plan__facts">
        <div>
          <dt>Stays from</dt>
          <dd className="nums"><Price kes={staysFrom} /><small>One room, {nightsLabel(total)}. Sample prices.</small></dd>
        </div>
        {facts.map((f) => (
          <div key={f.label}><dt>{f.label}</dt><dd className="nums">{f.value}{f.note && <small>{f.note}</small>}</dd></div>
        ))}
      </dl>

      <div className="plan__acts">
        <a className="btn btn--primary plan__wa" href={whatsapp} target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.7a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.2-.4-.3Z" /></svg>
          Send this trip on WhatsApp
        </a>
        {first && <a className="btn btn--ghost" href={`/explore/${first}`}>Start with {NAME[first]} →</a>}
      </div>
    </article>
  );
}
