"use client";

import { MapPinIcon, SearchIcon } from "lucide-react";
import { type FormEvent, useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { venueRequest } from "@/components/venue-history/venue-editor-access";
import {
  countryName,
  locationPrecisionLabels,
  locationPrecisions,
  placeLabel,
  regionName,
  showTypeLabels,
  showTypes,
  type LocationPrecision,
  type ShowType,
  type Venue,
  type VenueAct,
  type VenueEditRequest,
  type VenueFields,
  type VenueHistoryPatch,
  type VenueShow,
} from "@/lib/venue-history/domain";

export const selectClass =
  "h-8 w-full rounded-lg border border-input bg-background px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

export async function sendEdit(request: VenueEditRequest) {
  return venueRequest<VenueHistoryPatch>("/api/venue-history", { method: "POST", body: JSON.stringify(request) });
}

type GeocodeHit = { label: string; lat: number; lng: number; kind: string };

const emptyVenue: VenueFields = {
  name: "",
  formerNames: [],
  city: "",
  region: "",
  country: "US",
  lat: null,
  lng: null,
  precision: "none",
  locationSource: "none",
  notes: "",
};

export function VenueFormDialog({
  open,
  onOpenChange,
  venue,
  pickedPoint,
  onRequestPick,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venue: Venue | null; // null = new venue
  pickedPoint: { lat: number; lng: number } | null;
  onRequestPick: (draft: VenueFields) => void;
  onSaved: (patch: VenueHistoryPatch) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {open && (
          <VenueForm
            key={venue?.id ?? "new"}
            venue={venue}
            pickedPoint={pickedPoint}
            onRequestPick={onRequestPick}
            onSaved={(patch) => {
              onSaved(patch);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

let draftMemory: VenueFields | null = null;

function VenueForm({
  venue,
  pickedPoint,
  onRequestPick,
  onSaved,
}: {
  venue: Venue | null;
  pickedPoint: { lat: number; lng: number } | null;
  onRequestPick: (draft: VenueFields) => void;
  onSaved: (patch: VenueHistoryPatch) => void;
}) {
  const id = useId();
  const [fields, setFields] = useState<VenueFields>(() => {
    const base = draftMemory ?? (venue ? { ...venue } : emptyVenue);
    draftMemory = null;
    return pickedPoint ? { ...base, ...pickedPoint, precision: "exact", locationSource: "manual" } : base;
  });
  const [formerNames, setFormerNames] = useState(fields.formerNames.join("\n"));
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<GeocodeHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof VenueFields>(key: K, value: VenueFields[K]) => setFields((f) => ({ ...f, [key]: value }));

  async function lookup() {
    const q =
      search.trim() ||
      [fields.name, fields.city, regionName(fields.region, fields.country), countryName(fields.country)].filter(Boolean).join(", ");
    setBusy(true);
    try {
      const result = await venueRequest<{ hits: GeocodeHit[] }>(`/api/venue-history/geocode?q=${encodeURIComponent(q)}`);
      setHits(result.hits);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const payload: VenueFields = {
      ...fields,
      formerNames: formerNames.split("\n").map((n) => n.trim()).filter(Boolean),
      precision: fields.lat === null || fields.lng === null ? "none" : fields.precision === "none" ? "approximate" : fields.precision,
    };
    setBusy(true);
    try {
      onSaved(await sendEdit(venue ? { action: "updateVenue", id: venue.id, venue: payload } : { action: "createVenue", venue: payload }));
      toast.success(venue ? "Venue saved." : "Venue added.");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const coordinate = (value: string) => (value.trim() === "" || Number.isNaN(Number(value)) ? null : Number(value));

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{venue ? "Edit venue" : "Add a venue"}</DialogTitle>
        <DialogDescription>{venue ? placeLabel(venue) : "Add the venue, then add its dates."}</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`${id}-name`}>Venue name</FieldLabel>
          <Input id={`${id}-name`} value={fields.name} onChange={(e) => set("name", e.target.value)} required />
        </Field>
        <div className="grid grid-cols-[1fr_6rem_7rem] gap-2">
          <Field>
            <FieldLabel htmlFor={`${id}-city`}>City</FieldLabel>
            <Input id={`${id}-city`} value={fields.city} onChange={(e) => set("city", e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-region`}>State</FieldLabel>
            <Input id={`${id}-region`} value={fields.region} onChange={(e) => set("region", e.target.value.toUpperCase().length <= 3 ? e.target.value.toUpperCase() : e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-country`}>Country</FieldLabel>
            <Input id={`${id}-country`} value={fields.country} onChange={(e) => set("country", e.target.value)} required />
          </Field>
        </div>
        <FieldDescription className="-mt-2">Use the two-letter state code. Country: US, CA (Canada), UK, or the country name.</FieldDescription>

        <Field>
          <FieldLabel htmlFor={`${id}-search`}>Location</FieldLabel>
          <div className="flex gap-2">
            <Input
              id={`${id}-search`}
              placeholder="Search an address or place (blank = name and city)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void lookup(); } }}
            />
            <Button type="button" variant="outline" onClick={() => void lookup()} disabled={busy}>
              <SearchIcon data-icon="inline-start" /> Find
            </Button>
          </div>
          {hits && (
            <div className="flex max-h-48 flex-col overflow-y-auto rounded-lg border text-sm">
              {hits.length === 0 && <p className="p-2 text-muted-foreground">No matches. Try an address, or place it on the map.</p>}
              {hits.map((hit) => (
                <button
                  type="button"
                  key={`${hit.lat},${hit.lng}`}
                  className="border-b p-2 text-left last:border-b-0 hover:bg-muted"
                  onClick={() => {
                    setFields((f) => ({ ...f, lat: hit.lat, lng: hit.lng, precision: "exact", locationSource: "osm" }));
                    setHits(null);
                  }}
                >
                  {hit.label}
                </button>
              ))}
            </div>
          )}
        </Field>
        <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <Field>
            <FieldLabel htmlFor={`${id}-lat`}>Latitude</FieldLabel>
            <Input id={`${id}-lat`} inputMode="decimal" value={fields.lat ?? ""} onChange={(e) => setFields((f) => ({ ...f, lat: coordinate(e.target.value), locationSource: "manual" }))} />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-lng`}>Longitude</FieldLabel>
            <Input id={`${id}-lng`} inputMode="decimal" value={fields.lng ?? ""} onChange={(e) => setFields((f) => ({ ...f, lng: coordinate(e.target.value), locationSource: "manual" }))} />
          </Field>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              draftMemory = { ...fields, formerNames: formerNames.split("\n").map((n) => n.trim()).filter(Boolean) };
              onRequestPick(draftMemory);
            }}
          >
            <MapPinIcon data-icon="inline-start" /> Pick on map
          </Button>
        </div>
        <Field>
          <FieldLabel htmlFor={`${id}-precision`}>How sure is this location?</FieldLabel>
          <select id={`${id}-precision`} className={selectClass} value={fields.precision} onChange={(e) => set("precision", e.target.value as LocationPrecision)}>
            {locationPrecisions.map((p) => <option key={p} value={p}>{locationPrecisionLabels[p]}</option>)}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-former`}>Former or other names</FieldLabel>
          <Textarea id={`${id}-former`} rows={2} value={formerNames} onChange={(e) => setFormerNames(e.target.value)} placeholder="One per line" />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-notes`}>Notes</FieldLabel>
          <Textarea id={`${id}-notes`} rows={3} value={fields.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Capacity, promoter, contact leads…" />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : venue ? "Save venue" : "Add venue"}</Button>
      </DialogFooter>
    </form>
  );
}

export function ShowFormDialog({
  open,
  onOpenChange,
  venue,
  show,
  acts,
  defaultActId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venue: Venue;
  show: VenueShow | null;
  acts: VenueAct[];
  defaultActId: string;
  onSaved: (patch: VenueHistoryPatch) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <ShowForm
            key={show?.id ?? "new"}
            venue={venue}
            show={show}
            acts={acts}
            defaultActId={defaultActId}
            onSaved={(patch) => {
              onSaved(patch);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ShowForm({
  venue,
  show,
  acts,
  defaultActId,
  onSaved,
}: {
  venue: Venue;
  show: VenueShow | null;
  acts: VenueAct[];
  defaultActId: string;
  onSaved: (patch: VenueHistoryPatch) => void;
}) {
  const id = useId();
  const [actId, setActId] = useState(show?.actId ?? defaultActId);
  const [date, setDate] = useState(show?.date ?? "");
  const [type, setType] = useState<ShowType>(show?.type ?? "public");
  const [notes, setNotes] = useState(show?.notes ?? "");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const fields = { venueId: venue.id, actId, date, type, notes };
    try {
      onSaved(await sendEdit(show ? { action: "updateShow", id: show.id, show: fields } : { action: "createShow", show: fields }));
      toast.success(show ? "Date saved." : "Date added.");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{show ? "Edit date" : "Add a date"}</DialogTitle>
        <DialogDescription>{venue.name} · {placeLabel(venue)}</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`${id}-act`}>Act</FieldLabel>
          <select id={`${id}-act`} className={selectClass} value={actId} onChange={(e) => setActId(e.target.value)}>
            {acts.map((act) => <option key={act.id} value={act.id}>{act.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field>
            <FieldLabel htmlFor={`${id}-date`}>Date</FieldLabel>
            <Input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-type`}>Type</FieldLabel>
            <select id={`${id}-type`} className={selectClass} value={type} onChange={(e) => setType(e.target.value as ShowType)}>
              {showTypes.map((t) => <option key={t} value={t}>{showTypeLabels[t]}</option>)}
            </select>
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor={`${id}-notes`}>Notes</FieldLabel>
          <Input id={`${id}-notes`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="2 shows, with symphony, promoter…" />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="submit" disabled={busy || !date}>{busy ? "Saving…" : show ? "Save date" : "Add date"}</Button>
      </DialogFooter>
    </form>
  );
}

export function MergeVenueDialog({
  open,
  onOpenChange,
  venue,
  venues,
  showCount,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venue: Venue;
  venues: Venue[];
  showCount: number;
  onSaved: (patch: VenueHistoryPatch, intoId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<Venue | null>(null);
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const near = venues.filter((v) => v.id !== venue.id);
    const scored = q
      ? near.filter((v) => `${v.name} ${v.formerNames.join(" ")} ${v.city} ${v.region}`.toLowerCase().includes(q))
      : near.filter((v) => v.city === venue.city && v.region === venue.region);
    return scored.slice(0, 30);
  }, [query, venues, venue]);

  async function merge() {
    if (!target) return;
    setBusy(true);
    try {
      onSaved(await sendEdit({ action: "mergeVenues", fromId: venue.id, intoId: target.id }), target.id);
      toast.success("Venues merged.");
      onOpenChange(false);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) { setTarget(null); setQuery(""); } onOpenChange(next); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Merge “{venue.name}” into…</DialogTitle>
          <DialogDescription>
            For duplicates and renamed venues. Its {showCount} {showCount === 1 ? "date moves" : "dates move"} to the venue you
            pick, and its name is kept there as a former name.
          </DialogDescription>
        </DialogHeader>
        <Input autoFocus placeholder="Search venues (blank = same city)" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="flex max-h-64 flex-col overflow-y-auto rounded-lg border text-sm">
          {options.length === 0 && <p className="p-2 text-muted-foreground">No matching venues.</p>}
          {options.map((v) => (
            <button
              type="button"
              key={v.id}
              aria-pressed={target?.id === v.id}
              className="border-b p-2 text-left last:border-b-0 hover:bg-muted aria-pressed:bg-primary/10"
              onClick={() => setTarget(v)}
            >
              <span className="font-medium">{v.name}</span>
              <span className="block text-muted-foreground">{placeLabel(v)}</span>
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button onClick={() => void merge()} disabled={!target || busy}>
            {busy ? "Merging…" : target ? `Merge into ${target.name}` : "Pick a venue"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ActDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (patch: VenueHistoryPatch) => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      onSaved(await sendEdit({ action: "createAct", name }));
      toast.success(`Added ${name}.`);
      setName("");
      onOpenChange(false);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Add an act</DialogTitle>
            <DialogDescription>Track another act&apos;s dates, like another Beach Boys tribute.</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor={`${id}-name`}>Act name</FieldLabel>
            <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={busy || !name.trim()}>{busy ? "Adding…" : "Add act"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
