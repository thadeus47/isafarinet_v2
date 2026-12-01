import Landing from "@/components/landing/Landing";
import type { StayPlan } from "@/components/landing/TripPlan";
import { isStay, LISTINGS } from "@/lib/catalog/listings";
import { ORDER, type RegionId } from "@/lib/geo/world";

// Summarised on the server, so the landing's bundle carries six pairs of numbers, not the catalog.
function stayPlans(): Record<RegionId, StayPlan> {
  return Object.fromEntries(ORDER.map((id) => {
    const stays = LISTINGS.filter((l) => l.hub === id && isStay(l.kind));
    const nightly = stays.flatMap((l) => l.options.filter((o) => o.basis === "room_night").map((o) => o.price));
    return [id, { stays: stays.length, from: nightly.length ? Math.min(...nightly) : 0 }];
  })) as Record<RegionId, StayPlan>;
}

export default function Home() {
  return <Landing plans={stayPlans()} />;
}
