// Reads the spreadsheet export (data/venue-history/shows.csv, the "Show log"
// tab) and groups it into venues and shows. Shared by geocode.mjs and
// import.mjs so both agree on venue IDs.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { slugify } from "../../src/lib/venue-history/domain.ts";

export const dataDir = fileURLToPath(new URL("../../data/venue-history/", import.meta.url));

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.some(Boolean));
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])));
}

// Cruise dates are imported as public shows.
const typeMap = { Public: "public", "Private/Corporate": "private", Cruise: "public" };

export function venueIdFor(row) {
  return row.Venue
    ? slugify(`${row.Venue} ${row.City} ${row["State/Prov"] || row.Country}`)
    : slugify(`unknown ${row.City || "place"} ${row["State/Prov"]} ${row.Country}`);
}

/** @returns {{ venues: Map<string, any>, shows: any[] }} */
export function loadSource() {
  const rows = parseCsv(readFileSync(`${dataDir}shows.csv`, "utf8"));
  const venues = new Map();
  const shows = [];
  const showIds = new Set();
  for (const row of rows) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.Date)) throw new Error(`Bad date in row: ${JSON.stringify(row)}`);
    const type = typeMap[row.Type];
    if (!type) throw new Error(`Unknown type "${row.Type}" on ${row.Date}`);
    const venueId = venueIdFor(row);
    if (!venues.has(venueId)) {
      venues.set(venueId, {
        id: venueId,
        name: row.Venue || `Venue unknown${row.City ? ` (${row.City})` : ""}`,
        unknown: !row.Venue,
        cruise: row.Type === "Cruise", // ships: located at the port city, never geocoded by name
        city: row.City,
        region: row["State/Prov"],
        country: row.Country,
      });
    }
    const notes = [row.Notes, row.Check].filter(Boolean).join(" · ");
    let id = `beach-boys-${row.Date}-${venueId}`.slice(0, 140);
    while (showIds.has(id)) id += "-b";
    showIds.add(id);
    shows.push({
      id,
      venueId,
      actId: "beach-boys",
      date: row.Date,
      type,
      notes,
      source: `Spreadsheet · date: ${row["Date source"] || "?"} · venue: ${row["Venue name source"] || "none"}`,
    });
  }
  return { venues, shows };
}
