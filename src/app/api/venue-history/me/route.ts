import { requireVenueEditor } from "@/lib/server/venue-editors";
import { venueRoute } from "@/lib/server/venue-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return venueRoute(async () => requireVenueEditor(request));
}
