// A booking request as the server sees it. The browser sends choices only;
// the listing, the price and the deposit are recomputed here with quote().
import "server-only";
import { isFull, type Listing } from "@/lib/catalog/listings";
import { listingBySlug } from "@/lib/catalog/store";
import { quote } from "@/lib/catalog/quote";

export type BookingRequest = {
  listing: Listing; optionId: string; date: string; nights: number; guests: number;
  name: string; email: string; phone: string;
  total: number; deposit: number;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Kenyan mobile numbers in any common form, to +2547XXXXXXXX or +2541XXXXXXXX. */
export function kenyanMobile(raw: string) {
  const d = raw.replace(/[\s()-]/g, "");
  const m = d.match(/^(?:\+?254|0)?([17]\d{8})$/);
  return m ? `+254${m[1]}` : null;
}

function nairobiToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date());
}

export async function parseRequest(b: Record<string, unknown>): Promise<{ ok: true; req: BookingRequest } | { ok: false; error: string }> {
  const listing = await listingBySlug(String(b.slug ?? ""));
  if (!listing) return { ok: false, error: "That listing does not exist." };
  const date = String(b.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Pick a start date." };
  // Two days out in the browser; one day here leaves room for time zones.
  const min = new Date(nairobiToday() + "T00:00Z"); min.setUTCDate(min.getUTCDate() + 1);
  if (new Date(date + "T00:00Z") < min) return { ok: false, error: "That date is too soon for the operator to confirm." };
  const nights = Number(b.nights), guests = Number(b.guests), optionId = String(b.optionId ?? "");
  const q = quote(listing, { optionId, guests, nights });
  if (!q.ok) return { ok: false, error: q.error };
  const n = q.option.basis === "room_night" ? nights : 1;
  for (let i = 0; i < n; i++) {
    const d = new Date(date + "T00:00Z"); d.setUTCDate(d.getUTCDate() + i);
    if (isFull(listing, d.toISOString().slice(0, 10))) return { ok: false, error: "One of those days is full. Pick other dates." };
  }
  const name = String(b.name ?? "").trim().slice(0, 80);
  const email = String(b.email ?? "").trim().slice(0, 120);
  const phone = String(b.phone ?? "").trim();
  if (name.length < 2) return { ok: false, error: "Enter your name." };
  if (!EMAIL.test(email)) return { ok: false, error: "Enter a valid email address." };
  return { ok: true, req: { listing, optionId, date, nights: n, guests, name, email, phone, total: q.total, deposit: q.deposit } };
}

export function metadataOf(r: BookingRequest, method: "mpesa" | "card") {
  return {
    listing: r.listing.slug, option: r.optionId, date: r.date, nights: r.nights, guests: r.guests,
    guest_name: r.name, total_kes: r.total, deposit_kes: r.deposit, method,
    custom_fields: [
      { display_name: "Listing", variable_name: "listing", value: r.listing.title },
      { display_name: "Start date", variable_name: "date", value: r.date },
    ],
  };
}
