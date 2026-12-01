// Payload CMS 3, running inside this Next.js app (TECHNICAL-PLAN, phase 3).
// Admin at /admin, REST at /api/<collection>. Data lives in Neon Postgres
// (Vercel Marketplace); uploads go to Vercel Blob.
import { postgresAdapter } from "@payloadcms/db-postgres";
import { vercelBlobStorage } from "@payloadcms/storage-vercel-blob";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildConfig } from "payload";
import sharp from "sharp";

import { Bookings } from "./collections/Bookings";
import { Listings } from "./collections/Listings";
import { Media } from "./collections/Media";
import { Payments } from "./collections/Payments";
import { Users } from "./collections/Users";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: dirname },
    meta: { titleSuffix: " · Safarinet admin" },
  },
  collections: [Listings, Bookings, Payments, Media, Users],
  secret: process.env.PAYLOAD_SECRET || "",
  typescript: { outputFile: path.resolve(dirname, "payload-types.ts") },
  db: postgresAdapter({
    // Pooled connection for the app.
    pool: { connectionString: process.env.DATABASE_URL || "" },
    migrationDir: path.resolve(dirname, "migrations"),
    // Never auto-push: development and production share one Neon database, so every
    // schema change goes through a migration (npm run migrate:create, npm run migrate).
    push: false,
  }),
  sharp,
  plugins: [
    vercelBlobStorage({
      // Off without a token, so local runs without Blob fall back to disk.
      enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      collections: { media: true },
      token: process.env.BLOB_READ_WRITE_TOKEN,
    }),
  ],
});
