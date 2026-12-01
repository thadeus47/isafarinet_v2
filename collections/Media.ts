import type { CollectionConfig } from "payload";

/** Listing photos and panoramas. Stored in Vercel Blob (see payload.config.ts). */
export const Media: CollectionConfig = {
  slug: "media",
  admin: { group: "Catalog" },
  access: { read: () => true },
  fields: [{ name: "alt", type: "text", required: true }],
  upload: {
    mimeTypes: ["image/*"],
    imageSizes: [
      { name: "card", width: 640 },
      { name: "hero", width: 1600 },
    ],
  },
};
