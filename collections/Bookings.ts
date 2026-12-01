import type { CollectionConfig } from "payload";

// One booking request. Written by the server only (lib/bookings/store.ts), with
// the price frozen at the moment of the request, so a later price edit in the
// catalog never changes what a guest agreed to pay.
//
// States follow TECHNICAL-PLAN §3. Built today: pending_payment → awaiting_partner
// on a verified deposit. The rest belong to the booking workflow (phase 4).
export const BOOKING_STATUS = [
  "pending_payment", "awaiting_partner", "abandoned",
  "confirmed", "declined", "expired", "refunded", "completed", "cancelled",
] as const;
export type BookingStatus = (typeof BOOKING_STATUS)[number];

const staff = ({ req }: { req: { user?: unknown } }) => Boolean(req.user);

export const Bookings: CollectionConfig = {
  slug: "bookings",
  admin: {
    useAsTitle: "ref",
    group: "Bookings",
    defaultColumns: ["ref", "status", "listingTitle", "startDate", "depositKes", "createdAt"],
    listSearchableFields: ["ref", "guestEmail", "guestName", "listingSlug"],
  },
  access: { read: staff, update: staff, create: () => false, delete: () => false },
  fields: [
    {
      type: "row",
      fields: [
        { name: "ref", type: "text", required: true, unique: true, index: true, admin: { readOnly: true } },
        { name: "status", type: "select", required: true, defaultValue: "pending_payment", index: true, options: [...BOOKING_STATUS] },
      ],
    },
    {
      type: "collapsible",
      label: "What",
      fields: [
        { name: "listing", type: "relationship", relationTo: "listings" },
        {
          type: "row",
          fields: [
            { name: "listingSlug", type: "text", required: true },
            { name: "listingTitle", type: "text", required: true },
          ],
        },
        {
          type: "row",
          fields: [
            { name: "optionCode", type: "text", required: true },
            { name: "optionName", type: "text", required: true },
          ],
        },
        {
          type: "row",
          fields: [
            { name: "startDate", type: "text", required: true, admin: { description: "YYYY-MM-DD, Nairobi" } },
            { name: "nights", type: "number", required: true },
            { name: "guests", type: "number", required: true },
          ],
        },
      ],
    },
    {
      type: "collapsible",
      label: "Guest",
      fields: [
        {
          type: "row",
          fields: [
            { name: "guestName", type: "text", required: true },
            { name: "guestEmail", type: "email", required: true },
            { name: "guestPhone", type: "text" },
          ],
        },
      ],
    },
    {
      type: "collapsible",
      label: "Price snapshot",
      admin: { description: "Frozen when the request was made" },
      fields: [
        {
          type: "row",
          fields: [
            { name: "totalKes", type: "number", required: true },
            { name: "depositKes", type: "number", required: true },
            { name: "balanceKes", type: "number", required: true },
          ],
        },
        {
          type: "row",
          fields: [
            { name: "depositRate", type: "number", required: true },
            { name: "fxKesPerUsd", type: "number", admin: { description: "KES per USD shown to the guest" } },
            { name: "sample", type: "checkbox", admin: { description: "Booked against a sample listing" } },
          ],
        },
        { name: "quoteLines", type: "json" },
      ],
    },
    {
      type: "row",
      fields: [
        { name: "method", type: "select", required: true, options: ["mpesa", "card"] },
        { name: "provider", type: "select", required: true, options: ["paystack", "daraja", "flutterwave"] },
      ],
    },
    { name: "payments", type: "join", collection: "payments", on: "booking" },
  ],
};
