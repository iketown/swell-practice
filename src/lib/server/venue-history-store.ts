import { FieldValue, Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { revalidateTag, unstable_cache } from "next/cache";

import { ServerRouteError } from "@/lib/server/admin-auth";
import { getServerFirestore } from "@/lib/server/firebase-admin";
import {
  actSchema,
  showSchema,
  slugify,
  venueSchema,
  type VenueAct,
  type VenueEditRequest,
  type VenueHistoryPatch,
  type VenueHistorySnapshot,
  type VenueShow,
  type Venue,
} from "@/lib/venue-history/domain";

// Collections (all server-only; Firestore rules deny every client):
//   venueActs/{actId}    venues/{venueId}    venueShows/{showId}
// Deletes are soft (deleted: true) so a mistake can be recovered in the console.

const CACHE_TAG = "venue-history";
const db = () => getServerFirestore();
const actsCol = () => db().collection("venueActs");
const venuesCol = () => db().collection("venues");
const showsCol = () => db().collection("venueShows");

function iso(value: unknown) {
  return value instanceof Timestamp ? value.toDate().toISOString() : typeof value === "string" ? value : "";
}

function readVenue(doc: DocumentSnapshot): Venue | null {
  const data = doc.data();
  if (!data || data.deleted) return null;
  const parsed = venueSchema.safeParse({ ...data, id: doc.id, updatedAt: iso(data.updatedAt), updatedBy: data.updatedBy ?? "" });
  if (!parsed.success) {
    console.warn(`Skipping invalid venue ${doc.id}`, parsed.error.issues[0]);
    return null;
  }
  return parsed.data;
}

function readShow(doc: DocumentSnapshot): VenueShow | null {
  const data = doc.data();
  if (!data || data.deleted) return null;
  const parsed = showSchema.safeParse({
    ...data,
    type: data.type === "cruise" ? "public" : data.type, // cruise was folded into public
    id: doc.id,
    source: data.source ?? "",
    updatedAt: iso(data.updatedAt),
    updatedBy: data.updatedBy ?? "",
  });
  if (!parsed.success) {
    console.warn(`Skipping invalid show ${doc.id}`, parsed.error.issues[0]);
    return null;
  }
  return parsed.data;
}

function readAct(doc: DocumentSnapshot): VenueAct | null {
  const parsed = actSchema.safeParse({ ...doc.data(), id: doc.id });
  return parsed.success ? parsed.data : null;
}

async function readFresh(): Promise<VenueHistorySnapshot> {
  const [acts, venues, shows] = await Promise.all([actsCol().get(), venuesCol().get(), showsCol().get()]);
  return {
    acts: acts.docs.map(readAct).filter((a): a is VenueAct => Boolean(a)).sort((a, b) => a.sortOrder - b.sortOrder),
    venues: venues.docs.map(readVenue).filter((v): v is Venue => Boolean(v)),
    shows: shows.docs.map(readShow).filter((s): s is VenueShow => Boolean(s)),
  };
}

/** Cached for an hour; any edit expires it immediately. */
// The key includes the database target so emulator and live data never share a cache entry.
export const readVenueHistory = unstable_cache(readFresh, ["venue-history-v3", process.env.FIRESTORE_EMULATOR_HOST ?? "live"], {
  tags: [CACHE_TAG],
  revalidate: 3600,
});

function stamp(email: string) {
  return { updatedAt: FieldValue.serverTimestamp(), updatedBy: email };
}

async function freshVenue(id: string) {
  const venue = readVenue(await venuesCol().doc(id).get());
  if (!venue) throw new ServerRouteError("That venue no longer exists.", 404);
  return venue;
}

async function freshShow(id: string) {
  const show = readShow(await showsCol().doc(id).get());
  if (!show) throw new ServerRouteError("That date no longer exists.", 404);
  return show;
}

async function assertShowRefs(venueId: string, actId: string) {
  const [venue, act] = await Promise.all([venuesCol().doc(venueId).get(), actsCol().doc(actId).get()]);
  if (!readVenue(venue)) throw new ServerRouteError("Pick an existing venue.", 400);
  if (!act.exists) throw new ServerRouteError("Pick an existing act.", 400);
}

export async function applyVenueEdit(request: VenueEditRequest, email: string): Promise<VenueHistoryPatch> {
  const patch = await runEdit(request, email);
  revalidateTag(CACHE_TAG, { expire: 0 });
  return patch;
}

async function runEdit(request: VenueEditRequest, email: string): Promise<VenueHistoryPatch> {
  switch (request.action) {
    case "createVenue": {
      const base = slugify(`${request.venue.name} ${request.venue.city} ${request.venue.region}`) || "venue";
      let ref = venuesCol().doc(base);
      if ((await ref.get()).exists) ref = venuesCol().doc(`${base}-${Date.now().toString(36)}`);
      await ref.set({ ...request.venue, ...stamp(email), source: "app", deleted: false });
      return { venues: [await freshVenue(ref.id)] };
    }
    case "updateVenue": {
      await freshVenue(request.id);
      await venuesCol().doc(request.id).update({ ...request.venue, ...stamp(email) });
      return { venues: [await freshVenue(request.id)] };
    }
    case "deleteVenue": {
      const shows = await showsCol().where("venueId", "==", request.id).get();
      if (shows.docs.some((doc) => !doc.data().deleted)) {
        throw new ServerRouteError("Delete or move this venue's dates first, or merge it into another venue.", 409);
      }
      await venuesCol().doc(request.id).update({ deleted: true, ...stamp(email) });
      return { removedVenueIds: [request.id] };
    }
    case "mergeVenues": {
      if (request.fromId === request.intoId) throw new ServerRouteError("Pick two different venues.", 400);
      const [from, into] = await Promise.all([freshVenue(request.fromId), freshVenue(request.intoId)]);
      const shows = await showsCol().where("venueId", "==", from.id).get();
      const batch = db().batch();
      for (const doc of shows.docs) batch.update(doc.ref, { venueId: into.id, ...stamp(email) });
      const formerNames = [...new Set([...into.formerNames, ...(from.name !== into.name ? [from.name] : []), ...from.formerNames])]
        .filter((name) => name !== into.name)
        .slice(0, 20);
      const notes = [into.notes, from.notes].filter(Boolean).join("\n");
      batch.update(venuesCol().doc(into.id), { formerNames, notes, ...stamp(email) });
      batch.update(venuesCol().doc(from.id), { deleted: true, mergedInto: into.id, ...stamp(email) });
      await batch.commit();
      const moved = await Promise.all(shows.docs.map((doc) => freshShow(doc.id).catch(() => null)));
      return {
        venues: [await freshVenue(into.id)],
        shows: moved.filter((s): s is VenueShow => Boolean(s)),
        removedVenueIds: [from.id],
      };
    }
    case "createShow": {
      await assertShowRefs(request.show.venueId, request.show.actId);
      const ref = showsCol().doc();
      await ref.set({ ...request.show, source: "app", deleted: false, ...stamp(email) });
      return { shows: [await freshShow(ref.id)] };
    }
    case "updateShow": {
      await freshShow(request.id);
      await assertShowRefs(request.show.venueId, request.show.actId);
      await showsCol().doc(request.id).update({ ...request.show, ...stamp(email) });
      return { shows: [await freshShow(request.id)] };
    }
    case "deleteShow": {
      await freshShow(request.id);
      await showsCol().doc(request.id).update({ deleted: true, ...stamp(email) });
      return { removedShowIds: [request.id] };
    }
    case "createAct": {
      const id = slugify(request.name);
      if (!id) throw new ServerRouteError("Enter an act name.", 400);
      const ref = actsCol().doc(id);
      if ((await ref.get()).exists) throw new ServerRouteError("That act already exists.", 409);
      const count = (await actsCol().count().get()).data().count;
      await ref.set({ name: request.name, sortOrder: (count + 1) * 10 });
      const act = readAct(await ref.get());
      return { acts: act ? [act] : [] };
    }
  }
}
