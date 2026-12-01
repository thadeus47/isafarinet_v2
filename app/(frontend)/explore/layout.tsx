import type { Metadata } from "next";
import ExploreMap from "@/components/explore/ExploreMap";
import { mapListings } from "@/lib/catalog/store";
import "../hub.css";

export const metadata: Metadata = {
  title: "Explore Kenya · Safarinet",
  description: "Tap a hub on the 3D map of Kenya to fly in, see the places around it, and the stays and tours near each one.",
};

// The map gets a slim list (slug, kind, title, place, position, "from" price), not every review.
export default async function ExploreLayout({ children }: { children: React.ReactNode }) {
  return <ExploreMap listings={await mapListings()}>{children}</ExploreMap>;
}
