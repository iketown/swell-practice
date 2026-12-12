"use client";

import { FileTextIcon, MailIcon, PhoneIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { formatShowDate, groupVenueContacts, type VenueContact, type VenuePrivate } from "@/lib/venue-history/domain";

import { venueRequest } from "./venue-editor-access";

const heading = "mb-1 text-sm font-medium tracking-wide text-muted-foreground uppercase";

// One request per venue, shared by the promoter block and the rest of the panel.
const cache = new Map<string, Promise<VenuePrivate>>();
function loadVenuePrivate(venueId: string) {
  let request = cache.get(venueId);
  if (!request) {
    request = venueRequest<VenuePrivate>(`/api/venue-history/private?venueId=${encodeURIComponent(venueId)}`);
    request.catch(() => cache.delete(venueId));
    cache.set(venueId, request);
  }
  return request;
}

function useVenuePrivate(venueId: string) {
  const [state, setState] = useState<{ venueId: string; data?: VenuePrivate; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    loadVenuePrivate(venueId)
      .then((data) => live && setState({ venueId, data }))
      .catch((error: Error) => live && setState({ venueId, error: error.message }));
    return () => {
      live = false;
    };
  }, [venueId]);
  return state && state.venueId === venueId ? state : null;
}

/** The promoter for this venue: shown first, above the dates. Editors only. */
export function VenuePromoterPanel({ venueId }: { venueId: string }) {
  const state = useVenuePrivate(venueId);
  if (!state) return <Skeleton className="h-16 w-full" />;
  if (state.error) return <p className="text-sm text-destructive">{state.error}</p>;
  const { promoters } = groupVenueContacts(state.data!.contacts);
  return (
    <section>
      <h3 className={heading}>Promoter</h3>
      {promoters.length ? (
        <ul className="divide-y rounded-lg border border-primary/40 bg-primary/5">
          {promoters.map((c) => (
            <ContactCard key={c.id} contact={c} showDates />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No promoter on file for this venue.</p>
      )}
    </section>
  );
}

/** Venue numbers, contacts by date, advances, notes, documents and profile. Editors only. */
export function VenuePrivatePanel({ venueId }: { venueId: string }) {
  const state = useVenuePrivate(venueId);
  if (!state) return <Skeleton className="h-24 w-full" />;
  if (state.error) return null; // the promoter block already shows the error
  const { details, dayNotes, advances, contacts, links } = state.data!;
  if (!details && !dayNotes.length && !advances.length && !contacts.length && !links.length) return null;
  const grouped = groupVenueContacts(contacts);

  return (
    <div className="flex flex-col gap-4">
      {grouped.venue.length > 0 && (
        <section>
          <h3 className={heading}>Venue numbers</h3>
          <ul className="divide-y rounded-lg border">
            {grouped.venue.map((c) => (
              <ContactCard key={c.id} contact={c} />
            ))}
          </ul>
        </section>
      )}

      {grouped.byDate.length > 0 && (
        <section>
          <h3 className={heading}>Contacts by date</h3>
          <div className="flex flex-col gap-1.5">
            {grouped.byDate.map(({ date, contacts: list }) => (
              <details key={date} className="rounded-lg border">
                <summary className="cursor-pointer px-3 py-2 text-sm">
                  <span className="font-medium tabular-nums">{formatShowDate(date)}</span>
                  <span className="text-muted-foreground"> · {list.length} {list.length === 1 ? "contact" : "contacts"}</span>
                </summary>
                <ul className="divide-y border-t">
                  {list.map((c) => (
                    <ContactCard key={c.id} contact={c} />
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>
      )}

      {links.length > 0 && (
        <section>
          <h3 className={heading}>Documents</h3>
          <ul className="divide-y rounded-lg border">
            {links.map((link) => (
              <li key={link.id} className="flex items-start gap-2 px-3 py-2 text-sm">
                <FileTextIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <a href={link.url} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2 break-words">
                    {link.label || link.url}
                  </a>
                  <span className="block text-xs text-muted-foreground">
                    {link.date ? formatShowDate(link.date) : ""}
                    {link.date && link.source ? " · " : ""}
                    {link.source}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {advances.length > 0 && (
        <section>
          <h3 className={heading}>Production advances</h3>
          <div className="flex flex-col gap-2">
            {advances.map((a) => (
              <details key={a.id} className="rounded-lg border px-3 py-2 text-sm" open={advances.length === 1}>
                <summary className="cursor-pointer font-medium">
                  <span className="tabular-nums">{formatShowDate(a.date)}</span>
                  {(a.header.event || a.header.client) && (
                    <span className="font-normal text-muted-foreground"> · {[a.header.event, a.header.client].filter(Boolean).join(" · ")}</span>
                  )}
                </summary>
                {a.schedule.length > 0 && (
                  <dl className="mt-2 grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-0.5 text-xs">
                    {a.schedule.map((item, i) => (
                      <div key={i} className="contents">
                        <dt className="text-muted-foreground">{item.label}</dt>
                        <dd>{item.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {a.sections.map((section) => (
                  <div key={section.title} className="mt-2">
                    <p className="text-xs font-medium">
                      {section.title}
                      {section.name && <span className="font-normal text-muted-foreground"> · {section.name}</span>}
                    </p>
                    {section.fields.length > 0 && (
                      <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-0.5 text-xs">
                        {section.fields.map((f, i) => (
                          <div key={i} className="contents">
                            <dt className="text-muted-foreground">{f.label}</dt>
                            <dd className="break-words whitespace-pre-line">{f.value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                ))}
                <p className="mt-2 text-xs text-muted-foreground">
                  {a.sourceLabel}, tab “{a.sourceTab}”
                  {a.archiveUrl && (
                    <>
                      {" · "}
                      <a href={a.archiveUrl} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
                        Archive copy
                      </a>
                    </>
                  )}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}

      {dayNotes.length > 0 && (
        <section>
          <h3 className={heading}>Show notes</h3>
          <ul className="divide-y rounded-lg border">
            {dayNotes.map((note) => (
              <li key={note.id} className="flex flex-col gap-0.5 px-3 py-2 text-sm">
                <span className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground tabular-nums">{formatShowDate(note.date)}</span>
                  {note.dayType && ` · ${note.dayType}`}
                </span>
                <span className="whitespace-pre-line break-words">{note.text.replace(/https?:\/\/\S+/g, "(link above)")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {details && (
        <section>
          <h3 className={heading}>Venue profile</h3>
          <div className="flex flex-col gap-1 rounded-lg border px-3 py-2 text-sm">
            {details.address && <p>{details.address}</p>}
            <p className="flex flex-wrap gap-x-3 text-muted-foreground">
              {details.capacity && <span>Capacity {details.capacity}</span>}
              {details.venueType && <span>{details.venueType}</span>}
              {details.website && (
                <a href={details.website} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
                  Website
                </a>
              )}
              {details.emails.map((email) => (
                <a key={email} href={`mailto:${email}`} className="break-all hover:text-foreground">
                  {email}
                </a>
              ))}
            </p>
            {details.sections.map((section) => (
              <details key={section.title} className="group">
                <summary className="cursor-pointer py-1 font-medium">{section.title}</summary>
                <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-3 gap-y-1 pb-2 text-xs">
                  {section.fields.map((f) => (
                    <div key={f.label} className="contents">
                      <dt className="text-muted-foreground">{f.label}</dt>
                      <dd className="whitespace-pre-line break-words">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
            <p className="text-xs text-muted-foreground">
              From {details.source}
              {details.sourceDate && `, ${formatShowDate(details.sourceDate)}`}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

const kindLabel = (kind: VenueContact["kind"]) => kind[0].toUpperCase() + kind.slice(1);

function ContactCard({ contact: c, showDates = false }: { contact: VenueContact; showDates?: boolean }) {
  const dates = c.dates.length ? c.dates : c.lastSeen ? [c.lastSeen] : [];
  return (
    <li className="flex flex-col gap-0.5 px-3 py-2 text-sm">
      <span>
        <span className="font-medium">{c.name || c.company || c.title || "Contact"}</span>
        {c.name && c.title && <span className="text-muted-foreground"> · {c.title}</span>}
        {c.company && c.company !== (c.name || c.company) && <span className="text-muted-foreground"> · {c.company}</span>}
        {!c.name && c.company && c.title && <span className="text-muted-foreground"> · {c.title}</span>}
      </span>
      <span className="flex flex-wrap gap-x-3 text-muted-foreground">
        {c.phone && (
          <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 hover:text-foreground">
            <PhoneIcon className="size-3" aria-hidden /> {c.phone}
          </a>
        )}
        {c.email && (
          <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 break-all hover:text-foreground">
            <MailIcon className="size-3" aria-hidden /> {c.email}
          </a>
        )}
      </span>
      {c.notes && <span className="text-xs whitespace-pre-line text-muted-foreground">{c.notes}</span>}
      {c.kind !== "venue" && c.kind !== "promoter" && <span className="text-xs text-muted-foreground">{kindLabel(c.kind)}</span>}
      {showDates && dates.length > 0 && (
        <span className="text-xs text-muted-foreground">
          {dates.length === 1 ? formatShowDate(dates[0]) : `${dates.length} dates, latest ${formatShowDate(dates[0])}`}
        </span>
      )}
    </li>
  );
}
