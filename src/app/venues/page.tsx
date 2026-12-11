import type { Metadata } from "next";

import { VenueAccessForm } from "@/components/venue-history/venue-access-form";
import { VenueHistoryClient } from "@/components/venue-history/venue-history-client";
import { hasVenueAccess } from "@/lib/server/venue-access";
import { readVenueHistory } from "@/lib/server/venue-history-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Venue history · The Swell",
  robots: { index: false, follow: false },
};

export default async function VenuesPage() {
  if (!(await hasVenueAccess())) return <VenueAccessForm />;
  const snapshot = await readVenueHistory();
  return <VenueHistoryClient initial={snapshot} mapboxToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? ""} />;
}
