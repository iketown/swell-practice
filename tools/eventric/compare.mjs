#!/usr/bin/env node
// Compare Master Tour show days (data/eventric/raw, from pull.mjs) with the
// venue-history sheet export (data/venue-history/shows.csv).
//
//   node tools/eventric/compare.mjs
//
// Writes data/eventric/:
//   mastertour-shows.csv     every Master Tour show day (one row per date)
//   missing-from-sheet.csv   show days Master Tour has that the sheet lacks
//   missing-from-mt.csv      sheet dates Master Tour has no show day for
//   venue-mismatch.csv       same date, different city
// Read-only: touches nothing in Firestore or Master Tour.

import fs from "node:fs";
import path from "node:path";
import { loadSource } from "../venue-history/source.mjs";

const OUT = path.resolve("data/eventric");
const RAW = path.join(OUT, "raw");

const tours = Object.fromEntries(
  JSON.parse(fs.readFileSync(path.join(RAW, "tours.json"))).data.tours.map((t) => [t.tourId, t.legName.trim()]),
);

const isShow = (type) => /show/i.test(type) && !/photo/i.test(type);
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^(st\.?|saint)\s/, "saint ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Master Tour show days, one per date (the "Past dates" tour wins over the
// per-year tours; the COVID "postponed" tour is kept but flagged).
const byDate = new Map();
for (const file of fs.readdirSync(RAW).filter((f) => f.startsWith("tour-"))) {
  for (const d of JSON.parse(fs.readFileSync(path.join(RAW, file))).data.tour.days) {
    const type = (d.dayType ?? "").trim();
    if (!isShow(type)) continue;
    const date = d.dayDate.slice(0, 10);
    const row = {
      date,
      venue: (d.name ?? "").trim(),
      city: (d.city ?? "").trim(),
      state: (d.state ?? "").trim(),
      country: (d.country ?? "").trim(),
      dayType: type,
      private: /private/i.test(type) ? "yes" : "",
      tour: tours[d.tourId] ?? d.tourId,
      postponed: /postponed/i.test(tours[d.tourId] ?? "") ? "yes" : "",
      lat: d.latLong ? d.latLong.split(",")[0] : "",
      lng: d.latLong ? d.latLong.split(",")[1] : "",
    };
    const prev = byDate.get(date);
    if (!prev || (prev.postponed && !row.postponed) || (row.tour === "Past dates" && prev.tour !== "Past dates"))
      byDate.set(date, row);
  }
}
const mt = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));

const { shows, venues } = loadSource();
const venueById = venues;
const sheet = new Map();
for (const s of shows) {
  const v = venueById.get(s.venueId) ?? {};
  sheet.set(s.date, { date: s.date, venue: v.name ?? "", city: v.city ?? "", state: v.region ?? "", country: v.country ?? "" });
}

const today = new Date().toISOString().slice(0, 10);
const played = mt.filter((r) => !r.postponed && r.date <= today);
const missingFromSheet = played.filter((r) => !sheet.has(r.date));
const mtDates = new Set(mt.filter((r) => !r.postponed).map((r) => r.date));
const first = played[0]?.date ?? today;
const missingFromMt = [...sheet.values()].filter((s) => s.date >= first && s.date <= today && !mtDates.has(s.date));
const mismatch = played
  .filter((r) => sheet.has(r.date) && r.city && norm(sheet.get(r.date).city) !== norm(r.city))
  .map((r) => {
    const s = sheet.get(r.date);
    return { date: r.date, mt_venue: r.venue, mt_city: `${r.city}, ${r.state}`, sheet_venue: s.venue, sheet_city: `${s.city}, ${s.state}` };
  });

const csv = (rows) => {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [cols.join(","), ...rows.map((r) => cols.map((c) => q(r[c] ?? "")).join(","))].join("\n") + "\n";
};
fs.writeFileSync(path.join(OUT, "mastertour-shows.csv"), csv(mt));
fs.writeFileSync(path.join(OUT, "missing-from-sheet.csv"), csv(missingFromSheet));
fs.writeFileSync(path.join(OUT, "missing-from-mt.csv"), csv(missingFromMt));
fs.writeFileSync(path.join(OUT, "venue-mismatch.csv"), csv(mismatch));

const years = (rows) =>
  Object.entries(rows.reduce((a, r) => ((a[r.date.slice(0, 4)] = (a[r.date.slice(0, 4)] ?? 0) + 1), a), {}))
    .map(([y, n]) => `${y}:${n}`)
    .join(" ");
console.log(`Master Tour show days: ${mt.length} (${mt.filter((r) => r.postponed).length} in the postponed tour)`);
console.log(`  played so far, by year: ${years(played)}`);
console.log(`Sheet show dates: ${sheet.size}  (from ${[...sheet.keys()].sort()[0]})`);
console.log(`Missing from sheet: ${missingFromSheet.length}   ${years(missingFromSheet)}`);
console.log(`Sheet dates with no MT show day (since ${first}): ${missingFromMt.length}   ${years(missingFromMt)}`);
console.log(`Same date, different city: ${mismatch.length}`);
console.log(`CSVs in ${OUT}`);
