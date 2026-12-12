// Import Master Tour data (pulled by pull.mjs into data/eventric/raw) into the
// venue history in Firestore.
//
//   env -u FIRESTORE_EMULATOR_HOST node --no-warnings --env-file=.env.local tools/eventric/import.mjs --dry-run
//   env -u FIRESTORE_EMULATOR_HOST node --no-warnings --env-file=.env.local tools/eventric/import.mjs
//
// What it does, for every Beach Boys show day Master Tour has (played, not in
// the COVID "postponed" tour):
//   - the date already exists  → links that venue to the Master Tour venue;
//     a "Venue unknown" date is moved to the named venue; a city-center pin is
//     upgraded to Master Tour's exact venue location when the names agree.
//   - the date is missing      → creates the show (and the venue if needed).
//   - contacts (venue, promoter, local crew, attached people) → venueContacts
//   - document links in notes and schedules (Google Sheets etc.) → venueLinks
//   - the latest venue profile (address, capacity, production…) → venueDetails
//   - each show day's general notes (who performs, orchestra, subs…) → venueDayNotes
//   - production spreadsheet tabs (data/eventric/sheets) → venueAdvances + contacts
// Safe to rerun: ids are deterministic and nothing edited in the app is
// renamed or moved except the "Venue unknown" and city-center cases above.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { FieldValue } from "firebase-admin/firestore";

import { getServerFirestore } from "../../src/lib/server/firebase-admin.ts";
import { slugify } from "../../src/lib/venue-history/domain.ts";

const dryRun = process.argv.includes("--dry-run");
const RAW = path.resolve("data/eventric/raw");
const SOURCE = "Master Tour";
const ACT = "beach-boys";
const today = new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// Helpers

const read = (file) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(RAW, file), "utf8"));
  } catch {
    return null;
  }
};
const clean = (v) => (typeof v === "string" ? v.trim() : "");
const hash = (...parts) => crypto.createHash("sha1").update(parts.join("|")).digest("hex").slice(0, 16);
const norm = (s) =>
  clean(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const stop = new Set(["the", "at", "of", "and", "center", "centre", "theatre", "theater", "hall", "arena", "amphitheatre", "amphitheater", "park", "pavilion"]);
const words = (s) => new Set(norm(s).split(" ").filter((w) => w.length > 2 && !stop.has(w)));
const acronym = (s) =>
  norm(s)
    .split(" ")
    .filter((w) => w && !["the", "of", "at", "and", "for"].includes(w))
    .map((w) => w[0])
    .join("");
function aliasMatch(a, b) {
  const [A, B] = [norm(a), norm(b)];
  if (!A || !B) return false;
  const inner = (s) => (s.match(/\(([^)]+)\)/)?.[1] ?? "");
  if (B.length <= 6 && !B.includes(" ") && acronym(a) === B) return true;
  if (A.length <= 6 && !A.includes(" ") && acronym(b) === A) return true;
  return [inner(a), inner(b)].some((x, i) => x && sameName(x, i ? a : b));
}
function sameName(a, b) {
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return norm(a) === norm(b);
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / Math.min(A.size, B.size) >= 0.5;
}

const countryMap = {
  US: "US", USA: "US", "UNITED STATES": "US", CA: "CA", CANADA: "CA", MX: "Mexico", GB: "UK", UK: "UK",
  "UNITED KINGDOM": "UK", ENGLAND: "UK", SCOTLAND: "UK", WALES: "UK", IE: "Ireland", IRELAND: "Ireland",
  ES: "Spain", CZ: "Czech Republic", DE: "Germany", DK: "Denmark", FR: "France", BE: "Belgium",
  NL: "Netherlands", CH: "Switzerland", MC: "Monaco", IT: "Italy", SX: "St. Maarten", SE: "Sweden",
  PT: "Portugal", VI: "US Virgin Islands", AT: "Austria", AU: "Australia", JP: "Japan", NO: "Norway", LU: "Luxembourg",
  SK: "Slovakia", NZ: "New Zealand", KR: "South Korea", HK: "Hong Kong", BS: "Bahamas", CW: "Curaçao",
};
const unknownCountries = new Set();
function country(...candidates) {
  for (const c of candidates.map(clean).filter(Boolean)) {
    const hit = countryMap[c.toUpperCase()];
    if (hit) return hit;
    unknownCountries.add(c);
    return c;
  }
  return "";
}

function latLng(latLong, lat, lng) {
  let [a, b] = clean(latLong).split(",").map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(b)) [a, b] = [Number(lat), Number(lng)];
  if (!Number.isFinite(a) || !Number.isFinite(b) || (a === 0 && b === 0)) return null;
  if (Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return { lat: a, lng: b };
}

function km(a, b, c, d) {
  const r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const label = (key) =>
  key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\bW\b/, "width")
    .replace(/^./, (c) => c.toUpperCase());

// Venue profile sections worth keeping. Facility login fields are never copied.
const SECTIONS = [
  ["venueProduction", "Production"],
  ["venueEquipment", "Equipment"],
  ["venueFacilities", "Facilities"],
  ["venueLocalCrew", "Local crew"],
  ["venueLogistics", "Logistics"],
];
const SKIP_FIELDS = new Set(["username", "password", "localCrewContacts"]);
function sections(event) {
  const out = [];
  for (const [key, title] of SECTIONS) {
    const obj = event[key];
    if (!obj || typeof obj !== "object") continue;
    const fields = [];
    for (const [k, v] of Object.entries(obj)) {
      if (SKIP_FIELDS.has(k) || /^customLabel/.test(k)) continue;
      const value = typeof v === "string" || typeof v === "number" ? clean(String(v)) : "";
      if (!value || value === "0" || /^:: ?select ?::$/i.test(value)) continue;
      const custom = k.match(/^customField(\d)$/);
      const name = custom ? clean(obj[`customLabel${custom[1]}`]) || `Custom ${custom[1]}` : label(k);
      fields.push({ label: name, value: value.slice(0, 2000) });
    }
    if (fields.length) out.push({ title, fields });
  }
  return out;
}

// Links: every URL in notes, schedule items and the event record, except maps
// and the venue's own website. Google Docs/Sheets are what we're after.
const URL_RE = /https?:\/\/[^\s"'<>)\]]+/g;
function linksIn(text, where) {
  const out = [];
  const lines = clean(text).split(/\n+/);
  for (const [i, line] of lines.entries()) {
    const before = clean(lines[i - 1] ?? "");
    for (const raw of line.match(URL_RE) ?? []) {
      const url = raw.replace(/[.,;]+$/, "");
      if (/google\.[a-z.]+\/maps|maps\.app\.goo|goo\.gl\/maps|maps\.apple/i.test(url)) continue;
      let text = clean(line.replace(URL_RE, " ").replace(/\s+/g, " ").replace(/[:\-–|]+\s*$/, ""));
      if (!text && /:$/.test(before) && before.length < 60) text = before.replace(/:$/, "").replace(/^rod\b/i, "Prod");
      if (!text) {
        text = /docs\.google\.com\/spreadsheets/.test(url)
          ? "Google Sheet"
          : /docs\.google\.com\/document/.test(url)
            ? "Google Doc"
            : /drive\.google\.com|docs\.google\.com/.test(url)
              ? "Google Drive file"
              : new URL(url).hostname.replace(/^www\./, "");
      }
      out.push({ url, label: text.slice(0, 200), source: `${SOURCE} · ${where}` });
    }
  }
  return out;
}

// Booking/talent titles on venue records are the buyer: treat as promoter.
const PROMOTER_TITLE = /promot|talent|buyer|booking|presenter|director of (concerts|programming|entertainment)|entertainment director|programming/i;

function addContact(venueId, date, c, source) {
  const contact = { ...c };
  if (contact.kind === "venue" && PROMOTER_TITLE.test(`${contact.title} ${contact.notes}`) && !/bus tour/i.test(contact.title)) contact.kind = "promoter";
  const id = `${venueId}-${hash(contact.kind, norm(contact.name), norm(contact.title), contact.phone.replace(/\D/g, ""), contact.email.toLowerCase())}`;
  const prev = plan.contacts.get(id);
  const dates = [...new Set([...(prev?.dates ?? []), date])].sort().reverse();
  const newer = !prev || prev.lastSeen < date;
  plan.contacts.set(id, { ...(newer ? { ...contact, venueId, source } : prev), dates, lastSeen: dates[0] });
}

function contactsOf(event) {
  const out = [];
  const push = (c) => {
    const rec = {
      kind: c.kind,
      name: clean(c.name).slice(0, 160),
      title: clean(c.title).replace(/^:: ?select ?::$/i, "").slice(0, 160),
      company: clean(c.company).slice(0, 160),
      phone: clean(c.phone).slice(0, 80),
      email: clean(c.email).slice(0, 200),
      notes: clean(c.notes).slice(0, 2000),
    };
    if (/twitter|instagram|facebook|youtube|tiktok|linkedin/i.test(rec.title)) return;
    if (/fax/i.test(rec.title) && !rec.email && !rec.name) return;
    if (!rec.phone && !rec.email && !rec.name && /^https?:\/\/\S+$/.test(rec.notes)) return;
    if (rec.phone || rec.email || rec.notes || rec.name) out.push(rec);
  };
  for (const v of event.venueContacts ?? []) {
    const extras = [v.phone2 && `Phone 2: ${clean(v.phone2)}`, v.fax && `Fax: ${clean(v.fax)}`, v.url && clean(v.url)].filter(Boolean);
    push({ kind: "venue", name: v.contactName, title: v.title, phone: v.phone, email: v.email, notes: extras.join("\n") });
  }
  for (const v of event.venueLocalCrew?.localCrewContacts ?? []) {
    push({ kind: "local crew", name: v.contactName ?? v.name, title: v.title, phone: v.phone, email: v.email });
  }
  // Master Tour splits one promoter into rows per phone/email: merge them into one card.
  const promoterRows = event.promoterContacts ?? [];
  if (promoterRows.length) {
    const company = /no company/i.test(event.promoterName ?? "") ? "" : clean(event.promoterName);
    const names = [...new Set(promoterRows.map((v) => clean(v.contactName ?? v.name)).filter(Boolean))];
    const phones = promoterRows.filter((v) => clean(v.phone)).map((v) => `${clean(v.phone)}${clean(v.title) ? ` (${clean(v.title)})` : ""}`);
    const emails = [...new Set(promoterRows.map((v) => clean(v.email)).filter(Boolean))];
    push({
      kind: "promoter",
      name: names.join(", "),
      title: "Promoter",
      company,
      phone: phones[0]?.replace(/\s*\(.*\)$/, "") ?? "",
      email: emails[0] ?? "",
      notes: [...phones.slice(1).map((p) => `Phone: ${p}`), ...emails.slice(1).map((e) => `Email: ${e}`)].join("\n"),
    });
  }
  for (const p of [...(event.attachedContacts ?? [])]) {
    const name = clean(p.preferredName) || [p.firstName, p.lastName].map(clean).filter(Boolean).join(" ");
    const phones = (p.contacts ?? []).filter((c) => clean(c.phone)).map((c) => clean(c.phone));
    const emails = (p.contacts ?? []).filter((c) => clean(c.email)).map((c) => clean(c.email));
    const address = [p.addressLine1, p.addressLine2, p.addressCity, p.addressState, p.addressZip].map(clean).filter(Boolean).join(", ");
    push({
      kind: "venue",
      name,
      title: clean(p.companyTitle) || clean(p.label),
      company: p.companyName,
      phone: phones[0],
      email: emails[0],
      notes: [...phones.slice(1).map((x) => `Phone: ${x}`), ...emails.slice(1).map((x) => `Email: ${x}`), address].filter(Boolean).join("\n"),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Master Tour show days

const tours = Object.fromEntries(read("tours.json").data.tours.map((t) => [t.tourId, clean(t.legName)]));
const mtDays = [];
const seenDay = new Set();
for (const file of fs.readdirSync(RAW).filter((f) => f.startsWith("tour-"))) {
  for (const d of read(file).data.tour.days) {
    if (seenDay.has(d.id)) continue;
    seenDay.add(d.id);
    const type = clean(d.dayType);
    const date = clean(d.dayDate).slice(0, 10);
    const postponed = /postponed/i.test(tours[d.tourId] ?? "");
    const isShow = /show/i.test(type) && !/photo/i.test(type);
    mtDays.push({ ...d, type, date, postponed, isShow });
  }
}
const showDays = mtDays.filter((d) => d.isShow && !d.postponed && d.date <= today);

// ---------------------------------------------------------------------------
// Live Firestore state

const db = getServerFirestore();
const venueDocs = new Map();
const mergedInto = new Map();
for (const doc of (await db.collection("venues").get()).docs) {
  const v = doc.data();
  if (v.mergedInto) mergedInto.set(doc.id, v.mergedInto);
  if (!v.deleted) venueDocs.set(doc.id, { id: doc.id, ...v });
}
const resolve = (id) => {
  let cur = id;
  for (let i = 0; i < 10 && mergedInto.has(cur); i++) cur = mergedInto.get(cur);
  return cur;
};
const showsByDate = new Map();
for (const doc of (await db.collection("venueShows").where("actId", "==", ACT).get()).docs) {
  const s = doc.data();
  if (s.deleted) continue;
  const list = showsByDate.get(s.date) ?? [];
  list.push({ id: doc.id, ...s, venueId: resolve(s.venueId) });
  showsByDate.set(s.date, list);
}
const isUnknown = (v) => !v || /^venue unknown/i.test(v.name ?? "");

// ---------------------------------------------------------------------------
// Plan

const plan = {
  newVenues: new Map(), // id → doc
  venueUpdates: new Map(), // id → partial
  newShows: new Map(), // id → doc
  showMoves: new Map(), // showId → venueId
  contacts: new Map(), // id → doc
  links: new Map(),
  details: new Map(), // venueId → {date, doc}
  dayNotes: new Map(), // id → {venueId, date, text}
};
const mtVenueToOurs = new Map(); // Master Tour venueId → our venue id
const counts = { matchedDates: 0, unknownNamed: 0, pinsUpgraded: 0, newShowDays: 0, noEvents: 0 };
const review = []; // things worth a human look

function venueFromEvent(ev, day) {
  const name = clean(ev?.venueName) || clean(day.name);
  const city = clean(ev?.venueCity) || clean(day.city);
  const region = clean(ev?.venueState) || clean(day.state);
  const ctry = country(ev?.venueCountry, day.country);
  const loc = latLng(ev?.venueLatLong, ev?.venueLatitude, ev?.venueLongitude) ?? latLng(day.latLong, day.latitude, day.longitude);
  return { name, city, region, country: ctry, loc };
}

// Known renames / alternate names: Master Tour name → name already in the map.
const ALIASES = [
  [/marvin sands/i, "CMAC"],
  [/taxslayer center/i, "iWireless Center"],
];

function findVenue(mtVenueId, info) {
  if (mtVenueId && mtVenueToOurs.has(mtVenueId)) return mtVenueToOurs.get(mtVenueId);
  for (const [re, ours] of ALIASES) {
    if (!re.test(info.name)) continue;
    const v = [...venueDocs.values()].find((x) => x.name === ours && norm(x.city) === norm(info.city));
    if (v) return v.id;
  }
  for (const v of [...venueDocs.values(), ...[...plan.newVenues].map(([id, d]) => ({ id, ...d }))]) {
    if (isUnknown(v)) continue;
    if (norm(v.city) !== norm(info.city)) continue;
    if (v.region && info.region && norm(v.region) !== norm(info.region)) continue;
    if (v.country && info.country && v.country !== info.country) continue;
    if ([v.name, ...(v.formerNames ?? [])].some((n) => sameName(n, info.name) || aliasMatch(n, info.name))) return v.id;
  }
  return null;
}

function newVenue(info) {
  let id = slugify(`${info.name} ${info.city} ${info.region || info.country}`);
  while (venueDocs.has(id) && !plan.newVenues.has(id)) id += "-mt";
  if (!plan.newVenues.has(id)) {
    plan.newVenues.set(id, {
      name: info.name,
      formerNames: [],
      city: info.city,
      region: info.region,
      country: info.country || "US",
      lat: info.loc?.lat ?? null,
      lng: info.loc?.lng ?? null,
      precision: info.loc ? "exact" : "none",
      locationSource: info.loc ? "master tour" : "none",
      notes: "",
      source: "master tour",
    });
  }
  return id;
}

for (const day of showDays.sort((a, b) => a.date.localeCompare(b.date))) {
  const events = read(`events-${day.id}.json`)?.data?.events ?? [];
  const dayDetail = read(`day-${day.id}.json`)?.data?.day ?? day;
  if (!events.length) counts.noEvents++;
  const ev = events.find((e) => clean(e.venueName)) ?? events[0] ?? null;
  const info = venueFromEvent(ev, day);
  if (/^(day off|travel|night off|off day|tbd|tba)\b/i.test(info.name)) info.name = "";
  if (!info.name) continue;

  // Which of our venues is this?
  const existing = showsByDate.get(day.date) ?? [];
  let venueId = null;
  if (existing.length) {
    counts.matchedDates++;
    const named = existing.find((s) => sameName(venueDocs.get(s.venueId)?.name ?? "", info.name));
    const show = named ?? existing[0];
    const ours = venueDocs.get(show.venueId);
    if (isUnknown(ours)) {
      venueId = findVenue(ev?.venueId, info) ?? newVenue(info);
      plan.showMoves.set(show.id, venueId);
      counts.unknownNamed++;
    } else {
      venueId = show.venueId;
      if (!named) review.push(`${day.date}: sheet says "${ours?.name}" (${ours?.city}), Master Tour says "${info.name}" (${info.city})`);
      // Upgrade a city-center or missing pin when the names agree.
      const near = ours?.lat == null || km(ours.lat, ours.lng, info.loc?.lat ?? 0, info.loc?.lng ?? 0) <= 40;
      if (named && info.loc && near && ours && ["city", "none", "approximate"].includes(ours.precision) && !plan.venueUpdates.has(venueId)) {
        plan.venueUpdates.set(venueId, { lat: info.loc.lat, lng: info.loc.lng, precision: "exact", locationSource: "master tour" });
        counts.pinsUpgraded++;
      }
    }
  } else {
    venueId = findVenue(ev?.venueId, info) ?? newVenue(info);
    const extra = clean(day.type.replace(/show\s*day/i, "").replace(/^[\s/|-]+/, ""));
    const showId = `${ACT}-${day.date}-${venueId}`.slice(0, 140);
    plan.newShows.set(showId, {
      venueId,
      actId: ACT,
      date: day.date,
      type: /private/i.test(day.type) ? "private" : "public",
      notes: extra.slice(0, 500),
      source: `${SOURCE} · ${tours[day.tourId] ?? "tour"}`,
    });
    counts.newShowDays++;
  }
  if (ev?.venueId) mtVenueToOurs.set(ev.venueId, venueId);

  // Contacts, links, profile.
  for (const ev2 of events) {
    for (const c of contactsOf(ev2)) addContact(venueId, day.date, c, SOURCE);
    const site = clean(ev2.venuePrimaryUrlHref || ev2.venuePrimaryUrl);
    for (const k of ["venuePublicNotes", "promoterNotes", "venueFeaturedDetails"]) {
      for (const l of linksIn(ev2[k], label(k.replace(/^venue/, "")).toLowerCase())) if (l.url !== site) addLink(venueId, day.date, l);
    }
    for (const s of sections(ev2)) for (const f of s.fields) for (const l of linksIn(f.value, `${s.title.toLowerCase()} · ${f.label.toLowerCase()}`)) if (l.url !== site) addLink(venueId, day.date, l);
    if (clean(ev2.venueName) && (!plan.details.has(venueId) || plan.details.get(venueId).sourceDate <= day.date)) {
      const address = [ev2.venueAddressLine1, ev2.venueAddressLine2, ev2.venueCity, ev2.venueState, ev2.venueZip].map(clean).filter(Boolean).join(", ");
      plan.details.set(venueId, {
        address,
        website: /^https?:\/\//.test(site) ? site : site ? `https://${site}` : "",
        emails: [ev2.venuePrimaryEmail, ev2.venueSecondaryEmail].map(clean).filter(Boolean),
        capacity: clean(ev2.venueCapacity).replace(/^0$/, ""),
        venueType: clean(ev2.venueTypeDescription || ev2.venueType),
        sections: sections(ev2),
        source: SOURCE,
        sourceDate: day.date,
      });
    }
  }
  const general = clean(dayDetail.generalNotes);
  if (general) {
    plan.dayNotes.set(`${venueId}-${day.date}-${hash(day.id)}`, {
      venueId,
      date: day.date,
      text: general.slice(0, 4000),
      dayType: day.type,
      source: `${SOURCE} · ${tours[day.tourId] ?? "tour"}`,
    });
  }
  for (const [k, where] of [["generalNotes", "day notes"], ["hotelNotes", "hotel notes"], ["travelNotes", "travel notes"]]) {
    for (const l of linksIn(dayDetail[k], where)) addLink(venueId, day.date, l);
  }
  for (const item of dayDetail.scheduleItems ?? []) {
    for (const l of linksIn(`${clean(item.title)}\n${clean(item.details)}`, `schedule · ${clean(item.title) || "item"}`)) addLink(venueId, day.date, l);
  }
}

function addLink(venueId, date, l) {
  const id = `${venueId}-${hash(l.url, date)}`;
  plan.links.set(id, { venueId, date, ...l });
}

// Links on non-show days (rehearsals, travel) go to the next show's venue.
const showDates = showDays.map((d) => d.date).sort();
for (const day of mtDays.filter((d) => !d.isShow && !d.postponed)) {
  const detail = read(`day-${day.id}.json`)?.data?.day;
  if (!detail) continue;
  const found = [
    ...linksIn(detail.generalNotes, "day notes"),
    ...(detail.scheduleItems ?? []).flatMap((i) => linksIn(`${clean(i.title)}\n${clean(i.details)}`, `schedule · ${clean(i.title) || "item"}`)),
  ];
  if (!found.length) continue;
  const next = showDates.find((d) => d >= day.date);
  const venueId = next && [...plan.newShows.values(), ...(showsByDate.get(next) ?? [])].find((s) => s.date === next)?.venueId;
  if (!venueId) continue;
  for (const l of found) addLink(venueId, day.date, { ...l, source: `${l.source} (${day.type || "day"} ${day.date})` });
}


// ---------------------------------------------------------------------------
// Production spreadsheets (parsed by parse_production_sheet.py, listed in
// data/eventric/sheets/manifest.json). One tab per show date.

const SHEETS = path.resolve("data/eventric/sheets");
const manifest = fs.existsSync(path.join(SHEETS, "manifest.json")) ? JSON.parse(fs.readFileSync(path.join(SHEETS, "manifest.json"))) : [];
plan.advances = new Map();
const sheetSkipped = [];

function tabCandidates(tab, headerDate) {
  const out = [];
  const add = (m, d, y) => {
    const [M, D, Y] = [Number(m), Number(d), Number(y) < 100 ? 2000 + Number(y) : Number(y)];
    if (M >= 1 && M <= 12 && D >= 1 && D <= 31 && Y >= 2015 && Y <= 2035) out.push(`${Y}-${String(M).padStart(2, "0")}-${String(D).padStart(2, "0")}`);
  };
  const m = tab.match(/^\s*(\d+)(?:-(\d+))?/);
  if (m) {
    const tail = m[2] ?? m[1];
    const y = tail.slice(-2);
    const md = m[2] ? m[1] : m[1].slice(0, -2);
    if (md.length === 2) add(md[0], md[1], y);
    if (md.length === 3) {
      add(md[0], md.slice(1), y);
      add(md.slice(0, 2), md[2], y);
    }
    if (md.length === 4) add(md.slice(0, 2), md.slice(2), y);
  }
  const h = clean(headerDate).match(/(\d{1,2})\/(\d{1,2})(?:-\d{1,2})?\/+(\d{2,4})/);
  if (h) add(h[1], h[2], h[3]);
  return [...new Set(out)];
}
const tabCity = (tab) => norm(tab.replace(/^\s*[\d-]+\s*/, "").split(",")[0]);
const cityMatch = (a, b) => !!a && !!b && (a === b || a.startsWith(b) || b.startsWith(a) || sameName(a, b));

for (const entry of manifest) {
  const parsed = JSON.parse(fs.readFileSync(path.join(SHEETS, entry.json)));
  for (const t of parsed.tabs) {
    const city = tabCity(t.tab);
    const showsOn = (date) => [
      ...(showsByDate.get(date) ?? []).map((s) => ({ ...s, venueId: plan.showMoves.get(s.id) ?? s.venueId })),
      ...[...plan.newShows.values()].filter((s) => s.date === date),
    ];
    let hit = null;
    for (const date of tabCandidates(t.tab, t.header.date)) {
      for (const s of showsOn(date)) {
        const v = venueDocs.get(s.venueId) ?? plan.newVenues.get(s.venueId);
        if (v && (cityMatch(norm(v.city), city) || sameName(v.name, t.sections.find((x) => x.title === "Venue")?.name ?? ""))) {
          hit = { date, venueId: s.venueId };
          break;
        }
      }
      if (hit) break;
    }
    if (!hit) {
      // Tabs get renamed and reused, so fall back to the venue named in the tab.
      const texts = [
        t.sections.find((x) => x.title === "Venue")?.name ?? "",
        ...t.sections.flatMap((x) => x.fields.map((f) => f.value)),
      ].filter((x) => x && x.length < 120);
      const venue = [...venueDocs.values()].find(
        (v) => !isUnknown(v) && cityMatch(norm(v.city), city) && texts.some((x) => sameName(v.name, x)),
      );
      const date = tabCandidates(t.tab, t.header.date)[0] ?? "";
      if (venue && date) hit = { date, venueId: venue.id, unconfirmed: true };
    }
    if (!hit) {
      sheetSkipped.push(`${entry.label} · "${t.tab}" (${t.header.date || "no date"}): no matching show`);
      continue;
    }
    const id = `${hit.venueId}-${hit.date}-${hash(entry.json, t.tab)}`;
    plan.advances.set(id, {
      venueId: hit.venueId,
      date: hit.date,
      header: {
        client: clean(t.header.client),
        event: [clean(t.header.event), hit.unconfirmed ? `date unconfirmed (tab says ${clean(t.header.date) || t.tab.trim()})` : ""].filter(Boolean).join(" · "),
      },
      schedule: t.schedule,
      sections: t.sections.map((s) => ({ title: s.title, name: s.name, fields: s.fields })),
      sourceLabel: entry.label,
      sourceTab: t.tab.trim(),
      archiveUrl: entry.archiveUrl ?? "",
    });
    for (const c of t.contacts) addContact(hit.venueId, hit.date, c, entry.label);
    // Some tabs put the promoter (or client) with phone/email in the Client line.
    const clientLine = clean(t.header.client);
    if (/@|\d{3}[\s.)-]*\d{3}[\s.-]*\d{4}/.test(clientLine)) {
      const email = clientLine.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0] ?? clean(t.header.event).match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0] ?? "";
      const phone = clientLine.match(/\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/)?.[0] ?? "";
      const name = clean(clientLine.split(/\s{2,}|promoter|\d/i)[0]);
      addContact(hit.venueId, hit.date, {
        kind: /promoter/i.test(clientLine) ? "promoter" : "other",
        name, title: /promoter/i.test(clientLine) ? "Promoter" : "Client", company: "", phone, email, notes: clientLine,
      }, entry.label);
    }
  }
}

// ---------------------------------------------------------------------------
// Report

const google = [...plan.links.values()].filter((l) => /google\.com/.test(l.url));
console.log(`Master Tour show days played: ${showDays.length} (events pulled for ${showDays.length - counts.noEvents})`);
console.log(`  already in the map: ${counts.matchedDates}   new: ${counts.newShowDays}`);
console.log(`Venues: ${plan.newVenues.size} new, ${counts.pinsUpgraded} pins upgraded to exact, ${counts.unknownNamed} "Venue unknown" dates named`);
console.log(`Promoter contacts: ${[...plan.contacts.values()].filter((c) => c.kind === "promoter").length} at ${new Set([...plan.contacts.values()].filter((c) => c.kind === "promoter").map((c) => c.venueId)).size} venues`);
console.log(`Contacts: ${plan.contacts.size} across ${new Set([...plan.contacts.values()].map((c) => c.venueId)).size} venues`);
console.log(`Links: ${plan.links.size} (${google.length} Google Docs/Sheets/Drive)`);
console.log(`Venue profiles: ${plan.details.size}   Day notes: ${plan.dayNotes.size}`);
console.log(`Production advances: ${plan.advances.size} from ${manifest.length} sheet(s)${sheetSkipped.length ? `; unmatched tabs: ${sheetSkipped.length}` : ""}`);
for (const line of sheetSkipped) console.log(`  ${line}`);
if (unknownCountries.size) console.log(`Countries kept as written: ${[...unknownCountries].join(", ")}`);
fs.writeFileSync(path.resolve("data/eventric/import-review.txt"), review.join("\n") + "\n");
console.log(`Same date, different venue (left as is): ${review.length} → data/eventric/import-review.txt`);

if (process.argv.includes("--dump")) {
  const obj = Object.fromEntries(Object.entries(plan).map(([k, v]) => [k, v instanceof Map ? Object.fromEntries(v) : v]));
  fs.writeFileSync(path.resolve("data/eventric/import-plan.json"), JSON.stringify(obj, null, 1));
  console.log("Plan written to data/eventric/import-plan.json");
}
if (dryRun) {
  console.log("\nDry run: nothing written.");
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Write

const stamp = { updatedAt: FieldValue.serverTimestamp(), updatedBy: "master tour import" };
const writes = [
  ...[...plan.newVenues].map(([id, d]) => ["venues", id, { ...d, ...stamp, deleted: false }, false]),
  ...[...plan.venueUpdates].map(([id, d]) => ["venues", id, { ...d, ...stamp }, true]),
  ...[...plan.newShows].map(([id, d]) => ["venueShows", id, { ...d, ...stamp, deleted: false }, false]),
  ...[...plan.showMoves].map(([id, venueId]) => ["venueShows", id, { venueId, source: `${SOURCE} venue name`, ...stamp }, true]),
  ...[...plan.contacts].map(([id, d]) => ["venueContacts", id, { ...d, importedAt: FieldValue.serverTimestamp() }, false]),
  ...[...plan.links].map(([id, d]) => ["venueLinks", id, { ...d, importedAt: FieldValue.serverTimestamp() }, true]),
  ...[...plan.dayNotes].map(([id, d]) => ["venueDayNotes", id, { ...d, importedAt: FieldValue.serverTimestamp() }, false]),
  ...[...plan.advances].map(([id, d]) => ["venueAdvances", id, { ...d, importedAt: FieldValue.serverTimestamp() }, false]),
  ...[...plan.details].map(([id, d]) => ["venueDetails", id, { ...d, importedAt: FieldValue.serverTimestamp() }, false]),
];
for (let i = 0; i < writes.length; i += 400) {
  const batch = db.batch();
  for (const [col, id, data, merge] of writes.slice(i, i + 400)) {
    const ref = db.collection(col).doc(id);
    if (col === "venueShows" && !merge) batch.create(ref, data);
    else batch.set(ref, data, { merge });
  }
  await batch.commit();
  console.log(`  wrote ${Math.min(i + 400, writes.length)}/${writes.length}`);
}

// Imported contacts not in this plan are stale (reclassified or cleaned): remove them.
// Only imported ones (source Master Tour or a production sheet); none are edited in the app.
const importedSources = new Set([SOURCE, ...manifest.map((m) => m.label)]);
const staleContacts = (await db.collection("venueContacts").get()).docs.filter(
  (d) => !plan.contacts.has(d.id) && importedSources.has(d.data().source),
);
for (let i = 0; i < staleContacts.length; i += 400) {
  const batch = db.batch();
  for (const d of staleContacts.slice(i, i + 400)) batch.delete(d.ref);
  await batch.commit();
}
console.log(`Removed ${staleContacts.length} stale imported contacts.`);

// "Venue unknown" venues left with no dates are soft-deleted.
const moved = new Set(plan.showMoves.keys());
const stillUsed = new Set(
  [...showsByDate.values()].flat().filter((s) => !moved.has(s.id)).map((s) => s.venueId),
);
const emptied = [...venueDocs.values()].filter((v) => isUnknown(v) && !stillUsed.has(v.id));
const touched = new Set([...showsByDate.values()].flat().filter((s) => moved.has(s.id)).map((s) => s.venueId));
for (const v of emptied.filter((v) => touched.has(v.id))) {
  await db.collection("venues").doc(v.id).set({ deleted: true, ...stamp }, { merge: true });
}
console.log(`Done. ${writes.length} writes; ${emptied.filter((v) => touched.has(v.id)).length} empty "Venue unknown" venues removed.`);
