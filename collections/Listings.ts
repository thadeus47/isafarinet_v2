import { revalidateTag } from "next/cache";
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, CollectionConfig } from "payload";

// Mirrors the Listing type in lib/catalog/listings.ts; lib/catalog/store.ts maps
// a document back to it, so pages and components did not change shape.

/** Pages cache the catalog under this tag; any edit in /admin marks it stale. */
export const CATALOG_TAG = "catalog";

function refresh(context: Record<string, unknown>) {
  if (context.skipRevalidate) return;
  try { revalidateTag(CATALOG_TAG, "max"); }
  catch { /* outside a Next.js request (the seed script): nothing is cached to clear */ }
}
const afterChange: CollectionAfterChangeHook = ({ doc, req }) => { refresh(req.context); return doc; };
const afterDelete: CollectionAfterDeleteHook = ({ doc, req }) => { refresh(req.context); return doc; };

const REGIONS = ["tsavo", "coast", "nairobi", "mtkenya", "naivasha", "mara"];

export const Listings: CollectionConfig = {
  slug: "listings",
  admin: {
    useAsTitle: "title",
    group: "Catalog",
    defaultColumns: ["title", "kind", "dest", "sample", "updatedAt"],
    listSearchableFields: ["title", "slug", "dest"],
  },
  access: { read: () => true },
  hooks: {
    beforeChange: [({ data }) => {
      const rs = (data.reviews ?? []) as { rating?: number }[];
      data.rating = rs.length ? Math.round((rs.reduce((a, r) => a + (r.rating ?? 0), 0) / rs.length) * 10) / 10 : 0;
      return data;
    }],
    afterChange: [afterChange],
    afterDelete: [afterDelete],
  },
  fields: [
    {
      type: "row",
      fields: [
        { name: "title", type: "text", required: true },
        { name: "slug", type: "text", required: true, unique: true, index: true, admin: { description: "The URL: /listing/<slug>. Changing it breaks shared links." } },
      ],
    },
    {
      type: "row",
      fields: [
        { name: "kind", type: "select", required: true, options: ["camp", "lodge", "hotel", "tour", "activity"] },
        { name: "sample", type: "checkbox", defaultValue: true, admin: { description: "Generated sample data, labelled as such on the site. Untick for a real partner listing." } },
      ],
    },
    {
      type: "collapsible",
      label: "Where",
      fields: [
        {
          type: "row",
          fields: [
            { name: "dest", type: "text", required: true, index: true, admin: { description: "Place slug from lib/catalog/places.ts" } },
            { name: "hub", type: "text", required: true },
            { name: "region", type: "select", required: true, options: REGIONS },
          ],
        },
        {
          type: "row",
          fields: [
            { name: "lat", type: "number", required: true },
            { name: "lon", type: "number", required: true },
            { name: "km", type: "number", required: true, admin: { description: "Distance from the place, km" } },
          ],
        },
      ],
    },
    { name: "blurb", type: "textarea", required: true },
    { name: "facts", type: "text", hasMany: true },
    { name: "duration", type: "text", admin: { description: "Tours and activities only, e.g. \"3 to 4 hours\"" } },
    {
      name: "options",
      type: "array",
      required: true,
      minRows: 1,
      admin: { description: "Rooms, or ways to book a tour. quote() prices from these." },
      fields: [
        {
          type: "row",
          fields: [
            { name: "code", type: "text", required: true, admin: { description: "Stable id used in bookings" } },
            { name: "name", type: "text", required: true },
          ],
        },
        {
          type: "row",
          fields: [
            { name: "basis", type: "select", required: true, options: [
              { label: "Per room per night", value: "room_night" },
              { label: "Per person", value: "person" },
              { label: "Per group", value: "group" },
            ] },
            { name: "price", type: "number", required: true, min: 0, admin: { description: "KES" } },
            { name: "cap", type: "number", required: true, min: 1, admin: { description: "Guests per room, or the group cap" } },
          ],
        },
        { name: "includes", type: "text", hasMany: true },
        { name: "media", type: "text", admin: { description: "Photo key in lib/catalog/media.json" } },
      ],
    },
    {
      name: "gallery",
      type: "json",
      admin: { description: "Photo keys in lib/catalog/media.json, in order" },
    },
    { name: "pano", type: "text", admin: { description: "Panorama photo key, if any" } },
    {
      name: "fullDates",
      type: "json",
      admin: { description: "Days with no space, as [\"YYYY-MM-DD\", …]. The operator still confirms every request." },
    },
    {
      name: "reviews",
      type: "array",
      fields: [
        {
          type: "row",
          fields: [
            { name: "name", type: "text", required: true },
            { name: "from", type: "text", required: true },
            { name: "rating", type: "number", required: true, min: 1, max: 5 },
            { name: "month", type: "text", required: true },
          ],
        },
        { name: "text", type: "textarea", required: true },
      ],
    },
    { name: "rating", type: "number", admin: { readOnly: true, position: "sidebar", description: "Average of the reviews" } },
    {
      name: "partner",
      type: "group",
      // Listings are publicly readable at /api/listings; partner contacts must not be.
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { position: "sidebar", description: "Who confirms bookings (used by the booking workflow, phase 4)" },
      fields: [
        { name: "name", type: "text" },
        { name: "email", type: "email" },
        { name: "whatsapp", type: "text" },
      ],
    },
  ],
};
