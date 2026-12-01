"use client";
// Availability and the request: pick a day, an option and the party, see the
// price from quote(), then go to checkout. Availability is sample data, and
// every request is still confirmed by the operator (PRD BOOK-3).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isFull, isStay, type Listing } from "@/lib/catalog/listings";
import { money, quote } from "@/lib/catalog/quote";
import Price from "@/components/catalog/Price";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const noSub = () => () => {};
const todayKey = () => iso(new Date());
const nightsLabel = (n: number) => `${n} night${n === 1 ? "" : "s"}`;
const DOW = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function Month({ first, listing, min, start, nights, fits, onPick }: {
  first: Date; listing: Listing; min: Date; start: string | null; nights: number; fits: (k: string) => boolean; onPick: (d: string) => void;
}) {
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const end = start ? iso(addDays(new Date(start + "T00:00"), nights - 1)) : null;
  return (
    <div className="cal__month">
      <p className="cal__name">{first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
      <div className="cal__grid" role="grid" aria-label={first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}>
        {DOW.map((d) => <span key={d} className="cal__dow" aria-hidden="true">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const day = new Date(first.getFullYear(), first.getMonth(), i + 1);
          const k = iso(day);
          const past = day < min, full = !past && isFull(listing.slug, k);
          // Open tonight, but a later night of the stay is taken: offering it would only lead to "full".
          const short = !past && !full && !fits(k);
          const inRange = start && end && k >= start && k <= end;
          return (
            <button key={k} type="button" disabled={past || full || short}
              className={`cal__day${full ? " is-full" : ""}${short ? " is-short" : ""}${k === start ? " is-start" : ""}${inRange ? " is-range" : ""}`}
              aria-pressed={k === start} aria-label={`${day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}${full ? ", full" : short ? `, no room for ${nights} nights` : past ? ", not bookable" : ""}`}
              onClick={() => onPick(k)}>
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function BookingBox({ listing }: { listing: Listing }) {
  const stay = isStay(listing.kind);
  // Dates depend on the visitor's clock and zone, so the calendar renders on the client only.
  const todayIso = useSyncExternalStore(noSub, todayKey, () => null);
  const mounted = todayIso !== null;
  const today = useMemo(() => new Date((todayIso ?? "2000-01-01") + "T00:00"), [todayIso]);
  // The operator needs a full day to answer, so the earliest date is two days out.
  const min = addDays(today, 2);
  const [page, setPage] = useState(0);
  const [start, setStart] = useState<string | null>(null);
  const [nights, setNights] = useState(stay ? 2 : 1);
  const [guests, setGuests] = useState(2);
  const [optionId, setOptionId] = useState(listing.options[0].id);

  const q = useMemo(() => quote(listing, { optionId, guests, nights }), [listing, optionId, guests, nights]);
  const clash = useMemo(() => {
    if (!start || !stay) return null;
    for (let i = 1; i < nights; i++) {
      const k = iso(addDays(new Date(start + "T00:00"), i));
      if (isFull(listing.slug, k)) return k;
    }
    return null;
  }, [start, nights, stay, listing.slug]);

  // A start day works when every night of the stay is free (the morning you leave need not be).
  const n = stay ? nights : 1;
  const fits = useCallback((k: string) => {
    const d0 = new Date(k + "T00:00");
    for (let i = 0; i < n; i++) if (isFull(listing.slug, iso(addDays(d0, i)))) return false;
    return true;
  }, [listing.slug, n]);
  // The three soonest windows that fit, so nobody has to hunt the calendar.
  const soonest = useMemo(() => {
    if (!mounted) return [];
    const out: string[] = [];
    for (let i = 0; i < 180 && out.length < 3; i++) {
      const k = iso(addDays(min, i));
      if (fits(k)) out.push(k);
    }
    return out;
    // min is derived from today; todayIso is its stable key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, todayIso, fits]);
  const pick = (k: string) => {
    setStart(k);
    const d = new Date(k + "T00:00");
    setPage(Math.max(0, (d.getFullYear() - today.getFullYear()) * 12 + d.getMonth() - today.getMonth()));
  };
  const span = (k: string) => {
    const a = new Date(k + "T00:00"), b = addDays(a, n);
    const f = (d: Date, month = true) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", ...(month ? { month: "short" } : {}) });
    // Same month: name it once ("Tue 17 → Thu 19 Nov").
    return !stay ? f(a) : a.getMonth() === b.getMonth() ? `${f(a, false)} → ${f(b)}` : `${f(a)} → ${f(b)}`;
  };

  // The bar that follows the visitor down the page while the box itself is off screen.
  const boxRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState(false);
  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const r = boxRef.current?.getBoundingClientRect();
      if (!r) return;
      setBar(window.scrollY > window.innerHeight * 0.5 && (r.top > window.innerHeight || r.bottom < 0));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(check); };
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    check();
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);
  const fromPrice = Math.min(...listing.options.map((o) => o.price));

  const m0 = new Date(today.getFullYear(), today.getMonth() + page, 1);
  const m1 = new Date(today.getFullYear(), today.getMonth() + page + 1, 1);
  const href = start && q.ok && !clash
    ? `/book/${listing.slug}?o=${optionId}&d=${start}&n=${stay ? nights : 1}&g=${guests}` : null;

  return (
    <>
    <div className="bookbox" id="availability" ref={boxRef}>
      <h2 className="bookbox__title">Availability</h2>
      <p className="bookbox__fine">Sample calendar. Struck-through days are full{stay ? `; shaded days have no room for ${nightsLabel(n)}` : ""}. The operator confirms every request within 24 hours, or your deposit is refunded in full.</p>

      {soonest.length > 0 && (
        <div className="soon">
          <p className="soon__label">Soonest open{stay ? ` for ${nightsLabel(n)}` : ""}</p>
          <div className="soon__chips">
            {soonest.map((k) => (
              <button key={k} type="button" className="soon__chip" aria-pressed={k === start} onClick={() => pick(k)}>{span(k)}</button>
            ))}
          </div>
        </div>
      )}

      <div className="cal">
        <div className="cal__head">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} aria-label="Previous month">‹</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPage((p) => Math.min(10, p + 1))} aria-label="Next month">›</button>
        </div>
        <div className="cal__months">
          {mounted && <>
          <Month first={m0} listing={listing} min={min} start={start} nights={n} fits={fits} onPick={setStart} />
          <Month first={m1} listing={listing} min={min} start={start} nights={n} fits={fits} onPick={setStart} />
          </>}
        </div>
      </div>

      <div className="bookbox__fields">
        <label className="fld">
          <span>{stay ? "Room" : "Option"}</span>
          <select value={optionId} onChange={(e) => setOptionId(e.target.value)}>
            {listing.options.map((o) => <option key={o.id} value={o.id}>{o.name} · {money(o.price)}</option>)}
          </select>
        </label>
        {stay && (
          <label className="fld fld--sm">
            <span>Nights</span>
            <input type="number" min={1} max={21} value={nights} onChange={(e) => setNights(Math.max(1, Math.min(21, Number(e.target.value) || 1)))} inputMode="numeric" />
          </label>
        )}
        <label className="fld fld--sm">
          <span>Guests</span>
          <input type="number" min={1} max={12} value={guests} onChange={(e) => setGuests(Math.max(1, Math.min(12, Number(e.target.value) || 1)))} inputMode="numeric" />
        </label>
      </div>

      {q.ok && (
        <dl className="sum">
          {q.lines.map((l) => <div key={l.label}><dt>{l.label}</dt><dd className="nums">{money(l.amount)}</dd></div>)}
          <div className="sum__total"><dt>Total</dt><dd className="nums"><Price kes={q.total} /></dd></div>
          <div className="sum__dep"><dt>Deposit today</dt><dd className="nums"><Price kes={q.deposit} /></dd></div>
        </dl>
      )}
      <p className="bookbox__msg" role="status">
        {!q.ok ? q.error : clash ? `${new Date(clash + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" })} is full. Pick other dates or fewer nights.` : !start ? "Pick a start date on the calendar." : ""}
      </p>
      {href
        ? <a className="btn btn--primary btn--block" href={href}>Request to book</a>
        : <button type="button" className="btn btn--primary btn--block" disabled>Request to book</button>}
    </div>

    <div className={`bookbar${bar ? " is-on" : ""}`} aria-hidden={!bar} inert={!bar}>
      <p className="bookbar__read nums">
        {href && q.ok
          ? <><strong>{span(start!)}</strong><small>Deposit today <Price kes={q.deposit} /></small></>
          : <><strong>from <Price kes={fromPrice} /></strong><small>{soonest[0] ? `Next open: ${span(soonest[0])}` : "Pick your dates"}</small></>}
      </p>
      {href
        ? <a className="btn btn--primary" href={href}>Request to book</a>
        : <a className="btn btn--primary" href="#availability">Check dates</a>}
    </div>
    </>
  );
}
