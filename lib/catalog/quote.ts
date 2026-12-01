// The one pricing function (TECHNICAL-PLAN: quote()). The "from" price, the
// booking page and the payment route all call it, so the browser never sets
// an amount. The deposit rate is a sample policy until the PRD settles it.
import type { Listing } from "./listings";

export const DEPOSIT_RATE = 0.3;

export type QuoteInput = { optionId: string; guests: number; nights: number };
export type Quote = {
  ok: true;
  option: Listing["options"][number];
  lines: { label: string; amount: number }[];
  total: number;
  deposit: number;
  balance: number;
  units: number;
} | { ok: false; error: string };

export const money = (n: number) => `KES ${Math.round(n).toLocaleString("en-US")}`;

export function quote(listing: Listing, { optionId, guests, nights }: QuoteInput): Quote {
  const option = listing.options.find((o) => o.id === optionId);
  if (!option) return { ok: false, error: "Choose an option." };
  if (!Number.isInteger(guests) || guests < 1 || guests > 12) return { ok: false, error: "Guests must be between 1 and 12." };
  const n = option.basis === "room_night" ? nights : 1;
  if (!Number.isInteger(n) || n < 1 || n > 21) return { ok: false, error: "Nights must be between 1 and 21." };

  const lines: { label: string; amount: number }[] = [];
  let units: number;
  if (option.basis === "room_night") {
    units = Math.ceil(guests / option.cap);
    lines.push({ label: `${option.name} × ${units} · ${n} night${n > 1 ? "s" : ""}`, amount: option.price * units * n });
  } else if (option.basis === "group") {
    units = Math.ceil(guests / option.cap);
    lines.push({ label: `${option.name} × ${units} vehicle${units > 1 ? "s" : ""}`, amount: option.price * units });
  } else {
    units = guests;
    lines.push({ label: `${option.name} × ${guests} guest${guests > 1 ? "s" : ""}`, amount: option.price * guests });
  }
  const total = lines.reduce((a, l) => a + l.amount, 0);
  const deposit = Math.round(total * DEPOSIT_RATE);
  return { ok: true, option, lines, total, deposit, balance: total - deposit, units };
}
