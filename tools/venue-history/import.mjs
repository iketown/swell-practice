// One-time import of the Beach Boys spreadsheet into Firestore.
//
//   node --env-file=.env.local tools/venue-history/import.mjs --dry-run
//   node --env-file=.env.local tools/venue-history/import.mjs
//
// Safe to rerun: it only creates acts, venues and shows that don't exist yet,
// so anything already edited in the app is left alone. Locations come from
// data/venue-history/geocodes.json (run geocode.mjs first).

import { existsSync, readFileSync } from "node:fs";

import { FieldValue } from "firebase-admin/firestore";

import { getServerFirestore } from "../../src/lib/server/firebase-admin.ts";
import { showSchema, venueSchema } from "../../src/lib/venue-history/domain.ts";
import { dataDir, loadSource } from "./source.mjs";

const dryRun = process.argv.includes("--dry-run");
const geocodePath = `${dataDir}geocodes.json`;
const geocodes = existsSync(geocodePath) ? JSON.parse(readFileSync(geocodePath, "utf8")).venues : {};
const { venues, shows } = loadSource();

const acts = [
  { id: "beach-boys", name: "The Beach Boys", sortOrder: 10 },
  { id: "the-swell", name: "The Swell", sortOrder: 20 },
];

const venueDocs = [...venues.values()].map((v) => {
  const geo = geocodes[v.id];
  const doc = {
    name: v.name,
    formerNames: [],
    city: v.city,
    region: v.region,
    country: v.country,
    lat: geo?.lat ?? null,
    lng: geo?.lng ?? null,
    precision: geo?.precision ?? "none",
    locationSource: geo?.source ?? "none",
    notes: v.unknown ? "Venue name not recorded. Rename and move the pin if you find it." : "",
  };
  venueSchema.parse({ ...doc, id: v.id, updatedAt: "", updatedBy: "" });
  return { id: v.id, doc };
});
for (const s of shows) showSchema.parse({ ...s, updatedAt: "", updatedBy: "" });

const located = venueDocs.filter((v) => v.doc.lat !== null).length;
console.log(`${acts.length} acts, ${venueDocs.length} venues (${located} with a location), ${shows.length} shows`);
if (located < venueDocs.length * 0.9) console.warn("Fewer than 90% of venues have a location; has geocode.mjs finished?");

const db = getServerFirestore();
const existing = async (name) => new Set((await db.collection(name).select().get()).docs.map((d) => d.id));
const [haveActs, haveVenues, haveShows] = await Promise.all([existing("venueActs"), existing("venues"), existing("venueShows")]);

const stamp = { updatedAt: FieldValue.serverTimestamp(), updatedBy: "spreadsheet import", deleted: false };
const writes = [
  ...acts.filter((a) => !haveActs.has(a.id)).map((a) => ["venueActs", a.id, { name: a.name, sortOrder: a.sortOrder }]),
  ...venueDocs.filter((v) => !haveVenues.has(v.id)).map((v) => ["venues", v.id, { ...v.doc, source: "spreadsheet", ...stamp }]),
  ...shows.filter((s) => !haveShows.has(s.id)).map(({ id, ...s }) => ["venueShows", id, { ...s, ...stamp }]),
];
console.log(`${writes.length} new documents to write${dryRun ? " (dry run, nothing written)" : ""}`);
if (dryRun) process.exit(0);

for (let i = 0; i < writes.length; i += 400) {
  const batch = db.batch();
  for (const [col, id, data] of writes.slice(i, i + 400)) batch.create(db.collection(col).doc(id), data);
  await batch.commit();
  console.log(`  wrote ${Math.min(i + 400, writes.length)}/${writes.length}`);
}
console.log("Import complete.");
