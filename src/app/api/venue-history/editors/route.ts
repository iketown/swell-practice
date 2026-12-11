import { ServerRouteError } from "@/lib/server/admin-auth";
import {
  inviteSchema,
  inviteVenueEditor,
  listVenueEditors,
  removeVenueEditor,
  requireVenueMaster,
} from "@/lib/server/venue-editors";
import { venueRoute } from "@/lib/server/venue-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return venueRoute(async () => {
    await requireVenueMaster(request);
    return { editors: await listVenueEditors() };
  });
}

export function POST(request: Request) {
  return venueRoute(async () => {
    const { email: addedBy } = await requireVenueMaster(request);
    const parsed = inviteSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new ServerRouteError(parsed.error.issues[0]?.message ?? "Enter a valid email.", 400);
    const continueUrl = new URL("/venues", request.url).toString();
    const invite = await inviteVenueEditor(parsed.data.email, addedBy, continueUrl);
    return { invite, editors: await listVenueEditors() };
  });
}

export function DELETE(request: Request) {
  return venueRoute(async () => {
    await requireVenueMaster(request);
    const parsed = inviteSchema.safeParse({ email: new URL(request.url).searchParams.get("email") });
    if (!parsed.success) throw new ServerRouteError("Enter a valid email.", 400);
    await removeVenueEditor(parsed.data.email);
    return { editors: await listVenueEditors() };
  });
}
