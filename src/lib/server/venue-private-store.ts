import { getServerFirestore } from "@/lib/server/firebase-admin";
import {
  venueContactSchema,
  venueLinkSchema,
  type VenueAdvance,
  type VenueContact,
  type VenueDayNote,
  type VenueDetails,
  type VenueLink,
  type VenuePrivate,
} from "@/lib/venue-history/domain";

// Editors-only venue data (contacts, document links, Master Tour profile).
// Read per venue, uncached: small, and never shared with password-only viewers.
//   venueContacts/{id}   venueLinks/{id}   venueDetails/{venueId}   venueDayNotes/{id}   venueAdvances/{id}

const db = () => getServerFirestore();

export async function readVenuePrivate(venueId: string): Promise<VenuePrivate> {
  const [detailsDoc, contactSnap, linkSnap, noteSnap, advanceSnap] = await Promise.all([
    db().collection("venueDetails").doc(venueId).get(),
    db().collection("venueContacts").where("venueId", "==", venueId).get(),
    db().collection("venueLinks").where("venueId", "==", venueId).get(),
    db().collection("venueDayNotes").where("venueId", "==", venueId).get(),
    db().collection("venueAdvances").where("venueId", "==", venueId).get(),
  ]);
  const advances = advanceSnap.docs
    .map((d) => {
      const a = d.data();
      return {
        id: d.id,
        date: String(a.date ?? ""),
        header: { client: String(a.header?.client ?? ""), event: String(a.header?.event ?? "") },
        schedule: Array.isArray(a.schedule) ? a.schedule : [],
        sections: Array.isArray(a.sections) ? a.sections : [],
        sourceLabel: String(a.sourceLabel ?? ""),
        sourceTab: String(a.sourceTab ?? ""),
        archiveUrl: String(a.archiveUrl ?? ""),
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date)) satisfies VenueAdvance[];
  const dayNotes = noteSnap.docs
    .map((d) => {
      const n = d.data();
      return { id: d.id, date: String(n.date ?? ""), dayType: String(n.dayType ?? ""), text: String(n.text ?? ""), source: String(n.source ?? "") };
    })
    .filter((n) => n.text)
    .sort((a, b) => b.date.localeCompare(a.date)) satisfies VenueDayNote[];
  const contacts = contactSnap.docs
    .map((d) => venueContactSchema.safeParse({ ...d.data(), id: d.id }))
    .flatMap((p) => (p.success ? [p.data] : []))
    .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen) || a.kind.localeCompare(b.kind)) satisfies VenueContact[];
  const links = linkSnap.docs
    .map((d) => venueLinkSchema.safeParse({ ...d.data(), id: d.id }))
    .flatMap((p) => (p.success ? [p.data] : []))
    .sort((a, b) => b.date.localeCompare(a.date)) satisfies VenueLink[];
  const details = detailsDoc.exists ? (detailsDoc.data() as VenueDetails) : null;
  return { details, dayNotes, advances, contacts, links };
}
