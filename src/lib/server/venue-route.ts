import { NextResponse } from "next/server";

import { ServerRouteError } from "@/lib/server/admin-auth";

/** Shared error handling for /api/venue-history routes. */
export async function venueRoute<T>(work: () => Promise<T>) {
  try {
    return NextResponse.json(await work());
  } catch (error) {
    if (error instanceof ServerRouteError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("venue-history route failed", error);
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
