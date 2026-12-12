"use client";

import {
  ArrowLeftIcon,
  CalendarPlusIcon,
  CombineIcon,
  LogInIcon,
  LogOutIcon,
  MapPinIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useVenueEditor,
  VenueEditorsDialog,
  VenueSignInDialog,
} from "@/components/venue-history/venue-editor-access";
import {
  ActDialog,
  MergeVenueDialog,
  selectClass,
  sendEdit,
  ShowFormDialog,
  VenueFormDialog,
} from "@/components/venue-history/venue-forms";
import { VenuePrivatePanel, VenuePromoterPanel } from "@/components/venue-history/venue-private-panel";
import { cn } from "@/lib/utils";
import {
  applyPatch,
  buildVenueRows,
  formatShowDate,
  locationPrecisionLabels,
  placeLabel,
  showTypeLabels,
  showTypes,
  sortVenueRows,
  yearsSince,
  type ShowType,
  type Venue,
  type VenueFields,
  type VenueHistoryPatch,
  type VenueHistorySnapshot,
  type VenueRow,
  type VenueShow,
  type VenueSort,
} from "@/lib/venue-history/domain";

const VenueMap = dynamic(() => import("@/components/venue-history/venue-map").then((m) => m.VenueMap), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-muted/50" />,
});

const typeDot: Record<ShowType, string> = {
  public: "bg-[#1B6B7A]",
  private: "bg-[#FF7350]",
};

const examples = ["Ohio", "California", "Pacific Northwest", "Texas, Oklahoma", "UK", "casino"];

type PickTarget = { venue: Venue | null; draft: VenueFields | null };

export function VenueHistoryClient({ initial, mapboxToken }: { initial: VenueHistorySnapshot; mapboxToken: string }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [actIds, setActIds] = useState<string[]>([]);
  const [types, setTypes] = useState<ShowType[]>(["public"]);
  const [fromYear, setFromYear] = useState("");
  const [toYear, setToYear] = useState("");
  const [sort, setSort] = useState<VenueSort>("lastPlayed");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const access = useVenueEditor();
  const canEdit = Boolean(access.editor);
  const [signInOpen, setSignInOpen] = useState(false);
  const [editorsOpen, setEditorsOpen] = useState(false);
  const [actOpen, setActOpen] = useState(false);
  const [venueForm, setVenueForm] = useState<{ venue: Venue | null; point: { lat: number; lng: number } | null } | null>(null);
  const [showForm, setShowForm] = useState<{ show: VenueShow | null } | null>(null);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [picking, setPicking] = useState<PickTarget | null>(null);

  const years = useMemo(() => {
    const all = snapshot.shows.map((s) => Number(s.date.slice(0, 4)));
    return { min: Math.min(...all, new Date().getFullYear()), max: Math.max(...all, new Date().getFullYear()) };
  }, [snapshot.shows]);

  const filters = useMemo(
    () => ({
      query: deferredQuery,
      actIds,
      types,
      fromYear: fromYear ? Number(fromYear) : null,
      toYear: toYear ? Number(toYear) : null,
      includeWithoutShows: true,
    }),
    [deferredQuery, actIds, types, fromYear, toYear],
  );
  const rows = useMemo(() => sortVenueRows(buildVenueRows(snapshot, filters), sort), [snapshot, filters, sort]);
  // With no search, stay on the default US view; a search zooms to its results.
  const fitKey = filters.query.trim() ? JSON.stringify(filters) : "default";
  const totalShows = rows.reduce((sum, row) => sum + row.shows.length, 0);
  const unmapped = rows.filter((row) => row.venue.lat === null).length;

  const selected = rows.find((row) => row.venue.id === selectedId) ?? null;
  const selectedAllShows = useMemo(
    () => snapshot.shows.filter((s) => s.venueId === selectedId).sort((a, b) => b.date.localeCompare(a.date)),
    [snapshot.shows, selectedId],
  );
  const actName = useMemo(() => new Map(snapshot.acts.map((a) => [a.id, a.name])), [snapshot.acts]);

  function apply(patch: VenueHistoryPatch) {
    setSnapshot((current) => applyPatch(current, patch));
    if (patch.venues?.length === 1 && !snapshot.venues.some((v) => v.id === patch.venues![0].id)) {
      setSelectedId(patch.venues[0].id);
    }
  }

  function toggle<T>(list: T[], value: T) {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  async function deleteShow(show: VenueShow) {
    if (!window.confirm(`Delete the ${formatShowDate(show.date)} date?`)) return;
    try {
      apply(await sendEdit({ action: "deleteShow", id: show.id }));
      toast.success("Date deleted.");
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  async function deleteVenue(venue: Venue) {
    if (!window.confirm(`Delete “${venue.name}”? This only works once it has no dates.`)) return;
    try {
      apply(await sendEdit({ action: "deleteVenue", id: venue.id }));
      setSelectedId(null);
      toast.success("Venue deleted.");
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  function startPick(target: PickTarget) {
    setVenueForm(null);
    setPicking(target);
    toast.info("Click the map where the venue is.", { id: "pick" });
  }

  function finishPick(point: { lat: number; lng: number }) {
    const target = picking;
    setPicking(null);
    toast.dismiss("pick");
    if (target) setVenueForm({ venue: target.venue, point });
  }

  return (
    <div className="swell-shell flex h-dvh flex-col overflow-hidden text-foreground">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-baseline gap-3">
          <h1 className="text-lg font-semibold">Venue history</h1>
          <p className="truncate text-sm text-muted-foreground">
            {rows.length.toLocaleString()} {rows.length === 1 ? "venue" : "venues"} · {totalShows.toLocaleString()}{" "}
            {totalShows === 1 ? "date" : "dates"}
            {unmapped ? ` · ${unmapped} not on the map` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <Button size="sm" onClick={() => setVenueForm({ venue: null, point: null })}>
              <PlusIcon data-icon="inline-start" /> Add venue
            </Button>
          )}
          {access.editor?.role === "master" && (
            <Button size="sm" variant="outline" onClick={() => setEditorsOpen(true)}>
              <UsersIcon data-icon="inline-start" /> Editors
            </Button>
          )}
          {access.user ? (
            <Button size="sm" variant="ghost" onClick={() => void access.signOut()} title={access.user.email ?? undefined}>
              <LogOutIcon data-icon="inline-start" /> {canEdit ? "Sign out" : access.loading ? "Checking…" : "Sign out (view only)"}
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setSignInOpen(true)}>
              <LogInIcon data-icon="inline-start" /> Sign in to edit
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-col gap-2 border-b px-4 py-2.5">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search venues"
            placeholder="Search a state, region, city or venue. Separate with commas: Ohio, Indiana"
            className="h-10 pl-8 text-base md:text-base"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedId(null);
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {snapshot.acts.length > 1 && (
            <ChipGroup label="Act">
              {snapshot.acts.map((act) => (
                <Chip key={act.id} pressed={actIds.includes(act.id)} onClick={() => setActIds((l) => toggle(l, act.id))}>
                  {act.name}
                </Chip>
              ))}
              {canEdit && (
                <Button size="icon-xs" variant="ghost" aria-label="Add an act" onClick={() => setActOpen(true)}>
                  <PlusIcon />
                </Button>
              )}
            </ChipGroup>
          )}
          <ChipGroup label="Type">
            {showTypes.map((type) => (
              <Chip key={type} pressed={types.includes(type)} onClick={() => setTypes((l) => toggle(l, type))}>
                <span className={cn("size-2 rounded-full", typeDot[type])} aria-hidden />
                {showTypeLabels[type]}
              </Chip>
            ))}
          </ChipGroup>
          <ChipGroup label="Years">
            <YearSelect label="From year" value={fromYear} onChange={setFromYear} min={years.min} max={years.max} />
            <span className="text-muted-foreground">to</span>
            <YearSelect label="To year" value={toYear} onChange={setToYear} min={years.min} max={years.max} />
          </ChipGroup>
          <ChipGroup label="Sort">
            <select aria-label="Sort venues" className={cn(selectClass, "h-7 w-auto")} value={sort} onChange={(e) => setSort(e.target.value as VenueSort)}>
              <option value="lastPlayed">Last played</option>
              <option value="shows">Most dates</option>
              <option value="name">Venue name</option>
              <option value="place">Place</option>
            </select>
          </ChipGroup>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,45fr)_minmax(0,55fr)] lg:grid-cols-[minmax(360px,420px)_1fr] lg:grid-rows-1">
        <div className="relative order-1 min-h-0 lg:order-2">
          <VenueMap
            token={mapboxToken}
            rows={rows}
            acts={snapshot.acts}
            selectedId={selectedId}
            fitKey={fitKey}
            picking={Boolean(picking)}
            onSelect={setSelectedId}
            onPick={finishPick}
          />
          {picking && (
            <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-sm shadow-md">
              <MapPinIcon className="size-4" /> Click where the venue is
              <Button size="icon-xs" variant="ghost" aria-label="Cancel picking" onClick={() => { setPicking(null); toast.dismiss("pick"); }}>
                <XIcon />
              </Button>
            </div>
          )}
          <Legend />
        </div>

        <aside className="order-2 min-h-0 overflow-y-auto border-t lg:order-1 lg:border-t-0 lg:border-r">
          {selected ? (
            <VenueDetail
              row={selected}
              allShows={selectedAllShows}
              actName={actName}
              canEdit={canEdit}
              onBack={() => setSelectedId(null)}
              onEdit={() => setVenueForm({ venue: selected.venue, point: null })}
              onMovePin={() => startPick({ venue: selected.venue, draft: null })}
              onAddShow={() => setShowForm({ show: null })}
              onEditShow={(show) => setShowForm({ show })}
              onDeleteShow={(show) => void deleteShow(show)}
              onMerge={() => setMergeOpen(true)}
              onDelete={() => void deleteVenue(selected.venue)}
            />
          ) : (
            <VenueList rows={rows} query={query} onSelect={setSelectedId} onExample={setQuery} />
          )}
        </aside>
      </div>

      <VenueSignInDialog open={signInOpen} onOpenChange={setSignInOpen} />
      {access.editor?.role === "master" && <VenueEditorsDialog open={editorsOpen} onOpenChange={setEditorsOpen} />}
      {canEdit && (
        <>
          <ActDialog open={actOpen} onOpenChange={setActOpen} onSaved={apply} />
          <VenueFormDialog
            open={Boolean(venueForm)}
            onOpenChange={(open) => !open && setVenueForm(null)}
            venue={venueForm?.venue ?? null}
            pickedPoint={venueForm?.point ?? null}
            onRequestPick={(draft) => startPick({ venue: venueForm?.venue ?? null, draft })}
            onSaved={apply}
          />
          {selected && (
            <>
              <ShowFormDialog
                open={Boolean(showForm)}
                onOpenChange={(open) => !open && setShowForm(null)}
                venue={selected.venue}
                show={showForm?.show ?? null}
                acts={snapshot.acts}
                defaultActId={actIds[0] ?? snapshot.acts[0]?.id ?? "beach-boys"}
                onSaved={apply}
              />
              <MergeVenueDialog
                open={mergeOpen}
                onOpenChange={setMergeOpen}
                venue={selected.venue}
                venues={snapshot.venues}
                showCount={selectedAllShows.length}
                onSaved={(patch, intoId) => {
                  apply(patch);
                  setSelectedId(intoId);
                }}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}

function ChipGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
      {children}
    </div>
  );
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-sm transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-foreground"
    >
      {children}
    </button>
  );
}

function YearSelect({ label, value, onChange, min, max }: { label: string; value: string; onChange: (v: string) => void; min: number; max: number }) {
  const options = [];
  for (let y = max; y >= min; y--) options.push(y);
  return (
    <select aria-label={label} className={cn(selectClass, "h-7 w-auto")} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Any</option>
      {options.map((y) => <option key={y} value={y}>{y}</option>)}
    </select>
  );
}

function Legend() {
  return (
    <div className="pointer-events-none absolute bottom-8 left-2 flex flex-col gap-1 rounded-md bg-background/90 px-2 py-1.5 text-xs shadow-sm">
      {showTypes.map((type) => (
        <span key={type} className="flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-full", typeDot[type])} aria-hidden /> {showTypeLabels[type]}
        </span>
      ))}
      <span className="text-muted-foreground">Faint outline = approximate spot</span>
    </div>
  );
}

function lastPlayedLabel(row: VenueRow) {
  if (!row.lastPlayed) return "No dates yet";
  const years = yearsSince(row.lastPlayed);
  const ago = years < 0 ? "upcoming" : years < 1 ? `${Math.max(1, Math.round(years * 12))} mo ago` : `${years.toFixed(1)} yrs ago`;
  return `Last ${formatShowDate(row.lastPlayed)} (${ago})`;
}

function VenueList({
  rows,
  query,
  onSelect,
  onExample,
}: {
  rows: VenueRow[];
  query: string;
  onSelect: (id: string) => void;
  onExample: (query: string) => void;
}) {
  const [limit, setLimit] = useState(150);
  if (!rows.length) {
    return (
      <div className="flex flex-col gap-3 p-4 text-sm text-muted-foreground">
        <p>No venues match{query ? ` “${query}”` : ""} with these filters.</p>
        <div className="flex flex-wrap gap-1.5">
          Try:
          {examples.map((example) => (
            <button key={example} type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => onExample(example)}>
              {example}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <ul className="divide-y">
      {rows.slice(0, limit).map((row) => (
        <li key={row.venue.id}>
          <button type="button" onClick={() => onSelect(row.venue.id)} className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none">
            <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", row.primaryType ? typeDot[row.primaryType] : "bg-muted-foreground/40")} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{row.venue.name}</span>
              <span className="block truncate text-sm text-muted-foreground">{placeLabel(row.venue)}</span>
              <span className="block text-xs text-muted-foreground">
                {row.shows.length} {row.shows.length === 1 ? "date" : "dates"} · {lastPlayedLabel(row)}
                {row.venue.lat === null ? " · not on map" : ""}
              </span>
            </span>
          </button>
        </li>
      ))}
      {rows.length > limit && (
        <li className="p-3 text-center">
          <Button size="sm" variant="outline" onClick={() => setLimit((l) => l + 300)}>
            Show more ({rows.length - limit} left)
          </Button>
        </li>
      )}
    </ul>
  );
}

function VenueDetail({
  row,
  allShows,
  actName,
  canEdit,
  onBack,
  onEdit,
  onMovePin,
  onAddShow,
  onEditShow,
  onDeleteShow,
  onMerge,
  onDelete,
}: {
  row: VenueRow;
  allShows: VenueShow[];
  actName: Map<string, string>;
  canEdit: boolean;
  onBack: () => void;
  onEdit: () => void;
  onMovePin: () => void;
  onAddShow: () => void;
  onEditShow: (show: VenueShow) => void;
  onDeleteShow: (show: VenueShow) => void;
  onMerge: () => void;
  onDelete: () => void;
}) {
  const { venue } = row;
  const hidden = allShows.length - row.shows.length;
  const multiAct = new Set(allShows.map((s) => s.actId)).size > 1;
  return (
    <div className="flex flex-col gap-4 p-4">
      <Button size="sm" variant="ghost" className="self-start" onClick={onBack}>
        <ArrowLeftIcon data-icon="inline-start" /> All results
      </Button>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{venue.name}</h2>
        <p className="text-muted-foreground">{placeLabel(venue)}</p>
        {venue.formerNames.length > 0 && <p className="text-sm text-muted-foreground">Also known as {venue.formerNames.join(", ")}</p>}
        <div className="mt-1 flex flex-wrap gap-1.5">
          <Badge variant={venue.precision === "exact" ? "secondary" : "outline"}>
            {venue.precision === "exact" ? "Exact location" : `Location: ${locationPrecisionLabels[venue.precision].toLowerCase()}`}
          </Badge>
          <Badge variant="outline">{allShows.length} {allShows.length === 1 ? "date" : "dates"}</Badge>
        </div>
        {venue.notes && <p className="mt-2 text-sm whitespace-pre-line">{venue.notes}</p>}
      </div>

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onAddShow}><CalendarPlusIcon data-icon="inline-start" /> Add date</Button>
          <Button size="sm" variant="outline" onClick={onEdit}><PencilIcon data-icon="inline-start" /> Edit</Button>
          <Button size="sm" variant="outline" onClick={onMovePin}><MapPinIcon data-icon="inline-start" /> Move pin</Button>
          <Button size="sm" variant="outline" onClick={onMerge}><CombineIcon data-icon="inline-start" /> Merge</Button>
          {allShows.length === 0 && (
            <Button size="sm" variant="ghost" onClick={onDelete}><Trash2Icon data-icon="inline-start" /> Delete</Button>
          )}
        </div>
      )}

      {canEdit && <VenuePromoterPanel venueId={venue.id} />}

      <div className="flex flex-col">
        <h3 className="mb-1 text-sm font-medium tracking-wide text-muted-foreground uppercase">Dates</h3>
        {allShows.length === 0 && <p className="text-sm text-muted-foreground">No dates yet.</p>}
        <ul className="divide-y rounded-lg border">
          {allShows.map((show) => {
            const outside = !row.shows.includes(show);
            return (
              <li key={show.id} className={cn("flex items-center gap-2 px-3 py-2 text-sm", outside && "opacity-50")}>
                <span className={cn("size-2 shrink-0 rounded-full", typeDot[show.type])} title={showTypeLabels[show.type]} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="font-medium tabular-nums">{formatShowDate(show.date)}</span>
                  {multiAct && <span className="text-muted-foreground"> · {actName.get(show.actId) ?? show.actId}</span>}
                  {show.type !== "public" && <span className="text-muted-foreground"> · {showTypeLabels[show.type]}</span>}
                  {show.notes && <span className="block text-xs text-muted-foreground">{show.notes}</span>}
                </span>
                {canEdit && (
                  <>
                    <Button size="icon-xs" variant="ghost" aria-label={`Edit ${show.date}`} onClick={() => onEditShow(show)}><PencilIcon /></Button>
                    <Button size="icon-xs" variant="ghost" aria-label={`Delete ${show.date}`} onClick={() => onDeleteShow(show)}><Trash2Icon /></Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {hidden > 0 && <p className="mt-1 text-xs text-muted-foreground">Faded dates are outside the current filters.</p>}
      </div>
      {canEdit && <VenuePrivatePanel venueId={venue.id} />}
      {venue.lat !== null && venue.lng !== null && (
        <a
          className="text-sm text-primary underline underline-offset-2"
          href={`https://www.google.com/maps/search/?api=1&query=${venue.lat},${venue.lng}`}
          target="_blank"
          rel="noreferrer"
        >
          Open in Google Maps
        </a>
      )}
    </div>
  );
}
