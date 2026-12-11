"use server";

import { openVenueSession } from "@/lib/server/venue-access";

export async function unlockVenues(_previous: string | null, formData: FormData) {
  return openVenueSession(formData.get("password"));
}
