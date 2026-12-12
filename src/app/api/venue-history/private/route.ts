import { ServerRouteError } from "@/lib/server/admin-auth";
import { requireVenueEditor } from "@/lib/server/venue-editors";
import { readVenuePrivate } from "@/lib/server/venue-private-store";
import { venueRoute } from "@/lib/server/venue-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Contacts, document links and the Master Tour profile for one venue. Editors only. */
export function GET(request: Request) {
  return venueRoute(async () => {
    await requireVenueEditor(request);
    const venueId = new URL(request.url).searchParams.get("venueId")?.trim() ?? "";
    if (!venueId || venueId.length > 200) throw new ServerRouteError("Missing venue.", 400);
    return readVenuePrivate(venueId);
  });
}
