import type { CollectionConfig } from "payload";

/** Safarinet staff who sign in to /admin. Partners never log in (they answer by signed link). */
export const Users: CollectionConfig = {
  slug: "users",
  admin: { useAsTitle: "email", group: "Admin" },
  auth: true,
  fields: [{ name: "name", type: "text" }],
};
