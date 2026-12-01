import type { Metadata } from "next";
import ExploreMap from "@/components/explore/ExploreMap";
import "../hub.css";

export const metadata: Metadata = {
  title: "Explore Kenya · Safarinet",
  description: "Tap a hub on the 3D map of Kenya to fly in, see the places around it, and the stays and tours near each one.",
};

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return <ExploreMap>{children}</ExploreMap>;
}
