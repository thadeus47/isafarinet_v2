import "server-only";
import { GatewayError } from "./errors";

// The public origin that gateway callbacks and redirects point at.
// Never taken from the request in production: the Host header is caller-controlled,
// and the Daraja callback URL carries DARAJA_CALLBACK_TOKEN, so a forged host would
// leak the token to whoever sent it.
export function siteOrigin(request: Request): string {
  const configured = process.env.SITE_URL?.trim();
  if (configured) return new URL(configured).origin;
  if (process.env.NODE_ENV !== "production") return new URL(request.url).origin;
  throw new GatewayError("Payments are not configured: SITE_URL is missing.", 503);
}
