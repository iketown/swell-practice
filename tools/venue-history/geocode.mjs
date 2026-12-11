// Geocodes every venue in the spreadsheet export with OpenStreetMap
// (Nominatim), whose results may be stored. Results are cached in
// data/venue-history/geocodes.json, so the script can be stopped and rerun;
// only venues without a cached answer are looked up.
//
//   node tools/venue-history/geocode.mjs            # look up missing venues
//   node tools/venue-history/geocode.mjs --report   # list low-confidence ones
//
// Strategy per venue: find the city center first, then search
// "venue, city, state, country" (plus variants without parentheticals) and
// accept the first result that is an actual place within 40 km of the city.
// Otherwise fall back to the city center, marked precision "city".

import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { countryName, regionName } from "../../src/lib/venue-history/domain.ts";
import { dataDir, loadSource } from "./source.mjs";

const cachePath = `${dataDir}geocodes.json`;
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : { cities: {}, venues: {} };
const save = () => writeFileSync(cachePath, `${JSON.stringify(cache, null, 2)}\n`);
const { venues } = loadSource();

if (process.argv.includes("--report")) {
  const rows = [...venues.values()].map((v) => ({ ...v, geo: cache.venues[v.id] }));
  const counts = {};
  for (const r of rows) counts[r.geo?.precision ?? "missing"] = (counts[r.geo?.precision ?? "missing"] ?? 0) + 1;
  console.log(counts);
  for (const r of rows.filter((r) => r.geo?.precision !== "exact")) {
    console.log(`${r.geo?.precision ?? "missing"}\t${r.name}\t${r.city}, ${r.region} ${r.country}`);
  }
  process.exit(0);
}

const placeTypes = new Set([
  "city", "town", "village", "hamlet", "municipality", "county", "state", "country", "suburb",
  "region", "province", "district", "neighbourhood", "quarter", "island", "archipelago", "postcode",
]);

let last = 0;
async function nominatim(params) {
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({ format: "jsonv2", limit: "5", ...params }).toString();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "TheSwellVenueHistory/1.0 (+https://theswell.live)", "Accept-Language": "en" },
        signal: AbortSignal.timeout(20_000),
      });
      if (res.ok) return await res.json();
      console.warn(`  HTTP ${res.status}, retrying`);
    } catch (error) {
      console.warn(`  ${error.message}, retrying`);
    }
    await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
  }
  return [];
}

function km(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const fullCountry = (c) => ({ UK: "United Kingdom", US: "United States", CA: "Canada" })[c] ?? countryName(c);

async function cityCenter(v) {
  const key = `${v.city}|${v.region}|${v.country}`;
  if (key in cache.cities) return cache.cities[key];
  const region = regionName(v.region, v.country);
  const country = fullCountry(v.country);
  let hits = [];
  if (v.city) {
    // UK "regions" are England/Scotland/Wales, which Nominatim treats well as free text.
    hits = await nominatim({ q: [v.city, region, country].filter(Boolean).join(", ") });
    if (!hits.length) hits = await nominatim({ q: `${v.city}, ${country}` });
  }
  if (!hits.length) hits = await nominatim({ q: [region, country].filter(Boolean).join(", ") || country });
  const hit = hits[0];
  cache.cities[key] = hit ? { lat: Number(hit.lat), lng: Number(hit.lon), label: hit.display_name } : null;
  save();
  return cache.cities[key];
}

function nameVariants(name) {
  const variants = [name];
  const inner = /\(([^)]+)\)/.exec(name)?.[1];
  const outer = name.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  if (outer && outer !== name) variants.push(outer);
  if (inner && !/^(formerly|cruise|gala|docked)/i.test(inner)) variants.push(inner.replace(/^formerly\s+/i, ""));
  return [...new Set(variants)];
}

async function geocodeVenue(v) {
  const center = await cityCenter(v);
  const fallback = center
    ? { lat: center.lat, lng: center.lng, precision: "city", source: "osm-city", label: center.label }
    : { lat: null, lng: null, precision: "none", source: "none", label: "" };
  if (v.unknown || v.cruise) return fallback;

  const place = [v.city, regionName(v.region, v.country), fullCountry(v.country)].filter(Boolean).join(", ");
  for (const name of nameVariants(v.name)) {
    const hits = await nominatim({ q: `${name}, ${place}` });
    for (const hit of hits) {
      if (placeTypes.has(hit.addresstype) || placeTypes.has(hit.type)) continue;
      const point = { lat: Number(hit.lat), lng: Number(hit.lon) };
      if (center && km(center, point) > 40) continue;
      return { ...point, precision: "exact", source: "osm", label: hit.display_name, matchedName: name };
    }
  }
  return fallback;
}

// Second pass (--refine): venues that fell back to the city center are retried
// with Photon, an OSM search with fuzzier name matching, biased to the city.
// A result is accepted only if it is within 25 km and shares most of the
// venue name's significant words, so near-misses stay at the city center.
if (process.argv.includes("--refine")) {
  const stop = new Set(["the", "at", "of", "and", "&", "center", "centre", "theatre", "theater", "hall", "arena", "casino", "resort", "hotel", "park", "amphitheater", "amphitheatre", "pavilion", "-"]);
  const words = (s) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  const significant = (s) => words(s).filter((w) => !stop.has(w));
  const retry = [...venues.values()].filter((v) => !v.unknown && !v.cruise && cache.venues[v.id]?.precision === "city" && !cache.venues[v.id]?.refined);
  console.log(`${retry.length} venues to refine with Photon`);
  let i = 0;
  for (const v of retry) {
    i++;
    const center = cache.venues[v.id];
    let accepted = null;
    for (const name of nameVariants(v.name)) {
      const wait = last + 1100 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      const url = new URL("https://photon.komoot.io/api/");
      url.search = new URLSearchParams({ q: name, lat: String(center.lat), lon: String(center.lng), limit: "6", lang: "en" }).toString();
      const res = await fetch(url, { headers: { "User-Agent": "TheSwellVenueHistory/1.0 (+https://theswell.live)" }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
      const features = res?.ok ? (await res.json()).features ?? [] : [];
      const want = significant(name);
      for (const f of features) {
        const p = f.properties ?? {};
        if (["place", "boundary", "highway"].includes(p.osm_key)) continue;
        const point = { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
        if (km(center, point) > 25) continue;
        const have = new Set(words(p.name ?? ""));
        const overlap = want.filter((w) => have.has(w)).length;
        if (want.length ? overlap / want.length < 0.6 : !words(name).every((w) => have.has(w))) continue;
        accepted = { ...point, precision: "exact", source: "photon", label: [p.name, p.street, p.city, p.state, p.country].filter(Boolean).join(", "), matchedName: name };
        break;
      }
      if (accepted) break;
    }
    cache.venues[v.id] = accepted ?? { ...center, refined: true };
    save();
    console.log(`[${i}/${retry.length}] ${accepted ? "exact" : "city "} ${v.name} — ${v.city}, ${v.region}${accepted ? ` → ${accepted.label}` : ""}`);
  }
  console.log("Refine done.");
  process.exit(0);
}

const todo = [...venues.values()].filter((v) => !cache.venues[v.id]);
console.log(`${venues.size} venues, ${todo.length} to look up`);
let n = 0;
for (const v of todo) {
  n++;
  const result = await geocodeVenue(v);
  cache.venues[v.id] = result;
  save();
  console.log(`[${n}/${todo.length}] ${result.precision.padEnd(5)} ${v.name} — ${v.city}, ${v.region} ${v.country}`);
}
console.log("Done.");
