import { getFx } from "@/lib/catalog/fx";

// Read once per visit by the price labels; the rate itself refreshes daily.
export async function GET() {
  return Response.json(await getFx());
}
