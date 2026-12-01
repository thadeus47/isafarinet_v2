"use client";
// Checkout: the request summary, the guest's details, then M-Pesa or card.
// The amount shown comes from quote(); the server recomputes it before charging.
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isStay, type Listing } from "@/lib/catalog/listings";
import { DEPOSIT_RATE, money, quote } from "@/lib/catalog/quote";
import Price from "@/components/catalog/Price";

type Mode = "off" | "test" | "live";
type Stage = { s: "form" } | { s: "busy" } | { s: "phone"; ref: string; text: string } | { s: "error"; text: string };
type Gateways = { mpesa: string; card: string };

const fmtDate = (iso: string, add = 0) => {
  const d = new Date(iso + "T00:00"); d.setDate(d.getDate() + add);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
};

export default function Checkout({ listing, payments, gateways }: { listing: Listing; payments: Mode; gateways: Gateways }) {
  const sp = useSearchParams();
  const router = useRouter();
  const optionId = sp.get("o") ?? listing.options[0].id;
  const date = sp.get("d") ?? "";
  const nights = Number(sp.get("n") ?? 1), guests = Number(sp.get("g") ?? 2);
  const q = quote(listing, { optionId, guests, nights });
  const stay = isStay(listing.kind);
  const [method, setMethod] = useState<"mpesa" | "card">("mpesa");
  const [stage, setStage] = useState<Stage>({ s: "form" });
  const [left, setLeft] = useState(0);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (poll.current) clearInterval(poll.current); }, []);

  if (!q.ok || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return (
      <div className="co__empty">
        <p>This request is missing a date or an option.</p>
        <a className="btn btn--primary" href={`/listing/${listing.slug}#availability`}>Choose dates</a>
      </div>
    );
  }

  // The gateways give the guest up to 180 seconds to approve; poll every 3 s for a little longer.
  // Daraja payments are looked up by their CheckoutRequestID, which rides along in the URL.
  function watch(ref: string, checkout: string | null) {
    const qs = `reference=${encodeURIComponent(ref)}${checkout ? `&checkout=${encodeURIComponent(checkout)}` : ""}`;
    const done = `/booking/${ref}${checkout ? `?c=${encodeURIComponent(checkout)}` : ""}`;
    let ticks = 0;
    setLeft(180);
    poll.current = setInterval(async () => {
      const remain = Math.max(0, 189 - ++ticks * 3);
      setLeft(remain);
      try {
        const r = await fetch(`/api/pay/status?${qs}`);
        const j = await r.json();
        if (j.status === "success") { clearInterval(poll.current!); router.push(done); return; }
        if (j.status === "failed") {
          clearInterval(poll.current!);
          setStage({ s: "error", text: `The M-Pesa payment did not go through${j.message ? ` (${j.message})` : ""}. Nothing was taken. You can try again.` });
          return;
        }
      } catch { /* a dropped poll is retried on the next tick */ }
      if (remain <= 0) {
        clearInterval(poll.current!);
        router.push(done);
      }
    }, 3000);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setStage({ s: "busy" });
    const body = {
      slug: listing.slug, optionId, date, nights, guests,
      name: f.get("name"), email: f.get("email"), phone: f.get("phone"),
    };
    try {
      const r = await fetch(`/api/pay/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) {
        setStage({ s: "error", text: r.status === 503 ? `${j.error} Nothing was charged.` : j.error ?? "Something went wrong. Nothing was charged." });
        return;
      }
      if (method === "card") { window.location.assign(j.url); return; }
      setStage({ s: "phone", ref: j.reference, text: j.text ?? "Check your phone and enter your M-Pesa PIN." });
      watch(j.reference, j.checkout ?? null);
    } catch {
      setStage({ s: "error", text: "We could not reach the payment service. Nothing was charged. Please try again." });
    }
  }

  const busy = stage.s === "busy" || stage.s === "phone";
  return (
    <div className="co">
      <section className="co__summary" aria-labelledby="co-sum">
        <h2 id="co-sum" className="sec__title">Your request</h2>
        <p className="co__what"><strong>{q.option.name}</strong> · {guests} guest{guests > 1 ? "s" : ""}</p>
        <p className="co__when">
          {fmtDate(date)}{stay && <> to {fmtDate(date, nights)} <span className="muted nums">({nights} night{nights > 1 ? "s" : ""})</span></>}
        </p>
        <dl className="sum">
          {q.lines.map((l) => <div key={l.label}><dt>{l.label}</dt><dd className="nums">{money(l.amount)}</dd></div>)}
          <div className="sum__total"><dt>Total</dt><dd className="nums"><Price kes={q.total} /></dd></div>
          <div className="sum__dep"><dt>Deposit now ({Math.round(DEPOSIT_RATE * 100)}%)</dt><dd className="nums"><Price kes={q.deposit} /></dd></div>
          <div><dt>Balance, paid to the operator</dt><dd className="nums">{money(q.balance)}</dd></div>
        </dl>
        <ol className="co__steps">
          <li>You pay the deposit now.</li>
          <li>The operator has 24 hours to confirm.</li>
          <li>If they decline or do not answer, the deposit is refunded in full.</li>
        </ol>
        <p className="bookbox__fine">Charged in KES. US dollar amounts are approximate, at the day&apos;s rate. Sample listing and sample deposit policy. Park and conservancy fees are paid at the gate.</p>
      </section>

      <form className="co__form" onSubmit={submit} aria-labelledby="co-pay">
        <h2 id="co-pay" className="sec__title">Pay the deposit</h2>
        {payments === "test" && <p className="co__mode">Test mode. No real money moves.{gateways.mpesa === "Paystack" && <> M-Pesa test number: <span className="nums">0710 000 000</span>.</>}</p>}
        {payments === "off" && <p className="co__mode is-off">Payments are not connected on this preview. You can fill this in, but nothing will be charged.</p>}

        <label className="fld"><span>Full name</span><input name="name" autoComplete="name" required minLength={2} disabled={busy} /></label>
        <label className="fld"><span>Email</span><input name="email" type="email" autoComplete="email" required disabled={busy} /></label>

        <fieldset className="paym" disabled={busy}>
          <legend>Pay with</legend>
          <label className={`paym__opt${method === "mpesa" ? " is-on" : ""}`}>
            <input type="radio" name="method" value="mpesa" checked={method === "mpesa"} onChange={() => setMethod("mpesa")} />
            <span><strong>M-Pesa</strong><small>A payment prompt is sent to your phone</small></span>
          </label>
          <label className={`paym__opt${method === "card" ? " is-on" : ""}`}>
            <input type="radio" name="method" value="card" checked={method === "card"} onChange={() => setMethod("card")} />
            <span><strong>Card</strong><small>Visa or Mastercard, on {gateways.card}&apos;s secure page</small></span>
          </label>
        </fieldset>

        <label className="fld">
          <span>{method === "mpesa" ? "M-Pesa phone number" : "Phone or WhatsApp (optional)"}</span>
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" required={method === "mpesa"} disabled={busy} />
        </label>

        {stage.s === "phone" ? (
          <div className="stk" role="status" aria-live="polite">
            <span className="stk__pulse" aria-hidden="true" />
            <p><strong>Check your phone.</strong> {stage.text}</p>
            <p className="muted nums">Waiting for M-Pesa · {left}s</p>
          </div>
        ) : (
          <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
            {stage.s === "busy" ? "Starting payment…" : method === "mpesa" ? `Send M-Pesa prompt for ${money(q.deposit)}` : `Pay ${money(q.deposit)} by card`}
          </button>
        )}
        <p className={`co__msg${stage.s === "error" ? " is-warn" : ""}`} role="alert">{stage.s === "error" ? stage.text : ""}</p>
        <p className="bookbox__fine">Card and M-Pesa details go straight to {gateways.mpesa === gateways.card ? gateways.card : `${gateways.card} (card) and ${gateways.mpesa} (M-Pesa)`}. Safarinet never sees or stores them.</p>
      </form>
    </div>
  );
}
