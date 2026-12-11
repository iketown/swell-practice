import { ServerRouteError } from "@/lib/server/admin-auth";
import { requireVenueEditor } from "@/lib/server/venue-editors";
import { venueRoute } from "@/lib/server/venue-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
};

/**
 * Place lookup for editors adding or fixing a venue. Uses Photon, a fuzzy
 * search over OpenStreetMap data (results may be stored). Editors only, a
 * handful of requests at a time.
 */
export function GET(request: Request) {
  return venueRoute(async () => {
    await requireVenueEditor(request);
    const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (q.length < 3 || q.length > 200) throw new ServerRouteError("Type a longer search.", 400);
    const url = new URL("https://photon.komoot.io/api/");
    url.search = new URLSearchParams({ q, limit: "8", lang: "en" }).toString();
    const response = await fetch(url, {
      headers: { "User-Agent": "TheSwellVenueHistory/1.0 (+https://theswell.live)" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new ServerRouteError("The place search is unavailable. Try again shortly.", 502);
    const { features = [] } = (await response.json()) as { features?: PhotonFeature[] };
    return {
      hits: features.map((f) => {
        const p = f.properties;
        const street = [p.housenumber, p.street].filter(Boolean).join(" ");
        return {
          label: [p.name, street, p.city ?? p.county, p.state, p.country].filter(Boolean).join(", "),
          lat: f.geometry.coordinates[1],
          lng: f.geometry.coordinates[0],
          kind: p.osm_value ?? "",
        };
      }),
    };
  });
}
