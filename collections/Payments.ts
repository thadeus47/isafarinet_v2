import type { CollectionConfig } from "payload";

// One charge attempt at a gateway. The reference is the gateway's reference
// (SFN-P-, SFN-D-, SFN-F-), and it is unique, so a retried webhook updates the
// same row instead of adding one.
const staff = ({ req }: { req: { user?: unknown } }) => Boolean(req.user);

export const Payments: CollectionConfig = {
  slug: "payments",
  admin: {
    useAsTitle: "reference",
    group: "Bookings",
    defaultColumns: ["reference", "status", "provider", "amountKes", "paidKes", "updatedAt"],
  },
  access: { read: staff, create: () => false, update: () => false, delete: () => false },
  fields: [
    {
      type: "row",
      fields: [
        { name: "reference", type: "text", required: true, unique: true, index: true },
        { name: "status", type: "select", required: true, defaultValue: "pending", index: true, options: ["pending", "success", "failed"] },
      ],
    },
    { name: "booking", type: "relationship", relationTo: "bookings", index: true },
    {
      type: "row",
      fields: [
        { name: "provider", type: "select", required: true, options: ["paystack", "daraja", "flutterwave"] },
        { name: "method", type: "select", required: true, options: ["mpesa", "card"] },
        { name: "checkoutId", type: "text", index: true, admin: { description: "Daraja CheckoutRequestID" } },
      ],
    },
    {
      type: "row",
      fields: [
        { name: "amountKes", type: "number", required: true, admin: { description: "Deposit asked for" } },
        { name: "paidKes", type: "number", admin: { description: "As the gateway reports it" } },
        { name: "channel", type: "text" },
      ],
    },
    { name: "message", type: "text" },
    { name: "settledAt", type: "date" },
    { name: "lastEvent", type: "json", admin: { description: "The last webhook or callback body, after its signature checked out" } },
  ],
};
