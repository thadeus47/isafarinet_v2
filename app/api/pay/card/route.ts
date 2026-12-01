import { GatewayError } from "@/lib/payments/errors";
import { siteOrigin } from "@/lib/payments/origin";
import { startCard } from "@/lib/payments/provider";
import { metadataOf, parseRequest } from "@/lib/payments/request";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const p = parseRequest(body);
  if (!p.ok) return Response.json({ error: p.error }, { status: 400 });
  try {
    const r = await startCard({
      email: p.req.email, name: p.req.name, amountKes: p.req.deposit, metadata: metadataOf(p.req, "card"),
      origin: siteOrigin(request),
    });
    return Response.json({ reference: r.reference, url: r.url, provider: r.provider });
  } catch (e) {
    const err = e instanceof GatewayError ? e : new GatewayError("The payment could not be started.");
    return Response.json({ error: err.message }, { status: err.status });
  }
}
