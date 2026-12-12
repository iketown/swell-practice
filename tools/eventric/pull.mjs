#!/usr/bin/env node
// Read-only puller for the Eventric Master Tour API (v5).
//
// Every request is a signed GET (OAuth 1.0, HMAC-SHA1, using your account's
// API key + secret from my.eventric.com/portal/apikey). Nothing is ever
// written back to Master Tour.
//
// Setup: put these in .env.local (never commit them):
//   MASTERTOUR_KEY=...
//   MASTERTOUR_SECRET=...
//
// Usage:
//   node --env-file=.env.local tools/eventric/pull.mjs --probe
//       list your tours and try one tour with past days, print the shape
//   node --env-file=.env.local tools/eventric/pull.mjs
//       pull every tour with past days, then each day, into data/eventric/
//   options: --version=10.15.8 (client version the API expects)  --past-days=5000  --tour=<id>  --skip-days  --get=<path>
//
// Raw JSON lands in data/eventric/raw/ (git-ignored: it holds crew contacts).

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const BASE = "https://my.eventric.com/portal/api/v5/";
const OUT = path.resolve("data/eventric");
const RAW = path.join(OUT, "raw");

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : true];
  }),
);
const pastDays = Number(args["past-days"] ?? 5000);

const key = process.env.MASTERTOUR_KEY;
const secret = process.env.MASTERTOUR_SECRET;
if (!key || !secret) {
  console.error("Missing MASTERTOUR_KEY / MASTERTOUR_SECRET in .env.local");
  process.exit(1);
}

const enc = (s) =>
  encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

function signedUrl(endpoint, params = {}) {
  const url = new URL(endpoint, BASE);
  const all = {
    ...Object.fromEntries(url.searchParams),
    version: args.version ?? "10.15.8",
    ...params,
    oauth_consumer_key: key,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000),
    oauth_version: "1.0",
  };
  const paramString = Object.keys(all)
    .sort()
    .map((k) => `${enc(k)}=${enc(all[k])}`)
    .join("&");
  const baseUrl = url.origin + url.pathname;
  const baseString = ["GET", enc(baseUrl), enc(paramString)].join("&");
  const signature = crypto.createHmac("sha1", `${enc(secret)}&`).update(baseString).digest("base64");
  return `${baseUrl}?${paramString}&oauth_signature=${enc(signature)}`;
}

async function get(endpoint, params) {
  // Gentle pacing; this is someone else's server.
  await new Promise((r) => setTimeout(r, 250));
  const res = await fetch(signedUrl(endpoint, params), { method: "GET" });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  if (!res.ok || body?.success === false) {
    const msg = typeof body === "object" ? body.message : String(body).slice(0, 200);
    throw new Error(`GET ${endpoint} → ${res.status}: ${msg}`);
  }
  return body;
}

async function save(name, data) {
  await fs.mkdir(RAW, { recursive: true });
  await fs.writeFile(path.join(RAW, name), JSON.stringify(data, null, 2));
}

// Describe a JSON value's shape without dumping personal data.
function shape(v, depth = 0) {
  if (Array.isArray(v)) return v.length ? [`${v.length}×`, shape(v[0], depth + 1)] : [];
  if (v && typeof v === "object") {
    if (depth > 3) return "{…}";
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x, depth + 1)]));
  }
  return typeof v;
}

// Find every array of objects that looks like a list of days (has a date-ish field).
function findDays(v, found = []) {
  if (Array.isArray(v)) {
    if (v.some((x) => x && typeof x === "object" && Object.keys(x).some((k) => /date/i.test(k)))) found.push(v);
    v.forEach((x) => findDays(x, found));
  } else if (v && typeof v === "object") Object.values(v).forEach((x) => findDays(x, found));
  return found;
}

const tourList = (body) => {
  const d = body?.data ?? body;
  return (Array.isArray(d) ? d : d?.tours ?? []).map((t) => ({
    id: t.tourId ?? t.id ?? t.tour_id,
    name: [t.artistName, t.tourName, t.legName].map((x) => x?.trim()).filter(Boolean).join(" · "),
    raw: t,
  }));
};

async function main() {
  if (args.get) {
    const body = await get(args.get, args["past-days"] ? { numPastDays: pastDays } : {});
    console.log(JSON.stringify(shape(body), null, 2));
    await save(`get-${String(args.get).replace(/\W+/g, "_")}.json`, body);
    return;
  }

  const toursBody = await get("tours");
  await save("tours.json", toursBody);
  let tours = tourList(toursBody);
  console.log(`${tours.length} tours:`);
  for (const t of tours) console.log(`  ${t.id}  ${t.name ?? "(no name)"}`);
  if (args.tour) tours = tours.filter((t) => t.id === args.tour);

  if (args.probe) {
    const t = tours.at(-1);
    if (!t) return console.log("Tour list shape:", JSON.stringify(shape(toursBody), null, 2));
    const body = await get(`tour/${t.id}`, { numPastDays: pastDays });
    await save(`tour-${t.id}.json`, body);
    const days = findDays(body).flat();
    console.log(`\nProbe "${t.name}" with numPastDays=${pastDays}: ${days.length} day-like rows`);
    console.log(JSON.stringify(shape(body), null, 2));
    return;
  }

  const summary = [];
  for (const t of tours) {
    try {
      const body = await get(`tour/${t.id}`, { numPastDays: pastDays });
      await save(`tour-${t.id}.json`, body);
      const days = findDays(body).flat();
      summary.push({ tour: t.name, id: t.id, days: days.length });
      console.log(`  ${t.name}: ${days.length} days`);
      if (args["skip-days"]) continue;
      // Per-day detail: the day itself (schedule, notes) and its events
      // (venue record, venue + promoter contacts, production info).
      // Already-saved files are skipped, so a rerun resumes.
      const named = days.filter((d) => (d.id ?? d.dayId) && (d.name ?? "").trim());
      let fetched = 0;
      for (const d of named) {
        const dayId = d.id ?? d.dayId;
        for (const [file, endpoint] of [
          [`day-${dayId}.json`, `day/${dayId}`],
          [`events-${dayId}.json`, `day/${dayId}/events`],
        ]) {
          try {
            await fs.access(path.join(RAW, file));
            continue;
          } catch {}
          try {
            await save(file, await get(endpoint));
            fetched++;
          } catch (e) {
            console.log(`    ${endpoint}: ${e.message}`);
          }
        }
        if (fetched && fetched % 200 === 0) console.log(`    …${fetched} requests`);
      }
      console.log(`    ${named.length} named days, ${fetched} new requests`);
    } catch (e) {
      summary.push({ tour: t.name, id: t.id, error: e.message });
      console.log(`  ${t.name}: ${e.message}`);
    }
  }
  await fs.writeFile(path.join(OUT, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(`\nRaw JSON in ${RAW}`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
