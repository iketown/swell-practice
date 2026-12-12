import { z } from "zod";

// Venue history: every venue an act has played, with dates. Firestore is the
// master copy; the browser only ever receives a VenueHistorySnapshot from the
// server. Totals (show counts, first/last played) are always derived here.

// Cruise dates count as public (ticketed shows on a ship).
export const showTypes = ["public", "private"] as const;
export type ShowType = (typeof showTypes)[number];
export const showTypeLabels: Record<ShowType, string> = {
  public: "Public",
  private: "Private / corporate",
};

export const locationPrecisions = ["exact", "approximate", "city", "none"] as const;
export type LocationPrecision = (typeof locationPrecisions)[number];
export const locationPrecisionLabels: Record<LocationPrecision, string> = {
  exact: "Exact",
  approximate: "Approximate",
  city: "City center",
  none: "No location",
};

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date.");
const trimmed = (max: number) => z.string().trim().max(max);

export const actSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: trimmed(80).min(1),
  sortOrder: z.number().int(),
});
export type VenueAct = z.infer<typeof actSchema>;

export const venueFieldsSchema = z.object({
  name: trimmed(160).min(1, "Enter a venue name."),
  formerNames: z.array(trimmed(160).min(1)).max(20),
  city: trimmed(80),
  region: trimmed(40),
  country: trimmed(40).min(1, "Enter a country."),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  precision: z.enum(locationPrecisions),
  locationSource: trimmed(40),
  notes: trimmed(2000),
});
export type VenueFields = z.infer<typeof venueFieldsSchema>;

export const venueSchema = venueFieldsSchema.extend({
  id: z.string().min(1),
  updatedAt: z.string(),
  updatedBy: z.string(),
});
export type Venue = z.infer<typeof venueSchema>;

export const showFieldsSchema = z.object({
  venueId: z.string().min(1),
  actId: z.string().min(1),
  date: isoDate,
  type: z.enum(showTypes),
  notes: trimmed(500),
});
export type ShowFields = z.infer<typeof showFieldsSchema>;

export const showSchema = showFieldsSchema.extend({
  id: z.string().min(1),
  source: z.string(),
  updatedAt: z.string(),
  updatedBy: z.string(),
});
export type VenueShow = z.infer<typeof showSchema>;

export type VenueHistorySnapshot = {
  acts: VenueAct[];
  venues: Venue[];
  shows: VenueShow[];
};

/** What an edit sends back so the page can update without reloading everything. */
export type VenueHistoryPatch = {
  acts?: VenueAct[];
  venues?: Venue[];
  shows?: VenueShow[];
  removedVenueIds?: string[];
  removedShowIds?: string[];
};

export const editRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("createVenue"), venue: venueFieldsSchema }),
  z.object({ action: z.literal("updateVenue"), id: z.string().min(1), venue: venueFieldsSchema }),
  z.object({ action: z.literal("deleteVenue"), id: z.string().min(1) }),
  z.object({ action: z.literal("mergeVenues"), fromId: z.string().min(1), intoId: z.string().min(1) }),
  z.object({ action: z.literal("createShow"), show: showFieldsSchema }),
  z.object({ action: z.literal("updateShow"), id: z.string().min(1), show: showFieldsSchema }),
  z.object({ action: z.literal("deleteShow"), id: z.string().min(1) }),
  z.object({ action: z.literal("createAct"), name: trimmed(80).min(1) }),
]);
export type VenueEditRequest = z.infer<typeof editRequestSchema>;

export function applyPatch(snapshot: VenueHistorySnapshot, patch: VenueHistoryPatch): VenueHistorySnapshot {
  const upsert = <T extends { id: string }>(items: T[], next: T[] = [], removed: string[] = []) => {
    const map = new Map(items.map((item) => [item.id, item]));
    for (const id of removed) map.delete(id);
    for (const item of next) map.set(item.id, item);
    return [...map.values()];
  };
  return {
    acts: upsert(snapshot.acts, patch.acts).sort((a, b) => a.sortOrder - b.sortOrder),
    venues: upsert(snapshot.venues, patch.venues, patch.removedVenueIds),
    shows: upsert(snapshot.shows, patch.shows, patch.removedShowIds),
  };
}

export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// ---------------------------------------------------------------------------
// Place names. Region codes collide across countries (WA, NL, SA), so every
// lookup is keyed by the country as stored on the venue.

const usStates: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
  CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky",
  LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
  NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota",
  OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico",
};

const regionNamesByCountry: Record<string, Record<string, string>> = {
  US: usStates,
  CA: {
    AB: "Alberta", BC: "British Columbia", MB: "Manitoba", NB: "New Brunswick", NL: "Newfoundland and Labrador",
    NS: "Nova Scotia", ON: "Ontario", PE: "Prince Edward Island", QC: "Quebec", SK: "Saskatchewan",
  },
  Australia: {
    ACT: "Australian Capital Territory", NSW: "New South Wales", QLD: "Queensland", SA: "South Australia",
    TAS: "Tasmania", VIC: "Victoria", WA: "Western Australia",
  },
  Mexico: { BCS: "Baja California Sur", CDMX: "Mexico City", NL: "Nuevo León" },
  "New Zealand": { BOP: "Bay of Plenty" },
};

const countryNames: Record<string, string> = {
  US: "United States",
  CA: "Canada",
  UK: "United Kingdom",
};

const countryAliases: Record<string, string[]> = {
  US: ["usa", "united states", "america", "u.s."],
  CA: ["canada"],
  UK: ["uk", "united kingdom", "great britain", "britain"],
};

export function countryName(country: string) {
  return countryNames[country] ?? country;
}

export function regionName(region: string, country: string) {
  return regionNamesByCountry[country]?.[region] ?? region;
}

export function placeLabel(venue: Pick<Venue, "city" | "region" | "country">) {
  const parts = [venue.city, venue.region].filter(Boolean);
  if (venue.country !== "US") parts.push(countryName(venue.country));
  return parts.join(", ");
}

/** Region groups for tour planning searches like "Pacific Northwest". */
export const regionGroups: Record<string, { country: string; regions: string[] }> = {
  "pacific northwest": { country: "US", regions: ["WA", "OR", "ID"] },
  "west coast": { country: "US", regions: ["CA", "OR", "WA"] },
  southwest: { country: "US", regions: ["AZ", "NM", "NV", "UT", "TX", "OK"] },
  "mountain west": { country: "US", regions: ["CO", "UT", "ID", "MT", "WY", "NV"] },
  midwest: { country: "US", regions: ["OH", "IN", "IL", "MI", "WI", "MN", "IA", "MO", "KS", "NE", "SD", "ND"] },
  "great lakes": { country: "US", regions: ["OH", "MI", "IN", "IL", "WI", "MN", "PA", "NY"] },
  southeast: { country: "US", regions: ["FL", "GA", "AL", "SC", "NC", "TN", "MS", "LA", "AR", "KY"] },
  south: { country: "US", regions: ["TX", "OK", "AR", "LA", "MS", "AL", "TN", "KY", "GA", "FL", "SC", "NC", "VA", "WV"] },
  "gulf coast": { country: "US", regions: ["TX", "LA", "MS", "AL", "FL"] },
  northeast: { country: "US", regions: ["ME", "NH", "VT", "MA", "RI", "CT", "NY", "NJ", "PA"] },
  "new england": { country: "US", regions: ["ME", "NH", "VT", "MA", "RI", "CT"] },
  "mid-atlantic": { country: "US", regions: ["NY", "NJ", "PA", "DE", "MD", "DC", "VA", "WV"] },
};

// ---------------------------------------------------------------------------
// Derived rows and search.

export type VenueRow = {
  venue: Venue;
  shows: VenueShow[]; // matching the current filters, newest first
  firstPlayed: string | null;
  lastPlayed: string | null;
  primaryType: ShowType | null;
};

export type VenueFilters = {
  query: string;
  actIds: string[]; // empty = all acts
  types: ShowType[]; // empty = all types
  fromYear: number | null;
  toYear: number | null;
  includeWithoutShows: boolean;
};

function haystack(venue: Venue) {
  return [
    venue.name,
    ...venue.formerNames,
    venue.city,
    venue.region,
    regionName(venue.region, venue.country),
    venue.country,
    countryName(venue.country),
    venue.notes,
  ]
    .join(" | ")
    .toLowerCase();
}

/**
 * A query is one or more comma-separated terms, OR'd together, so a tour
 * planner can type "Ohio, Indiana, Kentucky". A term that names a state,
 * province, country or region group matches on that field exactly (so "CA"
 * means California, and "Washington" means the state); anything else is a
 * text match on venue name, former names, city and notes.
 */
export function venueMatchesQuery(venue: Venue, query: string) {
  const terms = query
    .split(/[,;]/)
    .map((term) => term.trim().toLowerCase())
    .filter(Boolean);
  if (!terms.length) return true;
  const text = haystack(venue);
  return terms.some((term) => termMatches(venue, term, text));
}

function termMatches(venue: Venue, term: string, text: string) {
  const group = regionGroups[term];
  if (group) return venue.country === group.country && group.regions.includes(venue.region);

  // A known state/province code or name only ever matches the region field,
  // so "Ohio" never pulls in an "Ohio Theatre" that happens to be elsewhere.
  if (isRegionTerm(term)) {
    return (
      venue.region.toLowerCase() === term ||
      regionName(venue.region, venue.country).toLowerCase() === term
    );
  }

  if (isCountryTerm(term)) {
    const aliases = countryAliases[venue.country] ?? [];
    return (
      venue.country.toLowerCase() === term ||
      countryName(venue.country).toLowerCase() === term ||
      aliases.includes(term)
    );
  }

  return text.includes(term);
}

const regionTerms = new Set(
  Object.values(regionNamesByCountry).flatMap((regions) =>
    Object.entries(regions).flatMap(([code, name]) => [code.toLowerCase(), name.toLowerCase()]),
  ),
);
function isRegionTerm(term: string) {
  return regionTerms.has(term);
}

const countryTerms = new Set([
  ...Object.keys(countryNames).map((code) => code.toLowerCase()),
  ...Object.values(countryNames).map((name) => name.toLowerCase()),
  ...Object.values(countryAliases).flat(),
]);
function isCountryTerm(term: string) {
  return countryTerms.has(term);
}

/** Adds every non-US country seen in the data so "Germany" etc. match exactly. */
export function registerCountries(venues: Venue[]) {
  for (const venue of venues) {
    if (!countryNames[venue.country]) countryTerms.add(venue.country.toLowerCase());
  }
}

export function buildVenueRows(snapshot: VenueHistorySnapshot, filters: VenueFilters): VenueRow[] {
  registerCountries(snapshot.venues);
  const showsByVenue = new Map<string, VenueShow[]>();
  const anyShow = new Set<string>();
  for (const show of snapshot.shows) {
    anyShow.add(show.venueId);
    if (filters.actIds.length && !filters.actIds.includes(show.actId)) continue;
    if (filters.types.length && !filters.types.includes(show.type)) continue;
    const year = Number(show.date.slice(0, 4));
    if (filters.fromYear && year < filters.fromYear) continue;
    if (filters.toYear && year > filters.toYear) continue;
    const list = showsByVenue.get(show.venueId) ?? [];
    list.push(show);
    showsByVenue.set(show.venueId, list);
  }

  const rows: VenueRow[] = [];
  for (const venue of snapshot.venues) {
    const shows = (showsByVenue.get(venue.id) ?? []).sort((a, b) => b.date.localeCompare(a.date));
    if (!shows.length && !(filters.includeWithoutShows && !anyShow.has(venue.id))) continue;
    if (!venueMatchesQuery(venue, filters.query)) continue;
    const typeCounts = new Map<ShowType, number>();
    for (const show of shows) typeCounts.set(show.type, (typeCounts.get(show.type) ?? 0) + 1);
    const primaryType = [...typeCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    rows.push({
      venue,
      shows,
      firstPlayed: shows.at(-1)?.date ?? null,
      lastPlayed: shows[0]?.date ?? null,
      primaryType,
    });
  }
  return rows;
}

export type VenueSort = "lastPlayed" | "shows" | "name" | "place";

export function sortVenueRows(rows: VenueRow[], sort: VenueSort) {
  const byName = (a: VenueRow, b: VenueRow) => a.venue.name.localeCompare(b.venue.name);
  return [...rows].sort((a, b) => {
    if (sort === "shows") return b.shows.length - a.shows.length || byName(a, b);
    if (sort === "name") return byName(a, b);
    if (sort === "place") return placeLabel(a.venue).localeCompare(placeLabel(b.venue)) || byName(a, b);
    return (b.lastPlayed ?? "").localeCompare(a.lastPlayed ?? "") || byName(a, b);
  });
}

export function formatShowDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function yearsSince(date: string, today = new Date()) {
  const then = new Date(`${date}T00:00:00Z`).getTime();
  return (today.getTime() - then) / (365.25 * 24 * 60 * 60 * 1000);
}

// ---------------------------------------------------------------------------
// Private venue details: contacts, document links (production sheets) and the
// venue profile imported from Master Tour. Editors only; never part of the
// password-gated snapshot. Collections: venueContacts, venueLinks, venueDetails,
// venueDayNotes, venueAdvances.

export const contactKinds = [
  "venue",
  "promoter",
  "sound",
  "lights",
  "backline",
  "video",
  "transport",
  "catering",
  "local crew",
  "hotel",
  "other",
] as const;
export type ContactKind = (typeof contactKinds)[number];

export const venueContactSchema = z.object({
  id: z.string().min(1),
  venueId: z.string().min(1),
  kind: z.enum(contactKinds),
  name: trimmed(160),
  title: trimmed(160),
  company: trimmed(160),
  phone: trimmed(80),
  email: trimmed(200),
  notes: trimmed(2000),
  source: trimmed(80),
  /** Latest show date this contact was attached to (YYYY-MM-DD), for sorting. */
  lastSeen: z.string(),
  /** Every show date this contact was attached to, newest first. */
  dates: z.array(z.string()).default([]),
});
export type VenueContact = z.infer<typeof venueContactSchema>;

// Venue-wide numbers that stay useful for every date (main line, box office…).
const permanentTitle = /^(main|public|box office|ticket|production office|switchboard|general|office)\b/i;

export type GroupedContacts = {
  /** The buyer/promoter for any date: always shown first. */
  promoters: VenueContact[];
  /** Venue-wide numbers (main line, box office, production office). */
  venue: VenueContact[];
  /** Everyone else (production manager, hospitality, catering, vendors), by show date. */
  byDate: { date: string; contacts: VenueContact[] }[];
};

export function groupVenueContacts(contacts: VenueContact[]): GroupedContacts {
  const byNewest = (a: VenueContact, b: VenueContact) => b.lastSeen.localeCompare(a.lastSeen);
  const promoters = contacts.filter((c) => c.kind === "promoter").sort(byNewest);
  const venue = contacts
    .filter((c) => c.kind === "venue" && !c.name && (!c.title || permanentTitle.test(c.title)))
    .sort(byNewest);
  const placed = new Set([...promoters, ...venue]);
  const dates = new Map<string, VenueContact[]>();
  for (const c of contacts) {
    if (placed.has(c)) continue;
    for (const date of c.dates.length ? c.dates : [c.lastSeen]) {
      const list = dates.get(date) ?? [];
      list.push(c);
      dates.set(date, list);
    }
  }
  const byDate = [...dates]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => ({ date, contacts: list.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)) }));
  return { promoters, venue, byDate };
}

export const venueLinkSchema = z.object({
  id: z.string().min(1),
  venueId: z.string().min(1),
  date: z.string(),
  label: trimmed(200),
  url: z.string().url(),
  /** Where the link was found, e.g. "Master Tour · schedule". */
  source: trimmed(120),
});
export type VenueLink = z.infer<typeof venueLinkSchema>;

/** One labelled section of the Master Tour venue profile (production, equipment, …). */
export type VenueDetailSection = { title: string; fields: { label: string; value: string }[] };

export type VenueDetails = {
  address: string;
  website: string;
  emails: string[];
  capacity: string;
  venueType: string;
  sections: VenueDetailSection[];
  source: string;
  sourceDate: string;
};

/**
 * A production advance for one show date, from a production spreadsheet tab
 * (promoter, venue, schedule, sound, lights, backline, video, catering…).
 */
export type VenueAdvance = {
  id: string;
  date: string;
  header: { client: string; event: string };
  schedule: { label: string; value: string }[];
  sections: (VenueDetailSection & { name: string })[];
  /** Spreadsheet the tab came from, and the archive copy in Drive. */
  sourceLabel: string;
  sourceTab: string;
  archiveUrl: string;
};

export type VenueDayNote = { id: string; date: string; dayType: string; text: string; source: string };

export type VenuePrivate = {
  details: VenueDetails | null;
  dayNotes: VenueDayNote[];
  advances: VenueAdvance[];
  contacts: VenueContact[];
  links: VenueLink[];
};
