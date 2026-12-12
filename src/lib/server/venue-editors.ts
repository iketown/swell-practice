import { randomBytes } from "node:crypto";

import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";

import { ServerRouteError } from "@/lib/server/admin-auth";
import { getServerAuth, getServerFirestore } from "@/lib/server/firebase-admin";

// Who can edit venue history:
//  - master admins: the site's NEXT_PUBLIC_ADMIN_EMAILS. They can also invite
//    and remove editors.
//  - venue editors: emails in venueEditors/{email}, added by a master admin.
//    They can edit venues and dates, nothing else on the site.

export type VenueEditorRole = "master" | "editor";
export type VenueEditor = { email: string; addedBy: string; addedAt: string };

const editors = () => getServerFirestore().collection("venueEditors");

function masterEmails() {
  return (process.env.NEXT_PUBLIC_ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

async function emailFromRequest(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new ServerRouteError("Sign in to edit venues.", 401);
  try {
    const decoded = await getServerAuth().verifyIdToken(token);
    const email = decoded.email?.toLowerCase();
    if (!email) throw new Error("no email");
    return email;
  } catch {
    throw new ServerRouteError("Your sign-in has expired. Sign in again.", 401);
  }
}

export async function venueEditorRole(email: string): Promise<VenueEditorRole | null> {
  if (masterEmails().includes(email)) return "master";
  const doc = await editors().doc(email).get();
  return doc.exists ? "editor" : null;
}

export async function requireVenueEditor(request: Request) {
  const email = await emailFromRequest(request);
  const role = await venueEditorRole(email);
  if (!role) throw new ServerRouteError("This account can't edit venues. Ask Ike to add you.", 403);
  return { email, role };
}

export async function requireVenueMaster(request: Request) {
  const editor = await requireVenueEditor(request);
  if (editor.role !== "master") throw new ServerRouteError("Only master admins can manage editors.", 403);
  return editor;
}

export async function listVenueEditors(): Promise<VenueEditor[]> {
  const snap = await editors().get();
  return snap.docs
    .map((doc) => {
      const data = doc.data();
      return {
        email: doc.id,
        addedBy: String(data.addedBy ?? ""),
        addedAt: data.addedAt?.toDate?.().toISOString?.() ?? "",
      };
    })
    .sort((a, b) => a.email.localeCompare(b.email));
}

export const inviteSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email.") });

/**
 * Adds an editor and returns a one-time "set your password" link that the
 * master admin sends them. Creates their sign-in account if they don't have
 * one; existing accounts keep their password and just gain access.
 */
export async function inviteVenueEditor(email: string, addedBy: string, continueUrl: string) {
  const auth = getServerAuth();
  let created = false;
  try {
    await auth.getUserByEmail(email);
  } catch (error) {
    if ((error as { code?: string }).code !== "auth/user-not-found") throw error;
    await auth.createUser({ email, password: randomBytes(24).toString("base64url"), emailVerified: false });
    created = true;
  }
  await editors().doc(email).set({ addedBy, addedAt: FieldValue.serverTimestamp() });
  let link: string;
  try {
    link = await auth.generatePasswordResetLink(email, { url: continueUrl });
  } catch (error) {
    // The site's domain isn't in Firebase Auth's authorized domains: the link
    // still works without the "continue" button back to /venues.
    if ((error as { code?: string }).code !== "auth/unauthorized-continue-uri") throw error;
    console.warn(`Add ${new URL(continueUrl).hostname} to Firebase Auth authorized domains for a link back to /venues.`);
    link = await auth.generatePasswordResetLink(email);
  }
  return { email, created, link };
}

export async function removeVenueEditor(email: string) {
  await editors().doc(email).delete();
}
