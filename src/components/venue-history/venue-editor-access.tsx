"use client";

import { type Auth, sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { CopyIcon, MailIcon, Trash2Icon, UserPlusIcon } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAdmin } from "@/hooks/use-admin";
import { auth } from "@/lib/firebase";

/**
 * Set-password email that returns to /venues. If this site's domain isn't in
 * Firebase Auth's authorized domains, send it without the return link.
 */
async function sendSetPasswordEmail(firebaseAuth: Auth, email: string) {
  try {
    await sendPasswordResetEmail(firebaseAuth, email, { url: `${window.location.origin}/venues` });
  } catch (error) {
    if ((error as { code?: string }).code !== "auth/unauthorized-continue-uri") throw error;
    await sendPasswordResetEmail(firebaseAuth, email);
  }
}

export type VenueEditorState = { email: string; role: "master" | "editor" } | null;

export async function venueRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  if (!auth?.currentUser) throw new Error("Sign in to edit venues.");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${await auth.currentUser.getIdToken()}`);
  if (typeof init.body === "string") headers.set("Content-Type", "application/json");
  const response = await fetch(url, { ...init, headers, cache: "no-store" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error ?? "The request failed. Try again.");
  return payload as T;
}

/** The signed-in user's venue-editing role, checked with the server. */
export function useVenueEditor() {
  const admin = useAdmin();
  const [editor, setEditor] = useState<VenueEditorState>(null);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const uid = admin.user?.uid ?? null;

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    venueRequest<{ email: string; role: "master" | "editor" }>("/api/venue-history/me")
      .then((result) => !cancelled && setEditor(result))
      .catch(() => !cancelled && setEditor(null))
      .finally(() => !cancelled && setCheckedFor(uid));
    return () => {
      cancelled = true;
    };
  }, [uid]);

  return {
    user: admin.user,
    loading: admin.loading || (Boolean(uid) && checkedFor !== uid),
    editor: uid ? editor : null,
    signOut: admin.signOut,
  };
}

export function VenueSignInDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!auth) return;
    setBusy(true);
    setMessage(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword("");
      onOpenChange(false);
    } catch {
      setMessage("That email and password didn't work. If you were just invited, use “Set my password” first.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReset() {
    if (!auth || !email.trim()) {
      setMessage("Enter your email first.");
      return;
    }
    setBusy(true);
    try {
      await sendSetPasswordEmail(auth, email.trim());
      setMessage("If that email has access, a set-password link is on its way. Check your inbox.");
    } catch {
      setMessage("Couldn't send the email. Check the address and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sign in to edit</DialogTitle>
          <DialogDescription>Venue editors can add venues and dates and fix locations.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-email`}>Email</FieldLabel>
              <Input id={`${id}-email`} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-password`}>Password</FieldLabel>
              <Input id={`${id}-password`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              {message && <FieldDescription role="status">{message}</FieldDescription>}
            </Field>
          </FieldGroup>
          <div className="flex flex-wrap justify-between gap-2">
            <Button type="button" variant="ghost" onClick={sendReset} disabled={busy}>Set my password</Button>
            <Button type="submit" disabled={busy || !email.trim() || !password}>{busy ? "Signing in…" : "Sign in"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type EditorRow = { email: string; addedBy: string; addedAt: string };
type Invite = { email: string; created: boolean; link: string };

export function VenueEditorsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const id = useId();
  const [editors, setEditors] = useState<EditorRow[] | null>(null);
  const [email, setEmail] = useState("");
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    venueRequest<{ editors: EditorRow[] }>("/api/venue-history/editors")
      .then((result) => setEditors(result.editors))
      .catch((error: Error) => toast.error(error.message));
  }, []);
  useEffect(() => {
    if (open) load();
  }, [open, load]);

  async function add(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await venueRequest<{ invite: Invite; editors: EditorRow[] }>("/api/venue-history/editors", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setEditors(result.editors);
      setInvite(result.invite);
      setEmail("");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(target: string) {
    if (!window.confirm(`Remove ${target} as a venue editor? They'll keep their sign-in but can't edit venues.`)) return;
    try {
      const result = await venueRequest<{ editors: EditorRow[] }>(`/api/venue-history/editors?email=${encodeURIComponent(target)}`, {
        method: "DELETE",
      });
      setEditors(result.editors);
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  async function emailReset(target: string) {
    if (!auth) return;
    try {
      await sendSetPasswordEmail(auth, target);
      toast.success(`Sent a set-password email to ${target}.`);
    } catch {
      toast.error("Couldn't send the email.");
    }
  }

  const inviteText = invite
    ? `You've been added as an editor on The Swell's venue map.\n\n1. Set your password: ${invite.link}\n   (this link expires in about an hour; if it does, use “Set my password” on the sign-in screen)\n2. Open ${window.location.origin}/venues, enter the venue password, then choose “Sign in to edit”.`
    : "";

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) setInvite(null); onOpenChange(next); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Venue editors</DialogTitle>
          <DialogDescription>
            Editors can add and change venues and dates. Master admins (the site admins) can also manage this list.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={add} className="flex items-end gap-2">
          <Field className="flex-1">
            <FieldLabel htmlFor={`${id}-invite`}>Add an editor</FieldLabel>
            <Input id={`${id}-invite`} type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Button type="submit" disabled={busy || !email.trim()}>
            <UserPlusIcon data-icon="inline-start" />
            {busy ? "Adding…" : "Add"}
          </Button>
        </form>

        {invite && (
          <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
            <p>
              <strong>{invite.email}</strong> can now edit venues
              {invite.created ? ". A sign-in account was created for them." : " with their existing sign-in."} Send them a
              link to set their password:
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(inviteText); toast.success("Invite copied. Paste it into a text or email."); }}>
                <CopyIcon data-icon="inline-start" /> Copy invite
              </Button>
              <Button size="sm" variant="outline" onClick={() => void emailReset(invite.email)}>
                <MailIcon data-icon="inline-start" /> Email them a set-password link
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-col divide-y rounded-lg border">
          {editors === null && <p className="p-3 text-sm text-muted-foreground">Loading…</p>}
          {editors?.length === 0 && <p className="p-3 text-sm text-muted-foreground">No editors yet. Master admins can always edit.</p>}
          {editors?.map((editor) => (
            <div key={editor.email} className="flex items-center gap-2 p-2 pl-3 text-sm">
              <span className="min-w-0 flex-1 truncate">{editor.email}</span>
              <Button size="icon-sm" variant="ghost" aria-label={`Email ${editor.email} a set-password link`} onClick={() => void emailReset(editor.email)}>
                <MailIcon />
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label={`Remove ${editor.email}`} onClick={() => void remove(editor.email)}>
                <Trash2Icon />
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
