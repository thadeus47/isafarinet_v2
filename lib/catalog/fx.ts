// The day's KES per USD rate, for showing prices in both currencies. Every
// charge settles in KES (TECHNICAL-PLAN: payments), so USD is display only.
// The rate is fetched at most once a day; when the source is down the site
// falls back to FX_KES_PER_USD, or a fixed rate, and says so.
import "server-only";
import { cacheLife } from "next/cache";

export type Fx = { kesPerUsd: number; asOf: string; source: "live" | "fallback" };

const FALLBACK = 129;

export async function getFx(): Promise<Fx> {
  "use cache";
  cacheLife("days");
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD");
    const j = await r.json() as { result?: string; rates?: { KES?: number }; time_last_update_utc?: string };
    const kes = j.rates?.KES;
    if (j.result === "success" && kes && kes > 50 && kes < 500) {
      return { kesPerUsd: kes, asOf: new Date(j.time_last_update_utc ?? Date.now()).toISOString().slice(0, 10), source: "live" };
    }
  } catch { /* fall through to the fixed rate */ }
  const env = Number(process.env.FX_KES_PER_USD);
  return { kesPerUsd: env > 0 ? env : FALLBACK, asOf: "", source: "fallback" };
}
