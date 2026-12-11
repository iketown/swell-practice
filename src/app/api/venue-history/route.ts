import { ServerRouteError } from "@/lib/server/admin-auth";
import { requireVenueEditor } from "@/lib/server/venue-editors";
import { applyVenueEdit } from "@/lib/server/venue-history-store";
import { venueRoute } from "@/lib/server/venue-route";
import { editRequestSchema } from "@/lib/venue-history/domain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return venueRoute(async () => {
    const { email } = await requireVenueEditor(request);
    const parsed = editRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new ServerRouteError(parsed.error.issues[0]?.message ?? "Check the form.", 400);
    return applyVenueEdit(parsed.data, email);
  });
}
