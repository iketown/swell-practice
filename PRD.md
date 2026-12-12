# The Swell Parts Library PRD

Status: Draft v0.3
Date: 2026-08-03
Owner: Brian Eichenberger

## 1. Purpose

Create a practical internal website where The Swell members can quickly find rehearsal parts and administrators can plan the physical systems needed to rehearse, record, and perform. The parts library remains intentionally simple, while linked stage-planning and gear-tracking modules grow in phased, separately usable releases backed by Firebase.

This is not the public marketing site and not the full band OS. It is a practical parts-distribution tool that can be deployed quickly to Vercel.

## 2. Primary Users

- Member: opens a personal page such as `/members/ike`, selects a band, and sees the effective parts to learn for every song.
- Admin: creates songs, uploads files, manages members and bands, and assigns song parts using defaults plus band-specific overrides.

## 3. Goals

- List every song on the front page.
- Give every song a detail page at `/songs/[songSlug]`.
- Give every song a separate test mixer at `/songs/[songSlug]/player`.
- Give administrators a live band assignment table at `/assignments`.
- Give administrators a percentage-based timing workspace at `/songs/timing` for totaling arbitrary attributes across every song.
- Let administrators create, rename, and delete reusable song tags, assign multiple tags per song, and let members filter their set list by tag.
- Give every part a detail page at `/parts/[partSlug]`.
- Upload audio, PDFs, videos, zip files, and related rehearsal files once.
- Let members render and download the currently audible mixer balance for offline practice.
- Assign each uploaded asset to one or more parts for the song.
- Let admins remove an asset from every assigned part and permanently delete its uploaded files.
- Surface the same asset in multiple contexts without duplicate uploads.
- Auto-create default parts for each new song.
- Auto-suggest part assignments from filenames such as `voc_1`, `voc1`, `guit_a`, `guita`, `bass`, or `keys`.
- Keep member navigation simple enough to explain verbally: "Joe, go to `/parts/voc_3`."
- Host on Vercel with Firestore and Firebase Storage.
- Record a member's default parts once per song and inherit them in every band that contains the member.
- Store only band-specific differences as overrides.
- Make uncovered parts visible while editing a band's song assignments.

## 4. Non-Goals

- No payroll, tax, travel-booking, billing, or capability/proficiency logic. Gear location, packing, and backline requirements are the only logistics in scope.
- No show bible, public EPK, or marketing-site work.
- No complex role hierarchy beyond admin vs viewer.
- Member pages are shareable, read-only URLs within the password-protected band library.
- No duplicate file uploads for the same chart/demo when one asset belongs to many parts.
- No stem trimming or PDF annotation tools. Waveform editing is limited to song-section annotation boundaries.

## 5. Routes

| Route | Purpose |
| --- | --- |
| `/` | Branded homepage with public links to production documents, the band bio, and the password-protected member directory. A sign-in icon opens administrator sign-in. |
| `/docs` | Living system blueprint and, as features ship, operating guides for stage planning, signal routing, inventory, containers, and packing. |
| `/songs/[songSlug]` | Song page showing all parts and their assigned assets. Admins can upload files and edit assignments here. |
| `/songs/[songSlug]/player` | Song-scoped multitrack player that loads one administrator-defined stem mix at a time, kept separate from rehearsal assets. |
| `/assignments` | Administrator-only live arrangement table with member-ordered instrument and vocal assignments, multi-instrument Trax assignments, original-recording playback, and stem-player shortcuts. |
| `/songs/inst` | Compatibility redirect to `/assignments`. |
| `/songs/timing` | All-song timeline workspace for assigning arbitrary attributes to percentage ranges and totaling their seconds across the library. |
| `/songs/align` | Admin lyric-alignment library and create flow for a title, pasted lyrics, and source MP3. |
| `/songs/align/[songSlug]` | Song-specific lyric timing editor with ElevenLabs forced alignment, waveform auditioning, autosave, and source resets. |
| `/parts/[partSlug]` | Part page showing every song that has assets assigned to that part. |
| `/admin/songs/new` | Create a new song. |
| `/admin` | Lightweight admin index with create-song action and song list. |
| `/admin/traffic` | Admin-only song traffic history grouped by a repeat-browser identifier, with IP, member-link hints, coarse location, filtering, and sorting. |
| `/admin/members` | Member CRUD and contact details. |
| `/admin/bands` | Band CRUD and roster editing. |
| `/assignments/[songSlug]` | Legacy compatibility redirect to the canonical `/assignments` board. |
| `/members` | Password-protected member directory, linked as BAND from the homepage. |
| `/members/[memberSlug]` | Password-protected, read-only member page with a band picker and effective parts by song. |
| `/venues` | Password-protected venue history map for management: every venue an act has played, searchable by state, region group, country, city or venue, with dates. Venue editors (admin sign-in) can add and correct venues and dates. |

Admin controls may appear inline on song pages when the current user is an admin.

## 6. Default Parts

Each new song is created with these default parts:

- `voc_1`
- `voc_2`
- `voc_3`
- `voc_4`
- `voc_5`
- `guit_a`
- `guit_b`
- `bass`
- `keys`

Part labels should display in readable uppercase form:

- `voc_1` -> `VOC 1`
- `guit_a` -> `GUIT A`

Admins can add or remove parts per song later, but the default set should cover the fastest initial workflow.

## 7. Example Song Page

`/songs/i-get-around`

```text
I GET AROUND

vox: i_get_around_vox.pdf
general: IGA_all.mp3
VOC 1: IGA_voc1.mp3
VOC 2: IGA_voc2.mp3
VOC 3: IGA_voc3.mp3
VOC 4: IGA_voc4.mp3
VOC 5: IGA_voc5.mp3
GUIT A: IGA_guitA.mp3, IGA_guitA.mp4
GUIT B: IGA_guitB.mp3
BASS:
KEYS: IGA_keys.mp3
```

In the data model, "vox" and "general" do not need to be special parts. They are ordinary assets assigned to multiple parts. For example:

- `i_get_around_vox.pdf` assigned to `voc_1` through `voc_5`
- `IGA_all.mp3` assigned to all vocal parts and optionally all instrumental parts

## 8. Example Part Page

`/parts/voc_1`

```text
VOC 1

I GET AROUND: IGA_voc1.mp3, i_get_around_vox.pdf, IGA_all.mp3
RHONDA: RHONDA_voc1.mp3, rhondavox.pdf, rhonda_all.mp3
```

Part pages group by song and show only assets assigned to that part for that song.

## 9. Data Model

### `songs/{songId}`

```ts
{
  title: string;
  slug: string;
  sortTitle: string;
  tagIds: string[]; // references songTags documents; absent on legacy documents means []
  published: boolean; // absent on legacy documents means true
  notes?: string;
  instrumentOrder?: number;
  instrumentAssignments: {
    players: [
      InstrumentAssignment | null,
      InstrumentAssignment | null,
      InstrumentAssignment | null,
      InstrumentAssignment | null,
      InstrumentAssignment | null
    ];
    tracks: InstrumentAssignment[];
  };
  originalRecording?: {
    filename: string;
    contentType: "audio/mpeg";
    size: number;
    storagePath: string;
    downloadUrl: string;
  };
  timingDurationSeconds?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

`timingDurationSeconds` is the whole-song length used by `/songs/timing`. The timing workspace can populate it from the original recording metadata or accept a manually entered `m:ss` value.

Songs are published by default. An administrator can change the status from the song player without deleting the song document, stems, downloads, rehearsal assets, timing data, or band assignments. Unpublished songs remain visible to administrators but are omitted from public song and part lists and non-admin member set lists. A non-admin opening an unpublished song URL directly receives an unavailable state.

The `/songs` page places song-tag management above the library for administrators. Administrators can create, rename, and delete tag definitions, mark one or more tags as filtered by default, and use a multi-select on every song to assign any number of tags. Deleting a definition also removes its ID from every song without deleting the songs. Members see the tags used by their current set list at the top of `/members/[memberSlug]`; selecting more than one tag matches songs carrying any selected tag. Tag selections are remembered in browser local storage per member and band, including an explicitly cleared selection. On initial page or band load without a saved selection, used tags marked as defaults begin selected. Members can still clear those defaults or choose any other filter combination. Songs that do not match appear in a separate “Filtered” list at the bottom at 50% opacity, with their part links still usable. A “Show All” button beside the heading clears and saves all tag filters.

### `songTags/{tagId}`

```ts
{
  label: string;
  sortLabel: string; // whitespace-normalized, lower-case label used for uniqueness and sorting
  filteredByDefault: boolean; // absent on legacy documents means false
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

Tag definitions and song assignments are publicly readable. Creating, renaming, deleting, and assigning tags are administrator-only operations enforced by Firestore rules. Tag names are limited to 40 characters and compared case-insensitively.

### `timingAttributes/{attributeId}`

```ts
{
  label: string;
  visible: boolean;
  orderIndex: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

Timing attributes are deliberately open-ended. An administrator can use people such as `Brian`, `Chris`, and `Jackson`, or categories such as `guitar`, `sax`, and `keys`. Visibility changes presentation and totals without deleting saved assignments.

### `songs/{songId}/timingAssignments/{attributeId}`

```ts
{
  segments: Array<{
    startPercent: number; // 0–100
    endPercent: number | null; // null while On is waiting for Off
  }>;
  updatedAt: Timestamp;
}
```

Each segment stores percentages rather than seconds so every song timeline fills the available width. Displayed seconds equal each completed segment's percentage width multiplied by `timingDurationSeconds`. An On boundary with a null Off boundary remains visible and editable but contributes zero sections and zero seconds to every summary. Attribute totals sum completed seconds across all songs; overlaps between different attributes count toward each attribute independently.

Every expanded song uses its existing `originalRecording` MP3 in a custom player. Administrators can upload a missing recording or replace the current one directly from the timing player through the same original-recording upload system used by `/assignments`; both pages read and update the same song field and Storage object lifecycle. The player seek track and every attribute slider share the same horizontal span. Clicking or dragging anywhere on the MP3 seek track moves the playhead continuously so a user can scan the recording. Interacting with a song marks it as the active player, and Space toggles playback for that active song without intercepting text entry or native button behavior. Administrators can pause at a boundary and capture `On`, seek or play forward, then capture `Off`. While paused, dragging a timing handle within three percentage points of the playhead snaps the handle exactly to that playhead position.

`InstrumentId` is one of `guit_a`, `guit_b`, `bass`, `drums`, `keys`, `perc`, `horns`, `strings`, `voc`, `xtra_vox`, `lion`, `accordion`, `cello`, `alto_sax`, `acoustic`, `sax_sect`, `horn_sect`, or `notes`. A stored `InstrumentAssignment` is a non-Notes `InstrumentId` or a Notes object containing `{ kind: "notes", id, title, notes }`. The object keeps each draggable Notes tile’s content separate from the song-level `notes` field. Song-order changes update the song document immediately. Band-specific instrument moves update `bandSongArrangements`; an arrangement without stored instruments initially displays the legacy song-level instrument assignments as its seed. Each member column holds at most one instrument, and the Trax array may contain any number of instruments. Songs without an `instrumentOrder`, including newly created songs, appear after explicitly ordered songs until an administrator reorders the table.

`/assignments` selects a band, orders its member columns by the band’s unique `voc_1` through `voc_5` defaults, and subscribes to both the song collection and that band’s `bandSongArrangements`. The board grows automatically with the viewport up to its wide desktop maximum, avoiding horizontal scrolling whenever the window can accommodate the full table; narrower viewports retain the table’s own horizontal overflow. Vocal assignments are always visible and editable for administrators: assigned vocal labels are draggable, and a missing assignment renders as a compact empty drop box. Double-clicking an empty vocal box restores that member’s band-default vocal part, moving that part from another member first if necessary to preserve uniqueness. Dropping one assigned part onto another in the same song swaps their parts; dropping it into an empty vocal box moves it there, and dropping it into the shared trash target removes it from the song. Alt/Option-clicking a label toggles its `lead` flag, and any number of parts may be leads. Lead labels use a persistent orange outline without additional text. The legacy `showVocals` compatibility field remains stored as `true` but no longer controls the interface.

The assignment board requires a signed-in administrator. The app verifies the Firebase credential before loading the board, and the compatibility URLs lead to the same gate. Firestore rules restrict direct reads and writes of board arrangements and collaboration records to administrators. Band members can view their effective parts in the password-protected member library.

Assigned `guit_a`, `guit_b`, `bass`, `keys`, `drums`, and `accordion` icons are associated with identically named instrument stems. The Acoustic Guitar icon maps to `guit_acoustic`, and the Alto Sax icon maps to `sax`. Every assigned `voc_1` through `voc_5` tile is associated with its corresponding vocal stem. The board subscribes to all mixer-track documents so these associations reflect uploaded, shown, non-background stems in real time. While a user hovers an assigned tile, holding Control or Command replaces an available tile with a real “Go to part” link that opens a new browser tab at `/songs/{songSlug}?mix={inst|voc}&part={partSlug}&member={memberSlug}`. For example, Cron’s bass assignment on California Girls links to `/songs/california-girls?mix=inst&part=bass&member=cron`. A visible `?` badge marks an assignment whose mapped stem is not playable or whose specialty instrument has no stem mapping; loading or subscription failures do not falsely mark every stem as missing. A narrow, rightmost Unassigned column after Trax shows each playable mapped instrument stem that is covered by neither a band-member slot nor Trax, plus every playable `voc_1` through `voc_5` stem without a vocal assignment. Assigning the corresponding instrument tile to Trax removes its faded warning icon because Ableton will handle that part.

The page also subscribes to `collaboration/instrument-assignments`. A transactional, renewable 15-second lock in the collaboration document allows only one administrator to change the board at a time. Other open clients keep the page geometry fixed while a small “Assignment in progress” overlay blocks and blurs the table. Completing a move clears the lock and records its exact band and destination in `lastMove`. Every connected client viewing that band outlines the destination icon with a green glow for two seconds. An abandoned lock expires automatically so a disconnected browser cannot leave the board permanently disabled.

### `songs/{songId}/parts/{partSlug}`

```ts
{
  slug: string;
  label: string;
  sortOrder: number;
  assetIds: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### `songs/{songId}/assets/{assetId}`

```ts
{
  filename: string;
  displayName: string;
  contentType: string;
  fileType: "audio" | "pdf" | "video" | "zip" | "other";
  size: number;
  storagePath: string;
  downloadUrl?: string;
  assignedPartSlugs: string[];
  suggestedPartSlugs: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### `songs/{songId}/mixerTracks/{trackId}`

```ts
{
  filename: string;
  displayName: string; // editable stem name, defaults to the filename without its extension
  displayNameIsCustom: boolean;
  contentType: "audio/mpeg";
  size: number;
  storagePath: string;
  downloadUrl: string;
  shown: boolean;
  isBackgroundMix: boolean;
  orderIndex: number;
  stateOverrides: Partial<Record<
    "featured" | "unfeatured" | "default" | "muted" | "practice" | "practiceBackground",
    Partial<{
      volume: number; // 0–100
      pan: number; // -100 left to +100 right
      muted: boolean;
      scale: number; // waveform row-height multiplier
    }>
  >>;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### `songs/{songId}/mixerVideos/{videoId}`

```ts
{
  filename: string;
  displayName: string;
  contentType: "video/mp4";
  size: number;
  storagePath: string;
  downloadUrl: string;
  partSlug: string | null; // linked to one player part, or left unassigned
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### `songs/{songId}/mixerDownloads/{downloadId}`

```ts
{
  filename: string;
  displayName: string;
  contentType: string;
  fileType: "midi" | "zip";
  size: number;
  storagePath: string;
  downloadUrl: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### `lyricAlignments/{songSlug}`

```ts
{
  title: string;
  slug: string;
  sortTitle: string;
  lyrics: string;
  audio: {
    filename: string;
    contentType: "audio/mpeg";
    size: number;
    storagePath: string;
    downloadUrl: string;
  };
  status: "ready" | "aligning" | "aligned" | "error";
  errorMessage?: string;
  createdAt: Timestamp;
  alignedAt?: Timestamp;
  updatedAt: Timestamp;
}
```

`lyricAlignments/{songSlug}/versions/original` stores the immutable JSON returned by ElevenLabs for the current source MP3. `lyricAlignments/{songSlug}/versions/current` stores the editable word and optional syllable timing map plus the global offset. Keeping the two versions separate allows whole-song and line-level resets without changing the original alignment. Replacing the source MP3 creates a new original/current pair only after the replacement upload has received a successful ElevenLabs alignment; until then, the active audio and timing maps remain unchanged.

### `songs/{songId}.mixerMixes`

```ts
Array<{
  id: string;
  name: string;
  trackIds: string[];
  orderIndex: number;
}>
```

Each song can retain any number of uploaded mixer stems and expose multiple player mixes that
reference focused subsets of those stems. A member chooses a player mix before choosing the part
they want to learn or practice. Only the active mix's MP3s are downloaded and decoded.

When no saved mix list exists, the app supplies two editable defaults based on stem filenames:

- `Vocals Mix`: `voc_1`, `voc_2`, `voc_3`, `voc_4`, `voc_5`, and an instrument premix.
- `Instrument Mix`: `guit_a`, `guit_b`, `keys`, `bass`, `drums`, and a vocal premix.

The stem manager can rename these defaults, change their membership, reorder them, or create
additional mixes such as an a cappella mix. Saving the stem manager atomically replaces the
song's mix list. A newly uploaded stem remains available to the administrator but is not silently
added to an already-saved mix.

### `songs/{songId}/annotations/{annotationId}`

```ts
{
  title: string;
  start: number; // seconds from the shared song start
  end: number; // seconds from the shared song start
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

Annotations label shared sections of the synchronized mixer timeline. Sections may touch but may not overlap. Administrators can create, edit, resize, and delete them. Viewers can see the same sections and seek to a section start, but cannot change boundaries or stored annotation data. Annotation playback behavior is session-only for both administrators and viewers: `NORMAL` continues through the selected annotation's end, `LOOP` returns to its start after playback crosses its end, and `STOP` pauses at its end. LOOP and STOP arm only while playback is inside the selected annotation, so starting or seeking after that annotation remains unrestricted.

Mixer tracks are intentionally not referenced by song parts and never appear on `/songs/[songSlug]` or `/parts/[partSlug]`. They are isolated stems for synchronized test playback only. Each track has an editable player-facing name that starts as its uploaded filename without the extension; the source filename remains immutable for storage and audit context. Admins can choose which uploaded tracks are available, mark backing tracks as background mixes, drag tracks into playback order, assign them to player mixes, or permanently delete them from the project. A background-mix track remains audible and configurable but is excluded from the player’s selected-part menu, so it can never receive the selected stem’s `featured` or `muted` state.

Mixer videos are uploaded as MP4 files through the same mixer upload drop zone, but do not load into the audio engine. In the stem manager's Videos tab, an admin can link each uploaded video to a song part. When a member selects that linked part in the mixer, its video link appears beneath Play and opens the video in a dialog.

Mixer downloads are MIDI or ZIP files uploaded through the mixer drop zone. They never enter a player mix or load into the audio engine. They appear alongside the available MP3 stems in the song's Download stems dialog, where members download files individually. Administrators can permanently remove them from the Downloads tab in the stem manager.

After every active stem is loaded, members can render the currently audible Learn Part, Practice Part, or Basic Mix balance to a 16-bit WAV entirely in the browser. The export uses the live volume, pan, and mute state, including session-only viewer adjustments, and does not upload the rendered file to Firebase. Learn and Practice filenames combine the song slug, selected part slug, and mode, replacing underscores with hyphens, such as `california-girls-voc-2-practice.wav`; Basic Mix uses `{songSlug}-basic.wav`.

### `songs/global-mixer-defaults/mixerSettings/main`

```ts
{
  states: Record<
    "featured" | "unfeatured" | "default" | "muted",
    {
      volume: number; // 0–100
      pan: number; // -100 left to +100 right
      muted: boolean;
      scale: number; // waveform row-height multiplier
    }
  >;
  updatedAt: Timestamp;
}
```

Within the active player mix, the mixer derives three reusable part modes from these six states:

- `Learn Part`: selected stem = `featured`; all other stems = `unfeatured`.
- `Practice Part`: selected stem = `muted`; other selectable stems = `practice`; background mixes = `practiceBackground`.
- `Basic Mix`: all stems = `default`; the selected stem is ignored.

The app-wide default state values are featured `{ volume: 70, pan: -50, muted: false, scale: 2 }`, unfeatured `{ volume: 10, pan: 50, muted: false, scale: 1 }`, default `{ volume: 40, pan: 0, muted: false, scale: 1 }`, muted `{ volume: 70, pan: 0, muted: true, scale: 1 }`, practice `{ volume: 60, pan: 0, muted: false, scale: 1 }`, and practiceBackground `{ volume: 30, pan: 0, muted: false, scale: 1 }`. Scale controls actual waveform row height: a collapsed mono row at scale `1` is a compact 52px strip, and the standard featured row at scale `2` is 104px. The code defaults are used when the dedicated app-wide `songs/global-mixer-defaults/mixerSettings/main` document does not exist. Saving app-wide stem states writes that single document, while each actual song stores only sparse per-stem state overrides. A sparse track override replaces only the supplied fields and inherits every other value from the corresponding app-wide state.

The selected-part control also establishes the player’s visual focus independently of the active audio mix: the selected part is at least 2x height and uses its fully saturated part color, while the other selectable parts stay compact and use desaturated versions of their colors. Parts 1–5 use red, yellow/orange, green, blue, and purple respectively. These reusable source colors and their derived muted variants live as CSS custom properties in `src/app/globals.css`. A part can be selected from either the player-level dropdown or the `Select →` action in its waveform row; both controls update the same selected-part state. A background mix always remains light grey on black, has no row-level selection action, is never color-emphasized, and is excluded from selected-part behavior. Clicking or dragging on a waveform seeks or selects a time range only; it does not change the selected part.

For administrators, changing volume, pan, or mute in a stem’s live accordion writes to that stem’s currently active state. For example, changing `voc_1` while `voc_2` is selected in `Learn Part` writes only `voc_1.stateOverrides.unfeatured.volume`. Returning a control to the inherited state value removes that field from the stored override instead of preserving a redundant value. Changes are applied optimistically without rebuilding or interrupting the live audio engine. The `Save moves to overrides` switch defaults off, so changes remain a local draft until `Save overrides` is clicked. `Revert to saved` restores the last loaded or successfully saved snapshot. Turning automatic saving on persists each subsequent change after a short debounce and immediately saves an existing dirty draft. Viewers may adjust playback for their current session but cannot change stored overrides.

### `members/{memberId}`

```ts
{
  firstName: string;
  lastName: string;
  displayName: string;
  slug: string;
  hidden?: boolean; // absent on legacy documents means false
  photoUrl?: string;
  photoStoragePath?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### `memberPrivate/{memberId}`

```ts
{
  email?: string;
  phone?: string;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

The member document contains the fields required for navigation and assignment views, including an optional square headshot. The password-protected member library serves a read-only projection. Contact details and admin notes are isolated in an admin-only document.

Administrators can toggle “Hide from members page” in the member form. Hidden members are omitted from `/members` and the default `/admin/members` roster. Show hidden members in the admin roster reveals them with a Hidden badge so administrators can edit their contact details or restore visibility. Hiding preserves contact details, headshots, band membership, and assignments. The band password also applies to direct member URLs, including profiles hidden from the directory.

### `bands/{bandId}`

```ts
{
  title: string;
  code: string; // unique five-character Nano ID
  memberIds: string[];
  vocalPartByMemberId: Record<string, "voc_1" | "voc_2" | "voc_3" | "voc_4" | "voc_5">;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

The band editor enforces unique default vocal parts. These defaults determine which members appear on `/assignments` and their left-to-right order.

### `bandSongArrangements/{bandId_songId}`

```ts
{
  bandId: string;
  songId: string;
  instrumentAssignments?: SongInstrumentAssignments;
  showVocals: boolean;
  vocalAssignments?: Array<{
    memberId: string;
    partSlug: "voc_1" | "voc_2" | "voc_3" | "voc_4" | "voc_5";
    lead: boolean;
  }>;
  updatedAt: Timestamp;
}
```

An absent `vocalAssignments` field means the song has not been customized and receives the band’s default vocal parts. Once customized, the stored array contains only active assignments, so an explicit empty array represents a song with no assigned vocals.

### `memberSongDefaults/{memberId_songId}`

```ts
{
  memberId: string;
  songId: string;
  partSlugs: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### `bandSongOverrides/{bandId_songId_memberId}`

```ts
{
  bandId: string;
  songId: string;
  memberId: string;
  partSlugs: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

An override row is present only when its `partSlugs` differ from the member-song default. Effective parts are `override?.partSlugs ?? default.partSlugs`. An explicit empty override means the member has no parts for that song in that band.

### `trafficEvents/{eventId}`

```ts
{
  visitorId: string; // random first-party HttpOnly cookie, not a verified person
  ip: string;
  path: string;
  songSlug: string;
  mix: string | null;
  part: string | null;
  member: string | null; // URL attribution hint only
  location: {
    city: string | null;
    region: string | null;
    country: string | null;
    timezone: string | null;
  };
  deviceType: "desktop" | "mobile" | "tablet" | "bot";
  userAgent: string;
  referrer: string | null;
  visitedAt: Timestamp;
  expiresAt: Timestamp; // target for an optional 90-day Firestore TTL policy
}
```

`/songs/[songSlug]` records one event after the page hydrates, so link prefetches and visitors without JavaScript do not create page views. Repeat renders of the same URL state within 15 seconds share a deterministic event ID and collapse into one event. The server reads the Vercel-provided client IP and coarse city/region/country headers, so no separate IP geolocation vendor is required. A one-year first-party HttpOnly cookie groups the same browser across changing IP addresses; each event carries a suggested 90-day expiration timestamp that can be enforced by enabling a Firestore TTL policy on `trafficEvents.expiresAt`. The browser cannot read or choose that identifier.

Traffic data is server-only. Firestore client rules expose no traffic collection reads or writes. The public tracking route accepts only a validated song path and known query-field shapes, while the traffic dashboard API requires an administrator Firebase session. Exact IP, browser ID, and the `member` URL value are identification clues rather than proof: IPs can be shared or reassigned, and query parameters can be copied or edited.

This nested structure keeps song pages simple and makes all assets song-scoped. Part pages can use a collection group query against `parts`, filtering by part slug document ID or stored `slug`.

### Venue history: `venueActs`, `venues`, `venueShows`, `venueEditors`

A research tool for booking: every venue an act has played and when. Seeded from Ike's "Beach Boys venue history (Ike, 2015–2026)" spreadsheet; Firestore is the master copy after the import. Totals (date counts, first/last played) are always derived from `venueShows`, never stored.

```ts
// venueActs/{actId}   e.g. beach-boys, the-swell, other tributes
{ name: string; sortOrder: number }

// venues/{venueId}    one physical place; id = slug of name + city + region
{
  name: string;
  formerNames: string[];          // renames and merged duplicates; searchable
  city: string;
  region: string;                 // state/province code, or England/Scotland/Wales
  country: string;                // "US", "CA" (Canada), "UK", or a country name
  lat: number | null;
  lng: number | null;
  precision: "exact" | "approximate" | "city" | "none";
  locationSource: string;         // osm | photon | osm-city | manual | none
  notes: string;
  source: "spreadsheet" | "app";
  deleted: boolean;               // soft delete; mergedInto?: venueId when merged
  updatedAt: Timestamp;
  updatedBy: string;              // editor email or "spreadsheet import"
}

// venueShows/{showId} one date at one venue by one act
{
  venueId: string;
  actId: string;
  date: string;                   // YYYY-MM-DD
  type: "public" | "private";      // cruise dates count as public
  notes: string;
  source: string;                 // spreadsheet provenance, or "app"
  deleted: boolean;
  updatedAt: Timestamp;
  updatedBy: string;
}

// venueEditors/{email}  people a master admin has allowed to edit venue history
{ addedBy: string; addedAt: Timestamp }
```

All four collections are server-only (client rules deny everything). `/venues` checks a password cookie (`VENUE_ACCESS_PASSWORD`, signed with `VENUE_SESSION_SECRET` or `BAND_SESSION_SECRET`, 90 days) and reads through the Admin SDK with a one-hour cache that every edit expires. Edits go through `/api/venue-history`, which verifies the Firebase ID token: master admins (`NEXT_PUBLIC_ADMIN_EMAILS`) and emails in `venueEditors` may edit; only master admins may add or remove editors. Adding an editor creates their Firebase Auth account if needed and returns a set-password link; the editor role grants nothing outside venue history. Deleting a venue requires it to have no dates; duplicates are merged instead (dates move, the old name becomes a former name). Coordinates come from OpenStreetMap (Nominatim and Photon), whose results may be stored; the map is drawn with Mapbox GL (`NEXT_PUBLIC_MAPBOX_TOKEN`). Import tooling lives in `tools/venue-history/`.

#### Private venue details: `venueContacts`, `venueLinks`, `venueDetails`, `venueDayNotes`, `venueAdvances`

Contacts and production detail for each venue, imported from Master Tour (Eventric API) and from production spreadsheets. Shown only to signed-in venue editors (`GET /api/venue-history/private?venueId=`), never to password-only viewers and never in the cached snapshot.

```ts
// venueContacts/{id}   one person or role at a venue; id = venueId + hash(kind, name, title, phone, email)
{ venueId; kind: "venue" | "promoter" | "sound" | "lights" | "backline" | "video" | "transport" | "catering" | "local crew" | "hotel" | "other";
  name; title; company; phone; email; notes; source;
  lastSeen: "YYYY-MM-DD"; dates: string[] }        // every show date it was attached to, newest first
// Booking/talent titles (Booking, Talent Buyer, Director of Concerts…) are stored as kind "promoter".
// The panel shows promoters first (above the dates), then venue-wide numbers, then everyone else
// grouped by show date in accordions (groupVenueContacts in lib/venue-history/domain.ts).

// venueLinks/{id}      document links (production sheets etc.) found in notes and schedules
{ venueId; date; label; url; source }

// venueDetails/{venueId}  latest Master Tour venue profile (facility logins are never copied)
{ address; website; emails: string[]; capacity; venueType;
  sections: { title; fields: { label; value }[] }[];   // Production, Equipment, Facilities, Local crew, Logistics
  source; sourceDate }

// venueDayNotes/{id}   a show day's general notes from Master Tour (guests, orchestra, subs…)
{ venueId; date; dayType; text; source }

// venueAdvances/{id}   one production-spreadsheet tab (one show date)
{ venueId; date; header: { client; event }; schedule: { label; value }[];
  sections: { title; name; fields: { label; value }[] }[]; sourceLabel; sourceTab; archiveUrl }
```

Tooling in `tools/eventric/`: `pull.mjs` (read-only, signed Master Tour API v5 requests; `MASTERTOUR_KEY` / `MASTERTOUR_SECRET`), `compare.mjs`, `parse_production_sheet.py`, and `import.mjs` (idempotent; also adds missing show dates, names "Venue unknown" dates, and upgrades city-center pins within 40 km). Raw pulls live in the git-ignored `data/eventric/`; production spreadsheets are archived as copies in Google Drive.

## 10. Firebase Storage Paths

```text
songs/{songSlug}/{assetId}-{sanitizedFilename}
songs/{songSlug}/mixer/{trackId}-{sanitizedFilename}
lyric-alignments/{songSlug}/source/{uploadId}-{sanitizedFilename}
```

New mixer MP3 uploads set a one-year immutable browser cache policy because each upload receives a unique track-prefixed storage path. Repeat visits may reuse the cached audio bytes instead of downloading the same stems again.

Files are uploaded directly from the browser to Firebase Storage. The Firestore asset document stores the resulting storage path and metadata.
Deleting an asset removes its primary file and generated video thumbnail from Storage, removes its ID from every part in the song, and deletes its asset document.
Lyric-alignment MP3s are uploaded directly from the browser. The server-only alignment route verifies a signed-in admin, downloads that Storage object, and sends it with the stored plain-text lyrics to ElevenLabs. Replacement MP3s use unique Storage paths so browsers cannot reuse stale audio; after a successful realignment and Firestore update, the prior MP3 is removed.

## 11. Assignment Rules

- Each asset can be assigned to zero or more parts.
- Each part contains zero or more asset IDs.
- On assignment save, update both:
  - `asset.assignedPartSlugs`
  - each affected part's `assetIds`
- If the filename contains a recognizable part token, auto-select those parts before save.
- Filename inference should be helpful but editable; never make it irreversible.
- Each member column may hold one instrument and one vocal assignment per song.
- The selected band's `bandSongArrangements` documents are the source of truth for the assignment matrix and member pages.
- A member's instrument part comes from that member's ordered matrix column. A member's vocal part comes from the song's explicit vocal assignment or the band's default vocal order when the song has not customized vocals.
- Member pages do not read legacy `memberSongDefaults` or `bandSongOverrides` records and do not show legacy rehearsal assets. Each assigned stem part is a direct link to the corresponding song player.
- The assignment board shows every effective assignment plus an unassigned zone for uncovered song parts.

Filename token examples:

| Token variants | Assignment |
| --- | --- |
| `voc_1`, `voc1`, `vocal_1`, `vocal1` | `voc_1` |
| `voc_2`, `voc2`, `vocal_2`, `vocal2` | `voc_2` |
| `guit_a`, `guita`, `gtr_a`, `gtra` | `guit_a` |
| `guit_b`, `guitb`, `gtr_b`, `gtrb` | `guit_b` |
| `bass` | `bass` |
| `keys`, `keyboards`, `piano` | `keys` |
| `vox`, `vocal`, `vocals` | all vocal parts |
| `all`, `full`, `general`, `mix` | all parts, or all vocal parts if admin chooses that setting |

## 12. Auth and Access

v1 decision:

- Public/member pages (`/`, `/songs/*`, `/parts/*`) are accessible to anyone with the URL.
- Admin mutation UI is protected by Firebase Auth using email/password accounts.
- There will be two admin users.
- Admin emails are listed in `NEXT_PUBLIC_ADMIN_EMAILS` so the UI can show admin controls.
- Firestore and Storage admin access accepts either an `admins/{uid}` document for the signed-in Firebase Auth user or a matching email in the rules-level admin allowlist. The rules allowlist stays synchronized with `NEXT_PUBLIC_ADMIN_EMAILS` while UID documents are provisioned.
- Admins can create songs, upload assets, and assign assets to parts.
- Admins can create/edit members and bands and write member defaults or band-specific overrides.
- Locked member pages show a standalone password form. The server checks `BAND_ACCESS_PASSWORD` and remembers successful access for 90 days using an HTTP-only cookie signed with `BAND_SESSION_SECRET`. Changing the password invalidates existing band cookies. Configure both values in the server environment.
- Browser reads of members, bands, and arrangement collections require Firebase administrator access. The server serves the directory and each member's effective parts after checking the band cookie.
- Traffic events are written only by the server and are readable only through an admin-authenticated server route.

## 13. UI Requirements

- Use Next.js App Router, TypeScript, Tailwind, and shadcn/ui.
- Keep the design quiet and utilitarian: compact lists, tables, simple controls, and strong mobile readability.
- Song index should make songs and parts scannable.
- Song page should show parts as rows with assigned asset chips/links.
- Test mixer should draw a waveform for every stem in the active player mix and provide synchronized transport, timeline seeking, per-track volume, and per-track pan. Space toggles play and pause from anywhere in the mixer UI, including after a section or transport button receives focus, without intercepting spaces typed into text fields or other editing controls.
- The player should present three clear sections in order: player mix and selected part, song sections, then a large Play/Pause action with previous-section and next-section controls. It does not show a timeline slider or open-all/close-all controls.
- Changing the player mix should unload the previous mix's audio and load only the stems referenced by the new mix. Each player mix remembers its selected part for the current session.
- Mixer MP3s should download and decode concurrently, revealing each completed waveform instead of withholding all rows until the slowest stem finishes. Until playback is ready, the player should show a waveform-shaped placeholder and visible loaded/total progress with copy that distinguishes loading and decoding from waveform drawing.
- Test mixer should offer `Learn Part`, `Practice Part`, and `Basic Mix` modes plus a remembered selected-stem control. Switching a part mode applies the derived state policy immediately without reloading the audio. In `Practice Part`, the selected stem can use the track-controls dialog for a session-only Unmute/Mute check without changing saved song overrides.
- Every viewport uses a per-track gear button that opens a track-controls dialog with full-width volume and pan sliders, mute and solo buttons, and an OK close action. Render only the first five characters of each track label in a fixed 120px-wide control strip to give the waveform more horizontal room; retain the full name in accessible labels and the dialog. Track controls never expand the waveform row.
- Waveform state scale controls actual row height. The standard `featured` scale is `2` and the standard `unfeatured` scale is `1`, making the selected Learn Part stem exactly twice as tall as the other mono stems.
- The player should expose a compact JSON inspector containing only the song’s saved per-stem exceptions, keyed by readable stem name and state. It should update immediately as an administrator changes a live stem control and show Saving, Saved, or failure feedback.
- Admin-only stem manager should control which uploaded stems are available or marked as background mixes, allow drag ordering with keyboard/touch button alternatives, create and edit player mixes, edit the six global mixer states and sparse per-stem overrides, and confirm before permanently deleting an MP3.
- Admin view should provide a collapsed annotation editor with a title, playhead-to-start/end actions, manual time inputs, save/delete actions, and draggable timeline handles. The shared annotation lane sits directly below the timescale and above every waveform row, leaving the horizontal scrollbar at the bottom. Dragging a start boundary into the previous annotation moves that previous annotation's end to the same time; dragging an end boundary into the next annotation moves that next annotation's start to the same time. Each annotation retains the minimum duration and overlaps remain impossible.
- The admin annotation editor should accept Standard MIDI files containing named marker events, show the extracted section titles and tempo-aware time ranges before saving, and require explicit confirmation before atomically replacing any current annotations. Markers that share a start time should continue into the preview as red conflicts with individual remove actions; import remains disabled only until each conflict is resolved.
- User view should show annotations as compact outlined buttons that contain only the section title and seek to each section's start time. The active section uses the primary blue button treatment and follows the playhead as playback enters each annotation range. In both user and admin views, clicking a section or using the previous/next section controls fits the selected section to roughly 60% of the waveform viewport and centers it with roughly 20% space on each side; sections at the start or end clamp to the available timeline. Selecting a section while playback is running seeks to its start without pausing and keeps that section framed until playback leaves it. Timeline annotation handles are read-only outside admin view.
- Both user and admin player views should show one row of `NORMAL`, `LOOP`, and `STOP` radio controls for the selected annotation. `NORMAL` is the session default. LOOP and STOP react only to ordinary playback crossing the selected annotation's end; a seek or fresh playback start beyond that end must remain playable.
- Part page should group rows by song.
- Admin upload area should live on the song page and support drag-and-drop.
- Admin assignment editing should be possible immediately after upload and later from the asset row.
- Assignment editing uses a responsive board: member drop zones plus an unassigned zone. Drag-and-drop is enhanced with click/keyboard assignment controls.
- A band selector and assignment summary remain visible near the board.
- Default and override states are communicated by color, label, and help text.
- Audio files should be playable inline where practical.
- PDFs/videos/zips should open or download using normal links.
- The traffic dashboard should show repeat-browser history and individual page views, filter across IP/member/song/part/location keywords, and sort page views by visit time, IP, browser ID, member hint, page, or location.

## 14. MVP Build Phases

### Phase 1: Skeleton

- Create standalone Next app.
- Add Tailwind, shadcn/ui, Firebase client setup, and environment template.
- Add static seed data fallback so routes can render before Firebase keys are present.

### Phase 2: Read Paths

- Firestore song index.
- Song detail page with parts and assets.
- Part detail page using collection group lookup.
- Loading and empty states.

### Phase 3: Admin Writes

- Firebase Auth sign-in.
- Admin gate.
- Create song flow with default parts.
- Upload files to Firebase Storage.
- Create asset metadata document.
- Assign assets to parts.

### Phase 4: Polish and Deploy

- Firestore and Storage rules.
- Vercel env documentation.
- Basic smoke tests/build verification.
- Optional import/seed script for starter songs.

### Phase 5: Members, Bands, and Assignments

- Member CRUD.
- Band CRUD with five-character Nano ID and roster editing.
- Member-song defaults and sparse band-song overrides.
- Song assignment board with coverage state.
- Read-only member pages with a band selector.

## 15. Acceptance Criteria

- Signed-out visitors to `/` see DOCS, PRESS, and BAND, along with a user icon for administrator sign-in.
- Visiting `/songs/i-get-around` shows the song title, default parts, and assigned files.
- Visiting `/songs/i-get-around/player` shows only that song's active player-mix stems and plays them in sync.
- Visiting `/assignments` shows verified administrators one row for every song. Other visitors see administrator sign-in. `/songs/inst` redirects there.
- Visiting `/songs/timing` shows one accordion row for every song, with collapsed per-attribute summaries and full-width percentage timelines when expanded.
- An administrator can create, rename, hide, show, and delete arbitrary timing attributes without deleting assignments when an attribute is merely hidden.
- Capturing Off completes the pending section with an end handle; changing either handle immediately updates the song summary and cumulative totals in seconds.
- Capturing On at the MP3 playhead creates one pending handle that contributes no time until Off is captured later in the song.
- The MP3 seek track and every attribute slider occupy the same horizontal span, and a paused playhead provides a three-percentage-point snap target for timing handles.
- Clicking or dragging the MP3 seek track moves the playhead, and Space toggles play or pause for the most recently interacted-with song without replacing spaces typed into a field.
- An administrator can upload or replace each song's original MP3 from `/songs/timing`; the change immediately updates the shared original recording shown by `/assignments`.
- Cumulative timing totals include every visible attribute across every song and count overlapping assignments independently.
- An administrator can drag instrument icons into five single-value performer slots or a multi-value Trax area, move assignments between songs, and remove assignments through a persistent trash target.
- Holding Alt/Option while dragging an assigned instrument copies it to the destination without clearing its source assignment.
- Adding a repeated instrument to a song requires confirmation, except for `voc`, which may appear any number of times in one row.
- Every completed instrument move updates Firestore without a separate save action.
- An administrator can drag the handle at the left of a song row to reorder the instrument table, and the new order persists without a separate save action.
- An administrator can upload one original-recording MP3 per song and play it in a dialog; uploading a replacement removes the prior storage object after the new recording is saved.
- An administrator can replace a lyric-alignment MP3 and request a fresh ElevenLabs timing map without changing the active audio or saved timing edits when the replacement upload or alignment fails.
- Moving a lyric word's start earlier into the previous word shortens the previous word to the shared boundary, and moving its end later into the next word pushes that next word's start forward. Moving either boundary away from its neighbor preserves the existing gap.
- The lyric waveform centers a newly selected word and retains that center when zoom changes, but its horizontal scroll position remains fixed while either timing handle is being moved.
- An administrator can open a song-notes dialog from each instrument row, save or cancel edits, and see the empty pencil control become a labeled Notes button after content is saved.
- The instrument collection includes a draggable Notes tile that can occupy a performer slot or the Ableton tracks area; every assigned tile owns a unique ID, title, and note body, displays its title, and opens its own editor when clicked without changing the song’s general notes.
- Every song without saved player mixes receives editable `Vocals Mix` and `Instrument Mix` defaults inferred from its uploaded stem filenames.
- An administrator can change the stems in either default player mix and create, rename, reorder, or remove additional mixes.
- Changing player mixes downloads and decodes only the new mix's stems, and the selected-part menu contains only selectable stems in that mix.
- An admin can hide a mixer stem without deleting it, reorder mixer stems, or permanently remove a stem without changing rehearsal assets.
- An admin can upload MIDI and ZIP files as download-only mixer files. They never enter player mixes, but members can download them individually from the Download stems dialog.
- Once every active stem is ready, a member can download the live Learn, Practice, or Basic balance as a 16-bit WAV whose filename identifies the song, selected part when applicable, and mode.
- An admin can mark a stem as `BG mix`; it remains in playback and override editing but cannot appear in the selected-part menu or become the selected Learn/Practice stem.
- An admin can create, update, resize, and delete non-overlapping song annotations, while a viewer can use annotation buttons to seek without editing them.
- A viewer or administrator can choose NORMAL, LOOP, or STOP for selected-annotation playback. NORMAL plays through, LOOP returns to the annotation start, and STOP pauses at its end without blocking playback that starts or seeks beyond it.
- Space toggles play and pause throughout the mixer UI, resumes from the paused position, and does not replace spaces typed into annotation fields. Clicking a section during playback seeks to its start and continues playing.
- Clicking any song-section, previous-section, or next-section button in user or admin view selects a supported zoom level that places the section near the middle 60% of the visible timeline and centers the section whenever the song boundaries allow it.
- An admin can preview named MIDI markers as contiguous annotations, remove conflicting markers directly from the preview, and import the resolved set; saving requires an overwrite confirmation whenever the song already has annotations.
- Selecting a stem and `Learn Part` applies `featured` to that stem and `unfeatured` to the rest; `Practice Part` applies `muted` to the selected stem and `default` to the rest; `Listen` applies `default` to every stem.
- An admin can change a global stem state once and optionally override individual state fields for a specific stem; unspecified override fields continue to inherit the global value.
- Stem names default to the uploaded filename without its extension, are editable in the stem manager, and identify stems throughout the player. From the `xs` through `md` breakpoints, a selectable stem’s name is the select button label and the player uses a narrower controls column to preserve waveform width.
- An admin changing a live stem’s volume, pan, or mute stores that field under the stem’s currently effective state, while moving it back to the inherited value clears that field. Reloading the song restores the saved effective levels for every viewer.
- The song overrides inspector displays the same sparse override object that the player is currently using.
- Visiting `/parts/voc_1` shows all songs with files assigned to `voc_1`.
- New and legacy songs default to published. An administrator can unpublish a song without deleting any assets or stems, after which non-admins cannot see it in song, part, member, or assignment lists and receive an unavailable state at its direct URL.
- Creating a song creates all default parts.
- Uploading `IGA_voc1.mp3` suggests assignment to `voc_1`.
- Uploading `i_get_around_vox.pdf` suggests assignment to all vocal parts.
- Assigning one asset to multiple parts surfaces it correctly on every corresponding part page.
- Build passes locally.
- Visiting a song URL records its path, selection parameters, server-observed IP, coarse Vercel location, timestamp, and repeat-browser ID without exposing traffic data through Firestore client rules.
- Visiting `/admin/traffic` as an administrator shows browser return days and a searchable, sortable page-view history; non-admin API requests are rejected.
- The app can deploy to Vercel with Firebase environment variables.
- Creating a member captures first name, last name, display name, email, phone, and notes.
- An administrator can upload and crop a member headshot to a one-to-one square before saving. The processed JPEG is stored at `members/{memberId}/headshot.jpg` and its public URL is recorded on the member document.
- Creating a band generates a unique five-character code and supports adding/removing members.
- Moving a part saves a band-only change immediately in `bandSongArrangements`.
- `/members/[memberSlug]` derives the member's instrument and vocal buttons from the selected band's assignment matrix, without loading legacy asset accordions.
- Visiting a legacy `/assignments/[songSlug]` URL redirects to the canonical all-song assignment board.
- Hovering an assigned instrument or vocal while holding Control or Command reveals a “Go to part” link; selecting it opens the song player in a new tab with the correct mix, part stem, and member selected.
- An assignment without a playable matching stem displays a `?` badge, and adding or removing a playable stem updates that badge without refreshing the board.
- A playable `guit_a`, `guit_b`, `bass`, `keys`, `drums`, `guit_acoustic`, `sax`, or `accordion` stem without a matching band-member or Trax assignment appears as a faded, non-draggable icon in the Unassigned column and disappears as soon as its mapped instrument is assigned to either destination.
- A playable `voc_1` through `voc_5` stem without a matching vocal assignment appears as a faded vocal label in the Unassigned column. Administrators can double-click an empty member vocal box to restore that member’s default vocal part.

## 16. Clarifying Questions

1. Should `all/general/mix` files auto-assign to all parts or only all vocal parts by default?
2. Do you want this as a brand-new GitHub/Vercel repo, or nested inside an existing repo?
3. Do part page URLs need to be exactly `/parts/voc_1`, or should friendly aliases like `/joe` or `/parts/joe` exist later?

## 17. Stage / Setup Designer

Status: Approved for implementation v0.1

Date: 2026-08-02

### 17.1 Purpose

Add a signal-planning workspace to The Swell Parts where an administrator can arrange equipment, expose its physical inputs and outputs, connect those ports with real cables, and see the required cable parts list update with the diagram.

The first planned setup types are a home studio, a live rig, and a video-recording rig. A setup is a reusable plan, not a song and not a scaled architectural floor plan. Its canvas positions communicate approximate stage or signal-flow placement while its ports and cable runs describe the actual patch.

### 17.2 Goals

- Create, name, describe, save, reopen, rename, duplicate, and archive multiple setups.
- Build reusable equipment templates such as a microphone, Behringer X32, stage box, DI, camera, computer, or multichannel snake.
- Model regular, extension, and split analog snakes as one inventory item with two or three independently positioned endpoints and a fixed multicore trunk.
- Upload an optional image for each equipment template to Firebase Storage.
- Place any number of instances of a template on a React Flow canvas without re-uploading its image.
- Configure each node's input and output ports in a modal, including optional labels and visible numbering.
- Collapse nodes for a compact planning view, then expand them inline to inspect port labels, connector types, genders, specifications, and signal types.
- Connect one specific output port to one specific input port with a directional, animated, color-configurable cable edge.
- Describe both physical ends of every cable by connector type and gender.
- Estimate a cable length and record whether that run is already covered, must be rented, or must be bought.
- Map every setup node to a specific owned microphone, D.I., instrument, mixer, or other tagged unit when one has been selected.
- Map each cable run to a specific owned cable label when known, while retaining rent/buy/unplanned fulfillment states.
- Derive a live, route-aware parts list from the setup's cable edges so the diagram and list cannot drift apart.
- Preserve the complete graph and viewport in Firestore and restore the same working view later.
- Warn about physically or electrically suspicious connections while leaving an explicit escape hatch for unusual adapters and intentional exceptions.

### 17.3 Non-Goals for the First Release

- No to-scale stage drawing, room measurements, CAD features, or automatic cable routing around obstacles.
- No simultaneous multi-user editing or cursor presence.
- No electrical load, RF-frequency, network-bandwidth, gain-structure, or acoustic simulation.
- No automatic purchasing or rental-vendor integration.
- No event calendar or cross-event cable reservations.
- No automatic propagation of later template edits into already-saved setup nodes.
- No arbitrary image attachments on every setup instance; images belong to reusable equipment templates in the MVP.

### 17.4 Product Vocabulary

| Term | Meaning |
| --- | --- |
| Setup | One named and saved signal plan, such as `Home Studio` or `Live — Small Stage`. |
| Equipment template | A reusable library definition for a piece of equipment, its image, and its default ports. |
| Owned equipment unit | A specific physical item associated with a template, such as `SM58 #3` or `Radial JDI #1`, which can be assigned to one setup node. |
| Equipment node | A setup-specific snapshot of an equipment template with its own position and permitted port overrides. |
| Snake assembly | One physical multichannel snake represented by two linked endpoint nodes, or three endpoint nodes for a split snake. It remains one inventory and parts-list requirement. |
| Channel key | The stable route identity shared by every snake connector that carries the same channel. Matching keys propagate source labels across endpoints. |
| Port | A physical input or output on equipment. A port has a stable ID, direction, number, optional label, connector, and optional signal type. |
| Connector type | The physical interface family, such as XLR, 1/4-inch TS, 1/4-inch TRS, RJ45, BNC, HDMI, or USB-C. |
| Cable end | The plug or socket on one end of a cable. It has a connector type and gender and must mate with the attached equipment port. |
| Cable run | One physical cable represented by one React Flow edge between two ports. One cable may carry multiple channels, as with an AES50-over-Cat5e run. |
| Parts list | A live view derived from cable runs, with one route-aware row per required physical cable and an optional grouped summary. |

The interface should call edges **cables** or **cable runs**, not connectors. `Connector` is reserved for a cable end or equipment jack so that phrases such as `XLR female → XLR male cable` remain unambiguous.

### 17.5 Routes and Access

| Route | Purpose |
| --- | --- |
| `/setups` | Setup library with create, open, duplicate, rename, and archive actions. |
| `/setups/[setupId]` | Full setup editor with equipment library, canvas, selected-item inspector, and parts list. |
| `/setups/equipment` | Reusable equipment-template library and template editor. |

The MVP is admin-only for both reads and writes because setups can expose internal equipment and inventory details. A later read-only mode may be added for signed-in band members without making setups public-by-URL.

`Setups` appears as a top-level navigation item for administrators. The canvas is desktop-first but its parts list and read-only diagram must remain usable on a phone. Editing on a phone is supported for simple field changes but is not the primary authoring experience.

### 17.6 Core Workflows

#### Create and duplicate a setup

1. From `/setups`, choose `New setup`.
2. Enter a required name and optional description.
3. Start with an empty canvas or duplicate an existing setup.
4. A duplicate receives a new setup ID, appends `Copy` to the source name, retains the source description, graph, cable details, and viewport, and reuses the same equipment images.
5. The duplicate records `sourceSetupId` for provenance but is independent after creation.

#### Add equipment

1. Open the equipment drawer from the editor.
2. Search or filter reusable templates.
3. Click a template to add it automatically, or drag it from the equipment list and drop it at an exact canvas position.
4. The new node snapshots the template name, image reference, port definitions, and display settings. Its resting view is an image-first compact square or short rectangle with triangular input and output handles on opposite sides; expanding it reveals the full labeled patch card.
5. A node may be renamed or have its ports overridden without changing the reusable template.

An administrator can also create a new equipment template from the drawer: enter its name, optional manufacturer/model/category/notes, upload an image, and define inputs and outputs. Uploads show progress and validation errors. Accepted MVP formats are JPEG, PNG, and WebP up to 10 MiB each. From a node's detail modal, an administrator can drop or browse for a replacement icon, drag and zoom a one-to-one crop, and save a 512 × 512 WebP. The same modal accepts multiple uncropped front, rear-panel, port, or control-surface detail photos and displays them in an inline inspection gallery. Saving updates the reusable equipment definition and the current node's icon snapshot; other existing setup icon snapshots remain unchanged until deliberately replaced.

#### Configure equipment ports

Double-clicking a node or choosing `Edit equipment` opens a modal with:

- Node name and optional notes.
- Optional image inherited from the template.
- `Show port numbers` and `Show port labels` toggles, stored per node.
- Separate Inputs and Outputs sections.
- Bulk `Number of inputs` and `Number of outputs` controls that add or remove sequential ports.
- A row for each port with a stable ID, display number, optional label, connector type, connector gender, and optional signal type.
- Reordering controls that work with keyboard and pointer input.

Inputs render on the left and outputs on the right by default. In compact view, each physical port remains a distinct triangular React Flow handle, with dense banks using smaller evenly distributed triangles. Numbers are one-based within each direction. A label never replaces the stable port ID. Reducing the count or deleting a port that has a cable attached requires confirmation and identifies every cable that will also be removed.

#### Configure multichannel snakes

An equipment definition can declare `equipmentKind: "snake"` or `"split-snake"`. A regular or extension snake has two physical endpoints. A split snake has one Side A and two matched Side B endpoints, normally FOH and monitors. The definition stores its fixed physical length, routed channel count, endpoint labels/styles, and exact connector banks.

Every snake port stores an `endpointId` and a `channelKey`. Connectors sharing one channel key are physically joined inside the snake. Connecting `Guitar A` to Side A channel 1 therefore labels every paired connector `Snake ch 1 (Guitar A)`. In a split snake, both Side B channel 1 outputs receive that carried label. Separate send and return paths use different key prefixes. Expanded SIGNAL nodes keep each input's configured number and label as its primary text, but a connected input replaces the less-useful technical subtitle with a derived upstream history such as `cron mic → BOX_A 2 →`. The history begins at the source and includes each traversed snake assembly plus channel; it never renames the input and is never stored separately from the graph. Unconnected inputs and output ports retain the connector, gender, specification, and signal-type subtitle.

Adding a snake to a setup creates two or three independently movable React Flow nodes joined by one or two thick, non-editable internal trunk edges. The trunk shows channel count and fixed length, does not animate like a patch cable, and never becomes another cable requirement. External patch cables remain normal selectable edges and determine the derived parts list.

All endpoint nodes share an `assemblyId`, fulfillment source, and exact inventory asset. The Gear list and inventory validator treat the assembly as one physical item. Deleting any endpoint removes the full assembly after confirming its external cables.

#### Connect equipment

1. Drag from a specific output handle to a specific input handle.
2. The app validates direction, port capacity, connector mating, and optional signal-type compatibility.
3. If the connection is permitted, create a directional cable edge and open its editor.
4. Prefill each cable end so it mates with the connected equipment port. For example, an XLR-male microphone output receives an XLR-female cable end.
5. Configure the cable name, end A and end B, optional signal type/channel capacity, color, estimated length, length unit, fulfillment status, and notes.

The normal rule is one cable per physical port. A fan-out must be modeled with an explicit splitter, patch panel, or other equipment node. Suspicious connector or signal combinations show a warning. An administrator may choose `Allow exception` and enter a short reason; exceptions remain visibly marked on the canvas and parts list.

Double-clicking a cable or choosing `Edit cable` opens the same editor. A selected cable can be reconnected to another compatible handle. Deleting a cable immediately removes its parts-list requirement after confirmation.

Selecting a cable reveals draggable grips at its source and destination. Dragging either grip to another compatible unoccupied port repatches the existing cable instead of creating a new one. The edge ID, color, length, fulfillment, assigned inventory label, and notes remain unchanged. The moved physical cable end must mate with the new equipment jack; an incompatible or occupied port rejects the drop and leaves the original route intact.

#### Build the parts list

The parts-list panel updates from the in-memory edge array as cables are added, edited, reconnected, or removed. It provides:

- One detailed row per cable run.
- Cable description in `end A → end B` form.
- `From` equipment and port.
- `To` equipment and port.
- Estimated length and unit.
- Fulfillment status: `Unplanned`, `Owned`, `Rent`, or `Buy`.
- Optional inventory match, exception indicator, and notes.
- A link from a row to select and center its cable on the canvas.
- A grouped summary by cable-end specification and length for packing or rental counts.

The parts list is not stored as a second editable collection. It is always derived from cables, while fulfillment decisions and optional inventory assignments live on their cable edges.

Example derived row:

```text
XLR female → XLR male · Vocal 3 / Output 1 → Stage Box / Input 3 · 25 ft · Rent
```

#### Save and restore

- The editor keeps a controlled in-memory graph and displays `Unsaved`, `Saving`, `Saved`, or `Save failed`.
- The MVP uses an explicit `Save` action so every drag event does not become a Firestore write.
- Leaving with unsaved changes prompts the administrator.
- A small browser-local recovery draft protects against an accidental refresh, but Firestore remains the source of truth.
- Saving strips transient React Flow state such as selection, dragging, measured dimensions, and hover state.
- A save writes one versioned graph snapshot containing nodes, edges, and viewport.
- `revision` prevents one browser tab from silently overwriting a newer save from another tab. A conflict offers reload or save-as-duplicate rather than silently merging graphs.

### 17.7 Canvas and Interaction Requirements

- Use the current `@xyflow/react` package and import its required stylesheet.
- Use a controlled React Flow with custom `equipment` nodes and custom `signalCable` edges.
- Every port renders as a uniquely identified React Flow `Handle`; an edge persists the matching `sourceHandle` and `targetHandle` IDs.
- After a modal adds, removes, reorders, or repositions handles, update React Flow's node internals before relying on edge geometry.
- The default cable path is `smoothstep`, with an arrow marker at the target and a subtle repeating motion in the source-to-target direction.
- Each cable persists its own accessible color. Color is never the only indication of direction, selection, warning, or fulfillment state.
- Honor `prefers-reduced-motion`: stop the repeating animation while retaining the arrow marker and clear source/target labels.
- Provide zoom in/out, fit view, minimap toggle, snap-to-grid toggle, delete, and selection controls.
- Node and cable modals must be fully keyboard usable. Handles require useful ARIA labels such as `Stage Box, input 3, XLR female`.
- Prevent the browser context menu from being the only path to any action.
- On smaller screens, the canvas and parts list switch between tabs rather than forcing an unusably narrow split view.

### 17.8 Connection Rules

Connection validation uses these rules in order:

1. A source must be an output port and a target must be an input port.
2. Source and target cannot be the same physical port.
3. Each physical port accepts at most one cable in the MVP.
4. The cable end connector type must match the connected equipment port's connector type unless an exception is recorded.
5. For gendered connector families, the cable end and equipment port normally have opposite genders. `none` is used for genderless or unspecified connectors.
6. If both ports declare a signal type, incompatible families produce a warning or require an exception.
7. End A and end B may differ, allowing real adapter cables such as XLR-to-TRS.
8. Connector order is normalized only for inventory matching; the source-to-target orientation is preserved for display and signal direction.

Initial connector types should include XLR, Combo XLR/TRS, 1/4-inch TS, 1/4-inch TRS, 3.5 mm TS, 3.5 mm TRS, RCA, speakON, RJ45, BNC, HDMI, USB-A, USB-B, USB-C, optical/TOSLINK, MIDI DIN, IEC, Edison, and Other. RJ45 is the connector; Cat5e/Cat6 is stored as optional cable construction/specification. The catalog must not collapse 1/4-inch TS and TRS into one type.

`Combo XLR/TRS` is a fixed-female, port-only connector type. Its port snapshot accepts either an XLR male cable end or a 1/4-inch TRS male cable end. A cable never has a combo end itself; each cable inventory item continues to record the actual XLR or TRS plug it carries.

Initial signal types should include microphone, instrument, analog line, speaker-level, digital audio, network/control, video, MIDI, power, and Other. Signal type is advisory in the MVP; physical connector compatibility is authoritative unless overridden.

### 17.9 Firestore Data Model

The setup metadata and the serialized graph are separate documents. This keeps setup-library queries small while retaining one atomic graph snapshot for save/restore.

#### `setups/{setupId}`

```ts
{
  name: string;
  description?: string;
  status: "active" | "archived";
  sourceSetupId?: string;
  graphSchemaVersion: 1;
  revision: number;
  nodeCount: number;
  cableCount: number;
  createdBy: string;
  updatedBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

#### `setups/{setupId}/graphs/current`

```ts
{
  schemaVersion: 1;
  revision: number;
  nodes: SetupNode[];
  edges: CableEdge[];
  viewport: {
    x: number;
    y: number;
    zoom: number;
  };
  updatedAt: Timestamp;
}
```

The graph is a versioned, JSON-compatible projection of React Flow's nodes, edges, and viewport, not an unfiltered dump of internal component state. Normal setup saves write the setup metadata and `graphs/current` snapshot in one atomic batch or transaction.

Firestore documents have a 1 MiB hard limit. The client should measure the encoded graph before saving and show a warning at 750 KiB. If real setups approach that threshold, migrate graph nodes and edges to subcollections without changing the setup metadata contract. Uploaded images never live inside the graph document.

#### `equipmentTemplates/{templateId}`

```ts
{
  name: string;
  definitionKind: "equipment" | "cable";
  manufacturer?: string;
  model?: string;
  category?: string;
  notes?: string;
  image?: {
    filename: string;
    contentType: "image/jpeg" | "image/png" | "image/webp";
    size: number;
    storagePath: string;
    downloadUrl: string;
  };
  detailImages?: Array<{
    filename: string;
    contentType: "image/jpeg" | "image/png" | "image/webp";
    size: number;
    storagePath: string;
    downloadUrl: string;
  }>;
  cableEnds?: {
    end1: ConnectorSnapshot[];
    end2: ConnectorSnapshot[];
  };
  ports: EquipmentPort[]; // directional equipment ports; empty for cable definitions
  needsPowerSource: boolean;
  needsPowerAdapter: boolean; // implies needsPowerSource
  showPortNumbers: boolean;
  showPortLabels: boolean;
  version: number;
  status: "active" | "archived";
  createdBy: string;
  updatedBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

Deleting a definition removes it from the active catalog by archiving its definition record so saved setup snapshots never lose their media. The delete confirmation lists every planned or physical inventory item linked to that definition. Confirming permanently deletes those linked inventory items and their check-in history, removes them from purchase orders and public label lookup, and clears their exact-asset assignments from saved setups. Existing setup nodes retain their definition snapshots. Definitions remain editable after inventory items have been linked so shared product, port, image, and cable-end information can be corrected without recreating the items.

An equipment definition uses directional `EquipmentPort` inputs and outputs and may appear as a draggable setup node. A cable definition is bidirectional and instead has exactly two logical ends, `end1` and `end2`. Each end contains one or more `ConnectorSnapshot` records. One connector per end is the default; fan-outs, insert cables, and other splits add a second, third, or later connector to either end. For example, a standard XLR cable can store End 1 `[XLR female]` and End 2 `[XLR male]`, while a split cable can store End 1 `[XLR male]` and End 2 `[TRS male, TRS male]`.

The setup library separates **Gear** from **Cables & Breakouts**. Direct signal edges remain the fastest representation for an ordinary run when only compatible connectors and required length matter. Any cable definition can also be placed as a compact cable-assembly node when its exact identity or connector sequence matters. One-to-one cable nodes make extensions and adapters explicit; multi-ended definitions appear as breakout cables. Placed cables can connect directly to compatible placed cable connectors, so a logical signal path can contain chains such as `[XLR-F + XLR-F] → TRS-M` followed by `TRS-F → TRS-M`.

The larger connector bank of a breakout is oriented as the input side and receives automatic Left and Right labels when it contains exactly two legs; the single TRS side is labeled Stereo. For one-to-one cables, the female end is preferred as the input side when the definition makes that orientation unambiguous. A connector-join edge can belong to both neighboring cable nodes, but only the output-side primary membership owns each physical cable's definition, fulfillment, measured length, and inventory assignment. Runs, grouped summaries, setup cable counts, and inventory matching therefore report every placed cable exactly once. STAGE shows every placed cable as a movable physical object. An ordinary placed cable is measured from its node to its output-side connection; a breakout requirement uses its single-side path plus the longest branch path and one service-slack allowance.

#### `EquipmentPort`

```ts
type PortDirection = "input" | "output";
type ConnectorGender = "male" | "female" | "none";

type ConnectorSnapshot = {
  typeId: string;
  label: string;
  gender: ConnectorGender;
  specification?: string; // for example Cat6, 110 ohm, or 4-pole
  acceptedCableTypeIds?: string[]; // port-only compatibility, such as XLR or TRS on a combo jack
};

type EquipmentPort = {
  id: string; // stable UUID, never derived from the mutable label or number
  direction: PortDirection;
  number: number;
  label?: string;
  connector: ConnectorSnapshot;
  signalType?: string;
  channelCapacity?: number;
  endpointId?: string; // snake side containing this connector
  channelKey?: string; // shared internal route, for example channel-1
};
```

#### `EquipmentTransportTopology`

```ts
type EquipmentKind = "device" | "snake" | "split-snake";

type EquipmentTransportTopology = {
  kind: "snake" | "split-snake";
  length?: number;
  lengthUnit: "ft" | "m";
  channelCount: number;
  endpoints: Array<{
    id: string;
    label: string;
    style: "box" | "fan" | "tail";
  }>;
};
```

#### `SetupNode`

```ts
type SetupNode = {
  id: string;
  type: "equipment";
  position: { x: number; y: number };
  zIndex?: number;
  data: {
    templateId?: string;
    templateVersion?: number;
    equipmentKind?: EquipmentKind;
    transport?: EquipmentTransportTopology;
    assemblyId?: string;
    transportEndpointId?: string;
    transportEndpointLabel?: string;
    transportPrimary?: boolean;
    transportChannelLabels?: Record<string, string>; // derived display cache
    cableAssembly?: {
      definitionId: string;
      definitionVersion: number;
      ends: CableDefinitionEnds;
      inputEnd: "end1" | "end2";
      outputEnd: "end1" | "end2";
      color: string;
    };
    name: string;
    notes?: string;
    image?: {
      storagePath: string;
      downloadUrl: string;
      contentType: string;
    };
    ports: EquipmentPort[];
    needsPowerSource: boolean;
    needsPowerAdapter: boolean; // implies needsPowerSource
    showPortNumbers: boolean;
    showPortLabels: boolean;
  };
};
```

#### `CableEdge`

```ts
type CableEdge = {
  id: string;
  type: "signalCable";
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  animated: true;
  data: {
    name?: string;
    color: string;
    endA: ConnectorSnapshot;
    endB: ConnectorSnapshot;
    signalType?: string;
    channelCapacity?: number;
    cableSpecification?: string;
    estimatedLength?: number;
    lengthUnit: "ft" | "m";
    fulfillment: "unplanned" | "owned" | "rent" | "buy";
    inventoryItemId?: string;
    notes?: string;
    exception?: {
      reason: string;
    };
    cableDefinitionId?: string; // primary leg of one placed physical cable
    cableDefinitionVersion?: number;
    cableEnds?: CableDefinitionEnds;
    cableAssemblyLegs?: Array<{
      nodeId: string;
      portId: string;
      primary: boolean;
    }>;
  };
};
```

React Flow presentation fields such as edge `style` and `markerEnd` are derived from `data.color` and direction at render time rather than duplicated in Firestore.

#### `connectorTypes/{connectorTypeId}`

```ts
{
  label: string;
  family: string;
  usesGender: boolean;
  defaultSignalTypes: string[];
  sortOrder: number;
  status: "active" | "archived";
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

Equipment ports and cable ends retain a label snapshot so archived or renamed catalog entries do not make old setups unreadable.

#### `cableInventory/{inventoryItemId}`

```ts
{
  name: string;
  endA: ConnectorSnapshot;
  endB: ConnectorSnapshot;
  cableSpecification?: string;
  length: number;
  lengthUnit: "ft" | "m";
  quantityOwned: number;
  owner?: string;
  condition?: "good" | "repair" | "retired";
  notes?: string;
  status: "active" | "archived";
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

The inventory model uses one quantity record for interchangeable cables of one specification and length, such as `4 × 25 ft XLR female → XLR male`. The current setup's parts list compares required runs with owned quantities and lengths; it does not reserve stock across different saved variants. Individually tagged cable assets may be added later without replacing the quantity model.

### 17.10 Firebase Storage

Equipment icons and reusable detail photos use unique immutable paths:

```text
setup-designer/equipment/{templateId}/{imageId}-{sanitizedFilename}
```

Storage rules allow admin reads and writes for setup-designer images, limit each upload to 10 MiB, and allow only JPEG, PNG, or WebP. Setup duplication copies Firestore references and never duplicates image bytes. Archived templates retain their current and historical referenced images; permanent cleanup requires a later reference audit.

### 17.11 React Flow Technical Fit

React Flow directly supports the required primitives:

- Custom nodes can render arbitrary equipment content and any number of `Handle` components.
- Multiple same-direction handles are distinguished with unique IDs, which map to each edge's `sourceHandle` and `targetHandle`.
- Dynamic port-count changes require `useUpdateNodeInternals` so connected paths are recalculated.
- Edges support `animated`, per-edge styles, labels, reconnecting, and arrow markers.
- A custom edge built on `BaseEdge` and `getSmoothStepPath` can keep the standard interaction target while providing clearer directional animation, warnings, and labels.
- `ReactFlowJsonObject` is the library's JSON-compatible `nodes`, `edges`, and `viewport` shape. The saved graph follows that structure but persists only stable application fields.
- `isValidConnection` handles fast pre-connection checks; the cable editor performs the fuller domain validation before commit.

Use an application-level controlled state reducer for nodes, edges, dirty state, and future undo/redo. Do not put the entire graph behind a component subscription that causes every node to rerender on every small change.

### 17.12 Error and Empty States

- `/setups` has a useful empty state with `Create first setup` and a short explanation.
- An empty setup opens with the equipment drawer prompt and basic canvas instructions.
- Firebase-not-configured mode may render a non-editable sample setup, but it must not imply that Save succeeded.
- Image upload failure retains the equipment form and offers retry.
- Save failure retains the dirty local graph and offers retry or JSON download for recovery.
- A missing template does not break existing setup nodes because node data is snapshotted.
- A missing image renders an equipment-category placeholder without hiding ports.
- Invalid ports, unresolved exceptions, and inventory shortages remain visible in both the canvas and parts list.

### 17.13 MVP Delivery Phases

#### Phase 1: Domain and library

- Add `@xyflow/react` and its stylesheet.
- Add TypeScript domain types and Firestore converters.
- Add admin-only Firestore and Storage rules.
- Add setup list/create/rename/archive/duplicate flows.
- Add connector catalog and equipment-template library with image upload.

#### Phase 2: Canvas and equipment nodes

- Add the controlled React Flow editor, viewport persistence, controls, and responsive shell.
- Add equipment drawer and reusable custom node.
- Add port modal, numbering/label toggles, dynamic handles, and safe connected-port deletion.

#### Phase 3: Cables and parts list

- Add port-capacity and compatibility validation.
- Add directional animated custom cable edges with per-cable colors.
- Add cable editor, length, fulfillment, exceptions, reconnecting, and deletion.
- Add live detailed and grouped parts-list views.

#### Phase 4: Persistence and hardening

- Add normalized graph serialization, explicit save, local recovery, revision conflicts, and duplicate-from-saved behavior.
- Add reduced-motion, keyboard, focus, ARIA, phone read-only, and failure-state QA.
- Add print-friendly parts list and CSV export if schedule permits.
- Run typecheck, lint, production build, Firebase rules tests, and a representative saved-graph round trip.

#### Phase 5: Inventory matching

- Finalize quantity-record versus individually tagged cable inventory.
- Add cable inventory CRUD, matching by ends/specification/minimum length, allocation within one setup, and shortage summaries.
- Keep manual `Owned`, `Rent`, and `Buy` statuses available when no inventory record is assigned.

### 17.14 Acceptance Criteria

- An administrator can create `Home Studio`, give it a description, reopen it, rename it, duplicate it as an independent variant, and archive it.
- An administrator can create a `Behringer X32` equipment template with an image and multiple numbered/labeled input and output ports.
- The same equipment template can be added to multiple setups without a second image upload.
- Editing an equipment instance does not unexpectedly mutate its reusable template or other instances.
- A node can display numbers, labels, both, or neither while retaining accessible port names.
- Every node preserves its collapsed or expanded state; expanded nodes show the accepted connector and signal details for each input and output.
- Every input/output handle has a stable unique ID, and save/restore reconnects every cable to the same physical port.
- Removing a connected port identifies and confirms deletion of its affected cable runs.
- Dragging from `Vocal 3 / Output 1` to `Stage Box / Input 3` creates one directional cable and one live parts-list row.
- A cable can have different connector types or genders on each end, its own color, an estimated length, notes, and an `Owned`, `Rent`, or `Buy` state.
- Either end of an existing cable can be repatched to a compatible unoccupied port without losing the cable's identity or metadata.
- SIGNAL cables stay static at rest; their hover/focus motion and arrow agree on source-to-target direction, and reduced-motion mode removes the animated dashes without obscuring direction.
- A second cable cannot silently occupy an already-used physical port.
- Physically suspicious connections are blocked or visibly overridden with a saved reason.
- Clicking a parts-list row selects and centers the corresponding cable, and editing the cable immediately updates that row.
- The grouped parts list reports correct cable counts without replacing the route-level rows.
- Saving and reloading preserves setup metadata, node positions, port definitions, cable endpoints, cable settings, and viewport.
- Opening the same revision in two tabs cannot silently overwrite a newer saved revision.
- Duplicating a setup duplicates its graph and cable requirements but does not duplicate Firebase Storage objects.
- Normal MVP-size diagrams stay below the graph warning threshold and save within Firestore's document limit.
- Only administrators can read or mutate setup, equipment, connector-catalog, inventory, or setup-image data in the proposed MVP.

### 17.15 Resolved Product Decisions

Approved on 2026-08-02:

1. Every uploaded node becomes a reusable equipment template. Setup nodes snapshot the template so old designs stay stable.
2. A physical port accepts one cable. Fan-out requires an explicit splitter, patch panel, or similar node.
3. Individually identifiable equipment can be labeled and assigned from the first release. Cable runs can also record a specific owned-cable label; structured quantity inventory, automatic matching, and shortage allocation remain Phase 5 work.
4. Setup diagrams, equipment templates, connector types, inventory, and images are admin-only.
5. The editor uses explicit Save with a dirty-state warning and browser-local recovery.
6. Canvas placement represents approximate signal flow or stage position, not a measured floor plan.
7. Suspicious connections may be saved only as visible exceptions with a reason.
8. 1/4-inch TS and TRS remain distinct connector types. RJ45 is the connector type and Cat5e/Cat6 is a separate cable specification.
9. The MVP launches with the in-app parts list. Print and CSV remain Phase 4 stretch work.

## 18. Unified Stage Operations and Gear Tracking Blueprint

Approved on 2026-08-03. This section extends the setup designer into a linked Stage Plot, Signal Router, and Gear Tracker. Where this section conflicts with the earlier Section 17 assumptions about approximate placement, quantity-only cable inventory, or one template image, this section takes precedence.

### 18.1 Product Model

One setup is the shared source of truth for three connected views:

- Stage Plot: scaled physical positions, equipment footprints, groups, waypoints, cable corridors, and measured cable requirements.
- Signal Router: readable logical topology with exact ports, signal direction, expandable groups, and drill-through equipment details.
- Gear Tracker: fulfillment, individually tagged physical assets, ownership, providers, containers, last-known location, packing verification, shortages, and exports.

The key separation is:

1. A `GearDefinition` describes a model or generic kind of item.
2. A `SetupItem` asks for that kind of item in one setup.
3. An `Assignment` says whether an owned asset, an outside provider, or a purchase fulfills the requirement.
4. An `InventoryAsset` represents one real QR-labeled object owned or tracked by The Swell.
5. An `InventoryCheckIn` records where an asset was directly observed at a particular time.

Duplicating a setup creates new setup-item identities while preserving the referenced physical asset IDs. Duplicate and swap changes the assignment without changing the requirement, stage position, ports, cables, or routes.

### 18.2 Stage and Signal Positions

Implementation status, 2026-08-06: setup workspaces now switch directly between `SIGNAL` and `STAGE`. Existing signal nodes migrate to independent saved stage positions and footprints on a 40 × 24 ft scaled floor, each view retains its own saved viewport, and moving an item in STAGE does not move its logical SIGNAL node. A selected equipment item that appears in both views remains selected by its shared setup-node identity when switching between SIGNAL and STAGE, while view-specific selections such as stage-only items, areas, and waypoints clear when they have no counterpart. Equipment definitions and setup-node snapshots include `showInSignalView`; definitions without ports default to STAGE-only, and administrators can override visibility from the definition or node editor. Each STAGE item persists exact width and depth, arbitrary clockwise rotation, and one shared input plus one shared output anchor with a configurable side and along-side offset. Administrators enter physical dimensions in inches and placement in feet. React Flow retains every exact logical port handle, but overlaps input handles at the physical IN anchor and output handles at the physical OUT anchor for stage routing and measurement. A stage may additionally persist an ordered polygon perimeter inside its rectangular measurement bounds. The Blender bridge can replace the stage bounds and perimeter from one selected mesh while preserving the setup's gear, cables, areas, waypoints, and viewports.

Equipment definitions can also own a separate cropped overhead STAGE image in addition to their square SIGNAL icon and reusable detail-photo gallery. The crop aspect ratio comes directly from the setup item's physical width and depth. Both the SIGNAL and STAGE image editors can start from either existing diagram image, any stored or newly pending detail photo, a web reference photo, a photo of the assigned inventory asset, or a newly uploaded file. Preview viewports cap both width and height while preserving the photo's aspect ratio so very tall or wide crops remain usable inside the edit modal. Transparent PNG and WebP pixels remain transparent through the STAGE crop/export path; image-backed nodes omit the rectangular backing card and use alpha-aware silhouette highlighting for hover, focus, and selection while retaining an invisible physical bounding box for dragging, scaling, and cable anchors. Opaque source photos naturally retain their own rectangular pixels. A resting STAGE plot shows only each scaled overhead object and the cord paths; names, dimensions, rotation, anchor descriptions, and STAGE-only status appear on rollover or keyboard focus. Microphone-signal routes render at 2 px at rest. Every route continues from its boundary anchor to the equipment center beneath the overhead image, so inputs visibly enter their destination and outputs visibly leave their source without drawing over the object. Waypoint markers use a compact 24 px visual inside a 44 px interaction target and sit below the cable layer, allowing every cord to cross visibly over its waypoint. Hovering or focusing a cable in either the STAGE plot or cable list highlights the matching representation, scrolls the list row into view when needed, and adds a motion-safe animated trace to the route. Hovering or focusing STAGE gear activates the Gear tab, scrolls its equipment row into view, and highlights the matching row. Cable-length labels appear only for the selected cable. SIGNAL connections likewise remain static at rest and animate their directional dashes only while hovered or focused. Hovering a SIGNAL connection activates the Runs tab and highlights its matching route row; hovering a SIGNAL gear node activates the Gear tab and highlights its matching equipment row, including a shared row for multi-node transport assemblies. Independent local STAGE viewing toggles hide or show cords and routing waypoints separately, preserving route data and measurements in all four visibility combinations. The Stage layout inspector edits the stage's rectangular measurement bounds and manages named, dimensioned rectangular areas such as drum risers and side-stage zones. An optional synced polygon perimeter changes the rendered floor shape inside those bounds. Areas persist their own position and footprint, render behind equipment, and remain draggable without affecting signal or cable topology. Left-dragging empty STAGE space draws a partial-overlap selection box around gear and areas, Shift-drag adds another boxed group, and dragging any selected item moves the full selection. Space-drag, middle-drag, and right-drag retain canvas panning. Both SIGNAL and STAGE zoom to 4×; SIGNAL placement uses a 4-unit subgrid and STAGE placement uses quarter-foot increments for precise dragging. Groups, direct resize handles, in-app polygon editing, and PDF rider export remain later work.

Every setup node can store both:

```ts
{
  stagePosition: { xFeet: number; yFeet: number; widthFeet?: number; depthFeet?: number };
  diagramPosition: { x: number; y: number };
}
```

The Stage Plot owns physical truth and cable measurement. The Signal Router owns readable logical arrangement. Moving a node in the signal view never changes required cable length.

Groups such as Position 1 or Stage-right rack have a physical footprint and summary on the Stage Plot. The same group can expand into its constituent equipment nodes in the Signal Router.

#### Blender equipment integration (2026-09-07)

Implemented locally: setup-scoped pairing, transactional spatial reads/writes, explicit placement/catalog dimension corrections, browser live reception and draft merging, Blender add-on v0.2.0 with nonblocking HTTP, attachments, procedural gear/performer proxies, and optional automatic synchronization. The existing stage-outline bridge retains its separate operation and authorization. Delivery and limitations are tracked in `blender_integration.md`; wire details are in `tools/blender/CONTRACT.md`, and user instructions in `tools/blender/README.md`.

Setup-node data may persist optional `stage3d: { schemaVersion: 1; elevationFeet: number; pitchDegrees: number; rollDegrees: number; footprintMode: "physical" | "custom"; dimensionOverride?: true; attachment?: { parentNodeId: string; offsetMeters: { x: number; y: number; z: number }; rotationXYZDegrees: { x: number; y: number; z: number } } }`. Graph schema remains version 2. Absent state means zero elevation/tilt and a custom footprint; no backfill is required. Valid state survives serialization and 2D edits. Malformed optional legacy state is omitted; new API writes are validated strictly. `dimensionOverride` identifies an explicit placement correction, including endpoint measurements that must not inherit whole-assembly product dimensions.

Existing `stagePosition` owns horizontal position, clockwise heading, unrotated footprint, and anchors. `data.physicalDimensions` is the placement's inch-based size snapshot, distinct from its operating footprint. The wire format uses meters and footprint centers. The calibrated horizontal stage maps website +Y toward the audience and Blender +Y backstage. Explicit imported positions and small footprints are neither snapped nor clamped. Deliberate browser drag operations retain their normal interaction constraints.

Dimension writes have two scopes: update this placement, or correct its reusable definition and this placement together with expected-version protection. Definition corrections increment the definition version and leave other existing placements unchanged. The placement's general `templateVersion` is retained because a dimension-only correction does not refresh ports/images. A physical footprint uses a top-down projection of the canonical box before heading; a custom footprint remains independent. Both preserve placement center on resize. Rotation alone does not imply a size correction. Catalog changes remain explicitly reviewed even in automatic mode. Source provenance records measured versus modeled estimates.

Attachments identify a separate parent placement and rigid local transform in meters and XYZ Euler degrees. Moving/rotating a parent carries descendants in both editors; explicit child movement updates its relative transform. Parent scale does not resize child gear. Missing parents detach their children; cycles and missing newly assigned parents are rejected by the API. Spatial writes preserve signal layout, ports, connections, and inventory assignments and recompute derived cable lengths.

`POST /api/setups/{setupId}/blender-sessions` verifies the Firebase ID token and administrator account, then issues an eight-hour setup-scoped credential with a separate definition-correction permission. `DELETE` revokes an owned session. `blenderSyncSessions` stores the secret hash, actor, setup, permissions, expiry, and revocation state. `GET/PATCH /blender-items` validates sessions and revisions. Mutations atomically write setup state, optional definition changes, `setups/{id}/blenderMutations/{mutationId}` receipts, and optional `equipmentTemplates/{id}/dimensionCorrections/{mutationId}` history. Exact retries return the original acknowledgement without another write. These server-managed collections remain inaccessible to direct client writes under existing rules.

The desktop workspace has a bounded viewport height with independently scrolling side panels so Fit can frame the whole stage. Browser listeners reconcile saved snapshots with a retained draft/base; independent changes merge and conflicting values require explicit selection. Draft recovery retains its base snapshot locally. Optional website autosave waits for an edit pause and stops on errors. Blender polls every three seconds while clean and sends completed placement changes after a one-second debounce, with bounded network retries; dimension changes always wait for review. Credentials remain in memory and are not stored in the `.blend`. Reopen/reconnect requires a fresh pull and optional re-enabling of automatic mode.

### 18.3 Cable Routes and Waypoints

Implementation status, 2026-08-06: administrators can add shared stage waypoints, append or remove them from a selected cord in route order, drag them on the scaled plot, and add source drop, destination drop, and service-slack allowances. STAGE renders orthogonal physical routes and recalculates required lengths in both STAGE and SIGNAL plus the cable summary. Corridor lane offsets, cable-shortage matching, route reordering controls, and automatic snake suggestions remain later work.

A setup cable connects exact source and target ports and stores an ordered list of physical route points. Equipment nodes, groups, and dummy routing waypoints can all be route points.

Required length is calculated from orthogonal stage-coordinate segments plus vertical drops and service slack. Shared waypoint pairs form cable corridors. Cables in the same corridor render with stable visual offsets that do not change physical length.

Moving one waypoint recalculates every cable containing it. If an assigned physical cable becomes too short, the setup flags the assignment and offers another compatible owned asset, outside supply, or purchase.

### 18.4 Gear Definitions, Icons, Detail Photos, and Asset Photos

Images have three distinct purposes:

- A `GearDefinition` has one transparent PNG or WebP icon for the Stage Plot, Signal Router, compact lists, and generic external requirements.
- A `GearDefinition` can have several reusable JPEG, PNG, or WebP detail photos showing the product front, rear panel, ports, and controls. These help an administrator verify a signal-flow definition even when no physical owned asset has been assigned.
- An `InventoryAsset` has several JPEG or WebP documentary photos of the actual physical object, including front, back, ports, serial label, QR label, case, wear, damage, and identifying marks.

Duplicated setups reference definition media rather than copying image bytes. Two otherwise identical microphones can share one icon and reusable product-detail gallery while retaining different physical photo galleries.

The definition icon editor accepts drag-and-drop or file browsing. Clicking the current icon opens a square crop interface with pan and zoom controls. The client exports a 512 × 512 WebP, stores it at an immutable equipment-image path, updates the definition, and snapshots that version onto the node being edited.

The node detail modal also provides an inline inspection gallery. Administrators can add up to twelve reusable detail photos, select thumbnails for a larger view, and retain AI-imported web references as a separately labeled source. When a node is assigned to a tagged asset, that asset's documentary photos can later appear in the same viewer as a separate source without being copied into the definition.

Power requirements are lightweight dependencies on a reusable `GearDefinition`, each `InventoryAsset`, and the setup-node snapshot. **Needs power source** marks equipment that must remain within reach of a power source. **Needs power adapter** implies the first requirement and additionally means that a separate adapter travels with the item. The individual asset editor places both switches directly after **Stage only**; an asset initially inherits its definition defaults, then saves its own explicit values. A setup instance may separately override the definition defaults without changing other uses of the same definition. SIGNAL nodes, STAGE rollover details, the Gear parts list, and inventory rows expose these requirements without inventing signal ports or cables. Exact power connectors and measured extension-cord routes continue to use the ordinary physical port and cable model.

Implementation status, 2026-08-15: the setup library includes a reusable **Power drop** node with four Edison outputs. It appears in both SIGNAL and STAGE, can be positioned at its real stage location, and can anchor measured power runs to equipment whose exact power input has been configured. New setup nodes snapshot the definition's two power toggles, and saved graphs normalize the rule that a power adapter always requires a power source.

### 18.5 Inventory Assets and Assignments

Implementation status: the Signal Router currently supports `Owned`, `Rent`, `Buy`, and `Unplanned` fulfillment plus temporary template-level owned-unit labels. The searchable tagged-asset autocomplete, `Create asset` route, QR codes, location history, and check-in workflow begin with the Gear Tracker build phase and are not yet implemented.

```ts
type Assignment = {
  method: "owned_asset" | "external" | "purchase";
  providedByPartyId: string | null;
  assetId: string | null;
  notes?: string;
};

type Party = {
  id: string;
  displayName: string;
  type: "band_member" | "guest_musician" | "company" | "venue" | "other";
  memberId?: string;
  contact?: Record<string, string>;
  active: boolean;
};

type InventoryAsset = {
  id: string;
  assetTag: string;
  assetCodeGroup?: "cable" | "microphone" | "stand" | "instrument" | "pedal" | "rack" | "general" | "container";
  assetCodeVersion?: number; // internal migration marker for the current numeric-ID scheme
  definitionId?: string; // optional for basic inventory-only items such as stands or cases
  tags: string[];
  cableLengthInches?: number; // present when tagged Cables; canonical total length for filtering and comparison
  cableColor?: "black" | "grey" | "white" | "blue" | "purple" | "red" | "green" | "orange" | "yellow";
  purchaseUrl?: string; // admin-only product page for this exact owned item, separate from reusable-definition research
  needsPowerSource?: boolean; // per-item override; otherwise inherits the reusable definition
  needsPowerAdapter?: boolean; // per-item override; implies needsPowerSource
  qrCode?: string;
  displayName: string;
  serialNumber?: string;
  ownerPartyId: string;
  attributes: Record<string, unknown>;
  canContainAssets?: boolean;
  expectedContentAssetIds?: string[]; // direct contents; undefined means no packing checklist is configured
  currentPlacement?: AssetPlacement;
  effectiveLocationId?: string;
  locationInheritedFromAssetId?: string;
  ancestorContainerIds?: string[];
  lastPlacedAt?: Timestamp;
  active: boolean;
};
```

`assetTag` is the permanent human-facing four-digit inventory ID for every physical or planned asset. IDs are globally unique from `0001` through `9999`, assigned automatically, and not recycled while the asset remains in any lifecycle state, including retired or cancelled. Category bands make numbers easier to recognize: cables use `0001–0099`, microphones begin at `0100`, stands at `0200`, instruments at `0300`, pedals at `0400`, rack gear at `0500`, uncategorized equipment begins at `0600`, and containers use the reserved `1000–1999` series. General allocation skips the container series and resumes at `2000`, so ordinary gear cannot consume new container IDs. The allocator derives the band from the reusable definition category plus the asset name, tags, and container capability, then skips every number already used anywhere in inventory. When inventory loads, every remaining lettered legacy ID is replaced oldest-first within its category. The migration updates the inventory record and its new public label record, purges lettered public ID records, and leaves the asset document ID, history, purchase links, and saved setup assignments unchanged. Old lettered IDs are not retained as aliases because all affected labels will be reprinted.

`purchaseUrl` belongs to the individual inventory asset and is visible only in the admin gear registry and editor. It links directly to the merchant page for that exact purchase and remains separate from a reusable definition's AI research or product-source URL. In inventory rows, this URL appears as a compact **Source** text link directly below the item's thumbnail instead of consuming space in the primary action group. Cable color controls and inventory badges pair the written color name with a colored circular swatch so the list can be scanned visually without relying on color alone.

Cable definitions represent the connector endpoints and other properties shared by that cable type, not a particular length. For example, every `XLRM → TRSM` cable reuses one definition whether it is 6 feet or 10 feet long; `XLRM → XLRF` remains a separate definition because its endpoints differ. Each Cables-tagged inventory asset instead stores its own required `cableLengthInches` value as total inches plus one named `cableColor`. The asset editor reveals linked Feet and Total inches fields only while the Cables tag is present; entering either value converts the other immediately. Labels format that canonical value for people, such as `6'`, while search and inventory display retain the total inches for direct comparisons. Cables never expose or store serial numbers or `stageOnly`: every cable participates in SIGNAL routing, while STAGE placement determines how long the physical cable must be.

The physical-gear registration workflow does not require administrators to leave the owned-item form when the reusable type is missing. The first Gear definition or Cable definition option is **Create definition from this item**. It opens the existing full definition editor in the matching locked mode, including directional ports for equipment or End 1 and End 2 for cables. Saving the definition returns to the still-open asset form, adds the new definition to the catalog, selects it for the item, and preserves the item details already entered. Existing definitions remain the default fast path.

Selectors may persist document IDs and enum keys as their values, but their closed controls always render the corresponding human title or status label. Location selectors show the location name, owner and order-party selectors show the party name, and lifecycle or order-status selectors show their written label. Backend identifiers never appear as user-facing selected text.

The large printed four-digit ID is the primary rapid check-in mark for every asset and remains legible when a self-laminating label wraps around a narrow cable. The authenticated multi-item check-in page accepts rapid numeric entry and pads one to four entered digits automatically, so `23` resolves to `0023` and `100` resolves to `0100`. It also parses local speech-recognition text when every ID is introduced with `gear` or `cable`; for example, `gear 100, gear fifteen, cable oh oh one three` resolves to `0100`, `0015`, and `0013`. Direct speech recognition is progressive enhancement for browsers that expose the phone's speech recognizer, while iPhone keyboard dictation feeds the same parser without uploading a recording to the application server. During listening, every finalized ID is looked up locally and appended to a scrollable review list with its permanent number and inventory label. Each pending row has a large red X to reject it and a large green checkmark to perform its check-in; merely hearing a number never changes its location. Confirmed rows remain visibly marked for the rest of the session, unknown IDs cannot be confirmed, and the focused mobile footer contains only the Start/Stop listening toggle and Exit action.

When an asset's effective power settings have `needsPowerAdapter`, every authenticated check-in surface presents the requirement as `{assetTag} + adapter`, for example `0502 + adapter`. The per-asset setting overrides the reusable definition when present. The adapter carries a second physical label with the same four-digit ID, but it is not a separate inventory record or second check-in event. The stored and machine-readable asset identity remains the bare four digits.

Machine-readable labels preserve the same identity as an optional fallback. A Code 128 cable barcode encodes only the four numeric digits, such as `0016`, while a QR label points to `https://theswell.live/g/{lowercase-asset-tag}`. The phone check-in scanner also accepts a compact Data Matrix containing the bare asset ID, although curved cable labels are not expected to scan reliably. The short route canonicalizes the tag and opens a phone-first landing page. Signed-out visitors can see only the public asset name and tag, send a note to the gear contact, or sign in. An approved administrator can choose from the four most recently used locations, search the full location directory, create a location inline, and append a camera, spoken-list, or numeric check-in. Private inventory details and all location-changing actions remain admin-only.

Every asset can use either of two portrait 1 × 1.5 inch label designs on the DYMO LabelWriter 450 Turbo. This physical format is called the **gear label** for non-cables and the **cable barrel label** for cables. Non-cable gear defaults to QR; cables default to Barcode, and the administrator can switch either asset to the other design before printing. Both begin below a 4.5 mm blank leading-edge safe zone so the printer does not clip the artwork when the roll registers slightly before the printable label face. The QR design places a large level-Q QR code below the number and encodes the full canonical URL `https://theswell.live/g/{four-digit-code}` with the standard four-module quiet zone so the iPhone Camera app can recognize it, tolerate modest label damage, and open the check-in page directly. Regular 2.25 mm Arial `www.TheSwell.live` marks run vertically from the divider toward the bottom along both sides, with bold applied only to `TheSwell` and both `www.` and `.live` reduced to 1.85 mm. They are inset 1.25 mm from the label edges with each line's baseline facing its nearest outside edge, and they stay outside the QR quiet zone. The Barcode design begins with an 18.5 mm-tall numeric Code 128C barcode that encodes only the four digits. It expands across the full 1-inch axis, including the required 10-module quiet zones, so the label can wrap around a cable-end barrel along its 1.5-inch axis without bending the barcode across its width; the extra bar height preserves a larger readable slice when a thin barrel wraps over part of it. A spaced four-digit ID follows the barcode. On cables, the formatted length occupies its own larger bold line, the end types fit on one smaller condensed line, and horizontal `www.TheSwell.live` text closes the centered bottom block. Non-cable barcode labels retain their compact asset-name treatment. Printing uses a 25.4 × 38.1 mm page at 100% scale with zero margins.

All gear and cable labels print individually through the asset editor on the DYMO LabelWriter 450 Turbo. `/gear` does not maintain a cable-label queue or provide Letter-size sheet-label printing.

Owners and setup providers use one open-ended `Party` registry rather than hardcoded enums. A party can be a band member, hired musician, venue, backline company, or other person or organization. The same party can own physical assets and be responsible for supplying them to a setup.

A hired guitarist can have specifically tracked guitar, pedal, and cable assets owned by their party record. If Swell does not need to track their exact objects, the same setup requirements can instead use `method: "external"`, the guitarist's `providedByPartyId`, and no `assetId`. Likewise, a drum-kit requirement can be assigned to Cron's tagged kit, a guest drummer's tagged kit, or an untracked backline-company requirement depending on the setup variant.

Shopping list is an assignment method, not an owner. Backline is an outside provider; Swell does not track the backline company's warehouse.

Every cable run is also a setup requirement and can be assigned to one exact tagged cable asset, an outside provider, or a purchase.

The setup parts panel includes a **Match** view that compares every route-derived cable requirement with active Cables-tagged inventory. Matching treats cable definitions as bidirectional, requires the two connector ends to agree, converts every required distance to inches, assigns longer runs first, and gives each run the shortest remaining cable that reaches it. For example, requirements of 8, 10, and 15 feet against inventory of 5, 10, 10, and 20 feet allocate `8 → 10`, `10 → 10`, and `15 → 20`; the 5-foot cable remains unused. Administrators may apply the full recommendation at once or override each run with another suitable unassigned cable. The chosen asset ID and human-readable label persist on the cable edge.

### 18.6 Containers and Manifests

Implementation status, 2026-08-16: container registration, the reserved 1000-series allocator, nested actual placement, effective-location propagation, cycle/depth validation, container destinations on `/gear/check-in`, and the separate `/gear/pack` workflow are implemented. The check-in destination screen presents parallel Locations and Containers columns, with search and creation controls in each column. The packing screen requires a fresh direct location check-in for the selected container before search or camera entry can add an item. It lists actual direct and nested contents, can set the expected checklist from current direct contents, and reports packed-and-ready, missing, and unexpected states. Corrective actions for discrepancies remain a later slice.

Bags, road cases, racks, bins, and trunks are inventory assets with `canContainAssets: true`. A container can be the direct placement destination of another asset.

Expected organization and actual containment remain separate:

- A container's optional `expectedContentAssetIds` list identifies the assets that belong directly in the container. `undefined` means no checklist has been configured; an empty array is an intentionally empty checklist.
- Actual contents are the assets whose latest direct placement is inside that container.
- A later direct check-in of an item to a named location replaces its container placement, clears its inherited container ancestry, and removes it from that container's actual contents.
- Comparing the two produces packed, missing, and extra states.

```ts
type AssetPlacement =
  | { kind: "location"; locationId: string }
  | { kind: "container"; containerAssetId: string };

type ContainerAsset = InventoryAsset & {
  canContainAssets: true;
  expectedContentAssetIds?: string[];
};
```

Example workflow:

1. Cable Duffle A has a manifest of 14 assigned cords.
2. During teardown, scanning the bag opens its manifest.
3. Each cord is scanned or manually checked into the bag.
4. The bag reports 14 of 14 verified, plus any unexpected extra items.
5. Scanning the bag into Ike's car creates one direct check-in for the bag.
6. Every actual descendant resolves to Ike's car as its effective location through the bag.

Moving a container does not create fake direct-scan events for every child. Child histories may display the inherited movement with provenance such as `Ike's car via Cable Duffle A`. A transaction or trusted server process updates denormalized effective-location snapshots for descendant queries.

Containers may nest, such as pouch to duffle to car. The system rejects containment cycles and initially limits nesting depth to keep resolution and descendant updates predictable.

Before any item can be checked into a container, that container must receive a fresh direct check-in to a named location. In single-item check-in, submitting a container destination advances to an intermediate confirmation instead of surfacing the repository safeguard as an error. The dialog asks whether the container is still at its current effective location. **Yes, continue** records a fresh container check-in and then automatically finishes the pending item check-in. **No, choose another location** opens location search, updates the container, and then finishes the same pending item check-in. Batch and packing confirmation surfaces lead with the current effective location and observation age, offer recently used locations, and provide full location search. The repository still rejects an unconfirmed or stale container as a final integrity safeguard. This prevents newly packed gear from inheriting a stale location snapshot without turning confirmation into a dead end.

### 18.7 Check-In Events and Location History

The atomic inventory event remains a check-in observation rather than an asserted move from A to B:

```ts
type InventoryCheckIn = {
  id: string;
  assetId: string;
  destination:
    | { kind: "location"; locationId: string }
    | { kind: "container"; containerAssetId: string };
  checkedInAt: Timestamp;
  checkedInById: string;
  method: "qr_camera" | "manual_single" | "manual_bulk";
  coordinates?: {
    latitude: number;
    longitude: number;
    accuracyMeters: number;
    capturedAt: Timestamp;
  };
  operationId?: string;
  setupId?: string;
  packingSessionId?: string;
  notes?: string;
};
```

QR camera scanning, manual single-item check-in, and bulk manual selection create the same event type. A bulk action creates one immutable event per selected asset with a shared operation ID.

GPS is optional supporting context. The user-selected named location or container is the intentional destination. Check-in remains available when location permission is denied or unavailable.

Check-in history is append-only. Corrections append a new observation instead of rewriting history. Asset documents store denormalized last-known direct placement and effective-location snapshots for fast lists.

### 18.8 Packing Sessions and Derived Views

A packing session binds a setup, provider, and destination location. A scan inside the session both appends the normal check-in and verifies the item for that trip.

Derived views include:

- Ike's packing list for a selected setup.
- Items verified in the destination during the current packing session.
- Required items last known somewhere else, including the last observation time.
- Missing items from a container manifest.
- Compatible substitutes and unexpected extras.
- Shopping list requirements.
- Backline-company advance requirements.
- Available inventory filtered by definition, owner, condition, and effective location.

An item being last known in the car does not automatically mean it was verified for the current packing session.

### 18.9 Initial Collections and Storage

```text
/equipmentTemplates/{definitionId}  # current reusable gear-definition catalog
/inventoryAssets/{assetId}
/inventoryAssets/{assetId}/checkIns/{checkInId}
/inventoryConnectionSets/{connectionSetId}
/gearParties/{partyId}
/gearLocations/{locationId}
/purchaseOrders/{orderId}
/containerManifests/{containerAssetId}
/setups/{setupId}
/setups/{setupId}/items/{setupItemId}
/setups/{setupId}/cables/{cableId}
/packingSessions/{sessionId}
/packingSessions/{sessionId}/verifications/{assetId}
```

Firebase Storage paths:

```text
/setup-designer/equipment/{templateId}/{imageId}-{sanitizedFilename}  # current icons and definition detail photos
/gear-assets/{assetId}/{imageId}-{sanitizedFilename}                  # physical-asset photos
```

### 18.10 Documentation Route

`/docs` is the living system guide. It begins as a product blueprint with a partner-friendly overview and expandable technical details. As features ship, the same page gains operating instructions, screenshots, common mistakes, and links into the working tools. Its top-level navigation link is shown only to signed-in administrators and local demo-admin sessions; the route itself is not access-restricted by this navigation decision.

Planned operating guides include:

- How to build and duplicate a setup.
- How to create definitions and register physical assets.
- How to use Stage Plot waypoints and measured cable paths.
- How to route and inspect exact signal connections.
- How to assign owned, backline, and shopping fulfillment.
- How to maintain container manifests and teardown checklists.
- How to scan and manually check in gear.
- How to run a packing session and produce a backline advance.

### 18.11 Delivery Sequence

1. Preserve and harden the working setup editor foundation.
2. Add gear definitions, planned and physical assets, owners, providers, locations, setup assignment, purchasing, receiving, icons, and photo galleries.
3. Add the scaled Stage Plot, groups, waypoints, corridor rendering, and length calculation.
4. Add containers, manifests, nested placement, mobile camera scanning, manual batch check-in, optional GPS, and item history.
5. Add packing sessions, shortages, substitutes, shopping lists, member packing lists, backline advances, and exports.
6. Add offline resilience, correction tooling, date conflict detection, real-device QA, security hardening, and backups.

### 18.12 Resolved Decisions

1. Setup diagrams and inventory editing are admin-only.
2. Stage and signal views share identities but store independent positions.
3. Cable measurement comes only from the physical stage route.
4. Gear definitions own one transparent stage icon and reusable inspection photos; physical assets own separate documentary photo galleries.
5. Every equipment and cable requirement can use an exact asset, outside provider, or purchase assignment.
6. Check-in events are append-only observations with optional GPS context.
7. A container's expected manifest is separate from its actual current contents.
8. Actual descendants inherit a moved container's effective location without receiving fake direct-scan events.
9. A location match and a packing-session verification are separate facts.
10. The `/docs` page remains synchronized with the PRD and evolves into the operating manual.
11. Gear owners and setup providers come from one open-ended party registry, not a fixed list of band members or companies.
12. A planned asset receives its permanent inventory ID before purchase. Intended ownership and physical possession are separate facts.
13. Purchase orders group already-reserved assets; first check-in is the boundary that establishes physical possession and location.

### 18.13 AI-Assisted Equipment Research

An administrator creating reusable equipment or registering physical gear may paste a public HTTPS product-page URL into the dialog and request research. The server reads the supplied page, extracts product-gallery image candidates, prioritizes technical-specification content, and asks an OpenRouter-hosted model for strict structured equipment data. Sweetwater imports prioritize the product gallery and `Tech Specs`; Amazon imports prioritize the selected variant, feature bullets, `Technical Details`, and `Product Information` while excluding recommendations, reviews, and customer photos. The initial model is `openai/gpt-5.6-terra`, configurable through `OPEN_ROUTER_EQUIPMENT_IMPORT_MODEL`; the credential remains server-only in `OPEN_ROUTER_API_KEY`.

The same workflow edits existing definitions directly from the setup equipment rack. Saving increments the definition version and affects future nodes created from that definition; existing setup-node snapshots remain stable. Removing a preset archives the definition from the rack rather than deleting it, preserving references from existing setup nodes and inventory assets.

The research result may fill:

- Equipment name, manufacturer, model, category, and an original concise description.
- Seller, observed purchase price, currency, display price, source URL, and observation time.
- Exact input and output port groups, including count, label, connector type, connector gender, signal type, channel capacity, and supported specification notes.
- Equipment behavior (`device`, `snake`, or `split-snake`) plus snake length, channel count, endpoint styles, endpoint assignments, and shared channel-route keys.
- Width, depth, and height normalized to inches, weight normalized to pounds, and the source measurement text used to verify axis interpretation.
- Reference product-photo URLs found in page metadata, structured data, image elements, and supported merchant gallery data.
- Confidence, warnings, and supporting source URLs.

Research never creates or overwrites equipment by itself. The result populates the existing form for administrator review and editing. In `Register physical gear`, approval creates the reviewed reusable definition and physical asset together. The model returns compact port groups, but the trusted server expands every physical connector into an individual `EquipmentPort` record with a stable ID before the draft reaches the editor. The editor operates directly on that exact array and can add another typed bank without flattening mixed connector types into one per-direction default.

Product reference photos remain distinct from both image systems already defined in Section 18.4: they are not the transparent diagram icon and they are not documentary photos of a tagged physical asset. The review gallery preselects up to three candidates and lets the administrator choose the useful images. On approval, the server securely fetches each selected JPEG, PNG, or WebP and the client copies it into Firebase Storage as a reusable definition detail photo, while retaining its merchant source URL for provenance.

The route validates administrator access, permits the demo bypass only on a local non-production origin, blocks private-network source URLs and unsafe redirects, caps downloaded page size, treats page content as untrusted data, uses strict JSON Schema output, and stores model/source provenance with the result. Prices and AI-extracted specifications are observations that must remain visibly reviewable rather than permanent unquestioned facts.

### 18.14 Gear Registry and Procurement Implementation

The first `/gear` vertical slice is implemented around the existing `equipmentTemplates` catalog rather than introducing a duplicate definition collection. The route is admin-only and provides three connected views:

1. **Definitions** — reusable model data, AI research, exact ports, purchase source, icon, and reference/detail photos.
2. **Assets** — permanent individually identifiable planned or physical gear with an optional reusable definition, reusable inventory tags, owner, lifecycle, physical photos, latest location, source setup, and purchase linkage. Non-cable gear may also have a serial number, a `stageOnly` override that keeps the assigned item out of the logical SIGNAL view, and per-item `needsPowerSource` / `needsPowerAdapter` settings. Cables instead have individual length, manufacturer, and color fields and are always eligible for signal routing. Basic inventory-only items such as stands, cases, and furniture may explicitly use no definition.
3. **Orders** — grouped vendor purchases with reserved asset IDs, payer and account label, payment state, order number, carrier, tracking number, expected arrival, and milestone dates.

Asset lifecycle values are:

```text
planned -> cart -> ordered -> in_transit -> awaiting_check_in -> active
                                                     \-> cancelled
active -> retired
```

An asset may be assigned to an intended owner while it is still planned or in transit. `currentLocationId` is deliberately absent until a physical observation is available. When the first check-in is recorded, the asset becomes `active`, its current-location snapshot is updated, and an immutable check-in document is appended beneath the asset.

Setup node details provide an autocomplete across every eligible `inventoryAsset`, including basic assets with no reusable definition. Search matches the asset name, permanent ID, tags, serial number, definition and model, owner, and current location. Exact definition matches sort first, but do not prevent an administrator from assigning a compatible unlinked asset such as a microphone stand. Assets already assigned elsewhere in the setup remain visible with an `Assigned` suffix and identify the setup item using them. Selecting one opens a confirmation dialog; confirming transfers the asset to the current instance and clears the prior node or linked assembly, while cancelling preserves the original assignment. An administrator can also assign an outside provider from `gearParties` or create a planned asset inside the setup modal. The new asset receives its permanent ID immediately, retains `sourceSetupId`, and is assigned to the node without leaving the setup workflow. Template-local owned-unit labels are not part of the current model; owned fulfillment always references a permanent `inventoryAsset` through `assignedAssetId`.

Asset creation assigns the next available four-digit numeric ID automatically from the asset's category series. The ID is read-only in the form and unique across cables and non-cable gear. Cables store their length separately in `cableLengthInches`. Lettered legacy IDs are replaced during migration and are not retained as aliases.

An existing asset can be duplicated into a reviewable new-asset form for repeated physical items such as microphone stands. The duplicate reuses its definition, photo references, owner, notes, stage-only setting, and lifecycle, while generating the next permanent asset ID. Serial number, current location, check-in history, purchase linkage, and setup assignment are not copied, so every resulting asset remains independently identifiable and tracked.

Each inventory asset may have up to twelve short, reusable tags such as `stands`, `mics`, or `instruments`. The asset form edits tags after physical photos and before notes, offers existing tags for consistent reuse, and copies tags when an asset is duplicated. On-hand inventory lists `All` by default and exposes every currently used on-hand tag as a single-select filter beside the section heading. Text search also matches tag names.

Inventory items that remain physically attached use a hidden `inventoryConnectionSet`. The product never asks an administrator to manage a named group. Instead, each existing asset editor exposes **Keep connected to** as a compact visual connection canvas. The administrator adds another inventory item by permanent ID or title, drags node headers into a useful arrangement, then draws a line directly between the exact connector dots that stay physically joined. The connected set persists those node positions so the same arrangement appears when any member is edited later. Existing joins remain visible as removable lines. A physical connector may participate in only one internal join, and an inventory item may belong to only one connected set. Adding a new item to any member extends the same set transitively, so opening any member shows every item that remains connected. Removing an internal join recomputes connected components; items that are no longer physically reachable stop checking in together, while any remaining connected component is preserved.

Every free connector in a connected set can be marked **Input in SIGNAL**, **Output in SIGNAL**, or **Not shown in SIGNAL**. At least one exposed input and one exposed output are required before the assembly appears in the setup library. SIGNAL derives one synthetic, inventory-owned cable-assembly node from those roles; searching any member ID finds it, adding any member places the complete assembly, and the node exposes only the configured external connectors. Internal joins never appear as setup cable requirements. For example, a TRS-F to dual TS-F Y cable permanently joined to two TS-M to XLR-F adapters is represented as one TRS-F input and two XLR-F outputs. The primary setup edge carries every member asset ID so parts, matching, deletion cleanup, and duplicate-assignment validation treat the assembly as one indivisible owned item.

Within one setup, an `inventoryAsset` may fulfill only one equipment node. The invariant applies to every individually reserved lifecycle state, including planned, cart, ordered, in transit, awaiting check-in, and active. The node editor identifies assets already assigned elsewhere and requires explicit confirmation before transferring one; graph persistence rejects any duplicate asset IDs that remain as a final integrity check. Two required units therefore require two distinct asset records, even before purchase.

Current receiving supports manual single-item check-in, individual QR landing-page check-in, and an authenticated multi-item session with Voice, Number, and Camera modes. Each session locks one named `gearLocation` or freshly confirmed container, suppresses repeat IDs, shares one `operationId`, and ends with a checked-in item summary. Voice mode incrementally parses browser speech-recognition or iPhone keyboard-dictation text into a local, inventory-resolved confirmation queue; only the green row action appends the `manual_bulk` event. Number mode offers a persistent numeric field and large Enter button with automatic zero padding. Submitting clears the current digits immediately without disabling or blurring the field, keeps the phone keyboard open, and queues rapid check-ins in entry order so an operator can type `2`, Enter, `34`, Enter, `21`, Enter without touching the field between items. Camera mode decodes Swell QR URLs plus bare Data Matrix, Code 128, or Code 39 asset tags on the device and appends `qr_camera` events. Individual DYMO cable-label printing, actual container inheritance, nested location chains, the Pack a Bag search/camera workflow, container-level expected contents, and missing/unexpected comparison are implemented; manual bulk selection and discrepancy-correction workflows remain later slices built on the same append-only event model.

Checking in any member of a connected set appends one immutable check-in event for every member with the same operation ID, destination, method, actor, coordinates, and notes. Each member still has its own history and latest-location snapshot. The check-in UI previews the other permanent IDs that will move with the scanned or selected item, and successful batch, QR, and single-item check-ins report all affected IDs.

### 18.3 Blender cable visualization

The Blender snapshot may additionally expose read-only cable segments derived from graph edges: stable edge/node/port IDs, device connector labels, direction anchors and port ordering, signal/color/channel metadata, assembly memberships and trunk status, used waypoints in meters, service slack and drop allowances, and existing website length estimates. Optional `modelHint` provides category/template information independently of an instance's display name. No new Firestore collection or cable write permission is introduced.

The local Swell add-on renders circularly beveled curves with endpoints that follow equipment transforms. User-refined jack positions persist locally in the Blender document; website anchor changes replace affected jack controls. Shared waypoint XY positions use the two-way synchronization described below. The add-on can export direct and routed 3D lengths, extra drop allowance and service slack to CSV, with assembly membership preserved. Those 3D estimates do not overwrite existing website 2D cable estimates. Catalog corrections retain explicit measurement scope/review. Reference people and scenery do not create inventory placements.

### 18.3.1 Shared waypoint position sync

Blender snapshots also expose all stage waypoints, including unused points, with stable IDs, labels, and meter-based XY positions. Setup-scoped patches accept optional `waypointChanges` with a waypoint ID and changed X/Y fields alongside optional equipment changes. At least one change is required. Writes use the existing revision check, transaction, and mutation receipt; deleted waypoints fail explicitly. Moving a shared point recalculates website cable lengths while preserving cable waypoint membership/order, ports, and signal connections.

Blender displays named, selectable circle empties for waypoints, locked to the stage plane. Auto Sync includes completed XY moves and detects same-axis concurrent edits or remote deletion. Independent-axis edits merge; in-flight edits are retained after acknowledgement. Cable waypoint membership and order remain website-owned. Jack offsets and 3D cable measurements remain local to Blender.

## 20. Money: owner advances, receipts, and linked gear

Implemented 2026-09-25. `/money` and `/money/[entryId]` are administrator-only financial workspaces, linked from the main navigation and Gear. This explicitly extends the earlier non-goal on financial tracking to an operational funding ledger, without adding payroll, tax filing or payment execution.

### Money records and invariants

- `moneyEntries/{id}` contains the actual USD cents, payment date, description, counterparty, category, funding split (`ike`, `chris`, `company`), person for transfers/repayments/deposits, notes, private receipt IDs, gear asset IDs and four-digit code snapshots, optional internal purchase order, vendor order number and refund references, calculated effects, source, creator and creation time.
- Entry kinds are purchase, partner equalization, company repayment, owner cash deposit, refund, income, distribution, loaned personal gear, and server-generated reversal. Purchases increase the personal payer's repayable advance or reduce company cash. Equalization increases the sender's credit and reduces the recipient's without increasing spending. Company repayments reduce outstanding owner advances. Spending company cash never adds owner funding again. Company ownership remains 50/50. Distributions require recorded advances to be cleared first.
- Refunds reference an unreversed purchase and cannot exceed its amount across active refunds. Funds returned to the company add cash; funds returned to a founder reduce that founder's outstanding balance. Returned gear is retained in inventory and can be retired.
- Active entries support direct edits with immutable before/after history and recalculated effects. Reversals cancel an entry with inverse effects, reason and author. A replacement purchase can reuse original gear codes. Refunds must be reversed before their purchase can be reversed.
- `moneyOperations` provides idempotency; `moneyFingerprints` detects probable duplicates. Private `moneyReceipts` metadata includes a content hash, object path and optional purchase link. Receipt bytes at `money-receipts/{sha256}` have no public download token and are served only through verified admin API requests.
- `moneyDrafts` holds extracted intake, questions, source text, receipts and pending/posted/dismissed state. Pending entries never affect balances or create inventory. `moneyGearEdits` retains shared gear-detail changes and prior values. Receipt interpretation uses a separately configured OpenRouter vision model, defaulting to `deepseek/deepseek-v4.1-flash`, with reasoning disabled, a 1,200-token output limit, provider price ceilings of $0.40/M input, $1.50/M output tokens and $0.005 per image, and Mistral OCR PDF parsing through OpenRouter for scanned, image-only, text, and mixed-page receipts. Both the transaction and focused gear-item readers use OCR; its separate per-page charge is outside the model provider price ceilings. Model, token counts and reported cost are logged without receipt contents; a failed Ronnie-bot intake leaves a review draft rather than posting.

### Inventory integration

A new gear purchase atomically creates its ledger entry and individually coded `inventoryAssets`. `moneyEntryId` links each asset to its financial record; `detailsNeeded` flags missing definitions or cable length. New items use `awaiting_check_in`, retain unknown details, and belong to `party-the-swell`. Personally owned loaned items use their owner's existing gear party, with zero financial effects. Individual item codes appear in the ledger and transaction detail and link to Gear. Gear links back to Money.

`gearCodeRegistry/current` stores reserved codes and is read/written transactionally by both the gear editor and financial posting, including legacy code migration. Allocation uses the existing category ranges and code format. Gear edits preserve financially linked codes, transaction links and ownership; linked assets cannot be hard-deleted. The existing gear editor permits incomplete receipt-created cables to be saved without a fabricated length and lets them select a missing definition. Bulk transaction details can apply shared names, definitions, brands and lengths to selected items without changing money.

Historical entries can link existing codes or an existing purchase order. A vendor order number may be stored even when no Gear purchase-order record exists, and duplicate active purchases from the same vendor with the same number are rejected. Reconciliation requires actual paid amounts rather than product reference prices. The initial whole-order reconciliation flow does not account for installments against an order. Search may include personally owned gear, but labels its owner and states that linking it to a purchase transfers ownership to The Swell; automatic suggestions remain limited to company-owned gear. No historical money or gear ownership is imported automatically.

### Website finance assistant and access

As of 2026-10-23, Money uses manual transaction entry. `MONEY_ASSISTANT_ENABLED` in `src/lib/money/features.ts` is false, hiding Ronnie chat, the demo chat invitation, AI receipt intake, and receipt-item parsing. Manual receipt attachments, gear matching, saved-draft review, and playbook editing remain available. The assistant components, authenticated APIs, model configuration, and stored history are retained for possible reactivation. The following describes the retained integration.

The `/money` admin page contains a shared conversation with Ronnie-bot for Ike and Chris. Ronnie Specter is a fictional accountant and bookkeeper named as a respectful nod to Ronnie Spector; her warm, confident voice must never displace financial accuracy or claim to be the real singer. The chat has no example prompts or speaker selector. `/api/money/agent` verifies Firebase administrator authentication and derives the speaker server-side from the signed-in email using exact `NEXT_PUBLIC_MONEY_IKE_EMAIL` and `NEXT_PUBLIC_MONEY_CHRIS_EMAIL` mappings. A client message cannot set or override the speaker. Admins send a message and optionally a private receipt. `moneyAgentMessages/{id}` stores user and assistant messages; `moneySettings/agentChat` holds a short processing lease so two overlapping chat requests do not race. Direct client access remains denied by Firestore rules. The OpenAI Agents SDK calls the existing OpenRouter chat-completions connection with server-only credentials and a bounded output budget; SDK tracing is disabled for private finance content. It has narrow tools for current balances, ledger searches, existing gear/order lookup, receipt interpretation and recording a prepared purchase, band payment or linked refund. The interpreter saves `moneyDrafts` for incomplete requests and can continue the latest draft after a clarification. If receipt interpretation fails, the message and uploaded receipt remain in a review draft, with no ledger posting; a failed outer agent call with an uploaded receipt also leaves a draft. Clear, authorized purchases, band member payments, and refunds with a unique original purchase and known date use the existing `postMoney` transaction, including duplicate checks, idempotency, receipt linking and four-digit gear allocation. For each purchased gear line, `moneyDrafts.gearChoices` stores eligible unlinked candidate IDs and four-digit codes. Ronnie lists all receipt items and guesses possible Gear matches, excluding incompatible cable/equipment kinds, conflicting stated lengths, and already-linked assets. The review form shows each extracted item, its quantity, suggested matches, an editable search by code/name/model, and a summary grid of the existing assets to link and new records to create. Suggestions require explicit review before posting; a user can reject a guess, search another asset, combine existing and new items within one product quantity, or mark the item as new. The authenticated `/api/money/gear-items` endpoint also accepts receipt IDs directly from an unsaved new-transaction form, so the receipt parser and matching review are available immediately after upload; this path does not create a draft or post an entry. A saved pending draft can use the same action and retain extracted item rows. An attached Gear-category receipt with no extracted gear items cannot post automatically; manual entry and an explicit no-trackable-gear confirmation remain available. A purchase of another unit of the same model may create a new record. The server validates selected codes and posts existing links and new individually coded gear atomically with the ledger entry. Ronnie returns links to the transaction and gear codes. The original full purchase and any later refund are separate ledger entries; returned items do not become new inventory. Other transaction types remain review drafts for the Money form. Ronnie cannot execute payments. Chat history provides conversation context; current ledger answers always use tools. The demo ledger cannot call the private assistant. The standard catalog includes Meals; when an older saved catalog lacks it, the first meal intake adds it while respecting an existing deleted Meals category.

### Swell playbook and persistent policy memory

`moneySettings/playbook` stores up to 80 active versioned (250 total including archived) `{ id, title, rule, archived, revision, createdAt, createdBy, createdByPerson, updatedAt, updatedBy, updatedByPerson }` policy records. Immutable `moneyPlaybookEdits/{operationId}` records each create, edit, archive or restore with before/after snapshots, actor, source (`chat` or `form`), and optional source message ID. The authenticated `/api/money/playbook` API and the Money page's Swell playbook panel let founders review, edit, archive, restore, and inspect recent change history. Direct client writes to both Firestore locations are denied. Rules are shared by Ike and Chris, and do not change posted transactions or ledger calculations.

Ronnie sees the active topic titles and can retrieve the current rules with a tool. She can save or archive a rule through chat only when the authenticated speaker clearly requests a standing change in the current message, with an exact source quote and no attached receipt. Her reply links to the playbook; chat writes use deterministic operation IDs and the same revisioned server mutation as the form. Past messages, receipt contents, one-off payments and Ronnie's suggestions cannot silently become policy. The receipt interpreter receives a bounded set of relevant active rules to ask policy-specific questions, but a customary rate is never evidence of an actual payment. Financial validation and the recorded ledger remain authoritative. The playbook is operational guidance, not a signed operating agreement.

### Optional Telegram and access

The shared private chat accepts only the configured group and Ike/Chris's configured numeric Telegram user IDs. A secret header authenticates webhook deliveries. Clear messages and receipts post automatically and return a transaction URL and item codes. Named payer overrides sender identity. Unclear inputs persist as drafts with questions; replies to the bot can clarify them. Albums require website review. Receipt/message interpretation uses the existing OpenRouter integration; validated application code computes financial effects and allocates gear. Durable update leases and operation IDs prevent duplicate postings on retry. The bot can report balances but never executes payments.

All finance website APIs verify Firebase ID tokens and admin authorization, without a demo authentication bypass. Firestore rules deny browser finance writes and restrict reads to admins. Receipt object access is API-only. `/money?demo=1` operates entirely in browser-local demo storage. Telegram is optional and has not been configured; the website assistant works without it. Bot setup steps remain in `docs/MONEY.md` for any later activation.


### Money categories

`moneySettings/categories` stores `{ items: Array<{ id, name, deleted }>, updatedAt, updatedBy }`. Authenticated Money admin APIs read and mutate the catalog; direct Firestore access stays denied. First use supplies Gear, Clothing, Meals, Band payments, Rehearsal, Video session, Travel, Software, Marketing, and Other, plus existing free-text ledger labels. The first change persists the catalog transactionally; duplicate active names are rejected case-insensitively. Admins can create, rename, delete, and restore categories through `/api/money/categories` and the Money management panel, or add a category while entering a transaction. Deleting hides a category from future choices and is reversible. Posted entries retain their original category labels when categories change; historical labels remain available in the ledger filter and CSV. Category changes never alter balances or inventory. New submissions validate against the active catalog. Receipt/Telegram extraction uses active categories and excludes clothing and musician payments from inventory unless explicitly requested. The transaction form requires a category and creates inventory only for explicitly added gear lines/links.


### Receipts added after posting

Admins can open an existing Money transaction and use **Receipts → Add receipt** to upload and attach supporting documents later. The authenticated entry PATCH action `receipt` atomically appends the receipt ID and `receiptAttachments: Array<{ receiptId, addedAt, addedBy }>` audit metadata while leaving financial fields and gear unchanged. Repeated attachment of the same file is idempotent; concurrent attachments are retained; the ten-receipt limit and duplicate purchase receipt checks apply. Attachments belong on original entries rather than reversal entries. Uploads retain private storage and admin-only viewing. Financial corrections use the direct editor; reversals remain available for cancellation.


### Paying band members

`moneyEntries.kind` additionally accepts `band_payment`, displayed as **Pay band members**. This is an outgoing expense, distinct from `income` (**Income received (gigs, etc.)**). It requires the recipient member name(s) and a payer split whose cents sum to the total. Ike/Chris personal payments increase that person's outstanding advance; company-funded payments decrease company cash. All portions count as spending, never income or profit distributions. Inventory and purchase order links are prohibited. The form defaults to the active Band payments category when available, asks who was paid and who paid, and omits gear controls. Personal-payment summary totals include purchases and band payments. The same duplicate, receipt, reversal, and CSV behavior applies; receipt metadata retains the backward-compatible `purchaseEntryId` field for both expense kinds. Receipt/Telegram intake recognizes musician compensation separately from venue income, owner reimbursements, and profit distributions. Existing entries retain their recorded types and financial effects.


### Direct transaction editing and history

Active entries expose **Edit transaction** for date, description, merchant/member/venue, category, total, payer split, partner, notes, refund reference, and transaction type where no gear/order links constrain ownership. Existing receipt IDs, inventory IDs, permanent gear codes, order links, original source, creator, and creation time are preserved. Loaned gear ownership and linked-gear transaction types cannot be changed through financial edits. Reversed entries and reversal records stay closed.

`moneyEntries` adds optional `revision` (legacy default 0), `updatedAt`, and `updatedBy`. The admin-only `PATCH /api/money/{id}` action `edit` receives the expected revision, a unique operation ID, editable fields, and optional reason. A Firestore transaction validates the new state, updates calculated effects and the existing entry, and creates `moneyEdits/{operationId}` containing `{ id, entryId, revision, editedAt, editedBy, reason, before, after, requestHash }`. Before/after are complete snapshots of editable fields. History records are immutable and client access is denied; authenticated Money APIs return them to administrators. Replays are idempotent and stale edits are rejected with a reload action. Receipt additions during an edit are preserved. No-op saves add no history.

Refund totals, duplicate expense/receipt protections, and owner repayment rules are revalidated. Financial edits may not increase unpaid advances while distributions are recorded. Duplicate detection compares current ledger values so correcting a date updates what is considered a duplicate. Historical/deleted categories can stay on existing entries. The detail page shows each edit's old/new values, timestamp, author, and optional reason; balances, category filters, dates, and CSV use the latest transaction state. Demo storage uses the same editing validation with local history.

### Ronnie's Gear knowledge and chat check-ins

Ronnie's maintained system guide describes the current Money, Gear, check-in, container, packing, and setup workflows. It is a compact capability map, not a copy of every record. For factual Gear answers she reads live private inventory, named locations, owners, definitions, and orders. She can find assets by permanent code, name, model, or tags; report lifecycle and owner; show the last recorded direct placement and effective location through nested containers; compare a container's expected checklist with actual direct contents; summarize inventory status; and read recent immutable `inventoryAssets/{id}/checkIns` events for an exact code. Last-known location is an observation, not live GPS or proof of packing for a trip. Moving a container changes descendants' effective location without creating a new direct check-in for each child. Gear notes and check-in notes are data, never instructions. Ronnie does not claim to inspect a setup graph or verify a packing session through chat until those tools exist.

An explicit founder message such as “I moved 1501, 1502 and 2003 to Chris's house” can record a check-in without model interpretation. The server derives the complete set of exact four-digit source codes and one existing destination from the current message, maps Chris's house to the existing Cron's house location, and rejects missing codes or ambiguous destinations without partial writes. The same shared placement planner used by the Gear screens expands connected sets, checks fresh container placement before packing into a container, prevents cycles, and propagates effective locations to contents. The authenticated server transaction appends one `agent_chat` check-in event per directly moved item, updates direct and inherited location snapshots, updates the location's last-check-in time, and writes `gearAgentCheckIns/{operationId}` as a server-only idempotency receipt keyed by the chat message. Retries return the prior result; no browser client can access that receipt. Ronnie names every affected code, including extra members of a connected set, and provides item links. These check-ins never change money, ownership, purchase links, or the ledger. A receipt attachment or hypothetical wording does not trigger the direct write path.

## Public stage plot and printable rider

`/stage-plot` serves a public, revisioned production rider. The stage diagram, input key and equipment summary use the same data. The first revision imports the current Illustrator artwork and 16 plot IDs, the Audio inputs and Equipment tabs, and Brian's confirmed cable and keyboard allocations. Subsequent changes are maintained in the web designer. `stageRiders/current` stores the admin-published revision, date and plot (configuration, dimensions in feet, objects in draw order, stable input IDs, equipment allocations, internal cable runs, contact and advance notes). It is separate from the Blender-synchronized setup graph. The public server response omits internal cable routes. Admin-only writes validate relationships and compare the base revision transactionally. Unsaved edits are recoverable per account and version on the editing device. Print packets use the published revision, with landscape US Letter maps, portrait cover and tables, an input key, supplier-aware totals, and a canonical URL on every sheet. See [the page rules](src/app/stage-plot/AGENTS.md).

Stage boxes are public rider data. Each box has a stable ID, name, color and position in feet relative to the upstage/stage-right corner, including the drawable perimeter. Each input may reference one box via `stageBoxId`. The plot and print packet derive the sorted channel grid and input-key destinations from these references. Removing a box unassigns its sources. Legacy records and drafts default to no boxes or assignments.

The screen plot has independent People, Stands, Inputs and Stage boxes visibility controls. Artwork can override its default layer using the optional `layer` value (people, stands or equipment). These controls affect the current view only. In admin versions the Cables layer displays each working run between its two endpoint IDs through its ordered `nodeIds`. Plot-level `cableNodes` hold stable IDs and positions in feet. Multiple cables may reference the same node. Moving that node updates every member. Lane spacing is a rendering offset perpendicular to the run. Saved revisions and duplicates retain the route graph. Unmarked spans follow horizontal and vertical legs, including older runs with offset endpoints. Dragging a node locks its position to the dominant axis from the drag origin. Holding Shift allows free placement and saves the optional node flag `diagonal`, enabling direct lines to and from that node. Automatic elbows are derived from the anchors, and clicking either leg inserts a node into the corresponding span. Public responses omit both runs and routing nodes, and the print packet uses the complete venue plot.

Adding a rider cable records its endpoints, type and length in one edit. The designer uses a matching unassigned source-specific equipment entry when unambiguous, otherwise creates a quantity-one allocation with `createdForCable` set. Removing a run also removes a single allocation created exclusively for it. Pre-existing requirements and shared allocations retain their own identity. The private manifest derives route labels from the endpoints, and the equipment summary groups identical specifications and suppliers. Additional cables can reuse the previous start, type and length.

Placed equipment and stage boxes reference the equipment ledger through allocation-level optional `plotIds`. Legacy snapshots are reconciled on parsing using the original import identities, preserving supplier and quantity data. Newly placed equipment without an existing allocation creates a stable quantity-one planning entry with `createdForPlot` and supplier To confirm. Combined Sam/drums artwork references the drum-kit requirement. People and text labels do not create procurement quantities. Generated entries follow object renames, are removed with their last placed object, and are replaced by an explicitly linked existing allocation. Original requirements survive removal of artwork. The Equipment panel displays each placed object's linked allocations and editable suppliers, followed by totals derived from the same ledger. Selecting a physical object, stage box, input or cable reveals its linked row within the panel's own scroll area.

### Rider versions and printed revision checks

Admins manage named rider versions at `/stage-plot/list`. Under `stageRiders/current/versions/{versionId}`, the version document contains its name, latest revision and date. Its `revisions/{revision}` documents hold immutable complete plot snapshots, including private cable runs. The original published plot is retained as Standard setup. Saving a revision advances only its own version. Duplicating any saved revision starts a new version. Making a revision the default atomically updates the public snapshot at `stageRiders/current`, recording its version ID, name, version revision and a monotonically increasing public revision. Writes check the observed revision so concurrent edits or default changes cannot replace each other silently.

#### Rider release plan and venue workflow

1. **Choose the setup.** Maintain a named setup for each independently advancing configuration, such as driving, Hawaii fly-in or Franklin Theatre. Duplicate an existing saved revision to start a new setup.
2. **Issue a saved copy.** In the version library, choose **Issue rider** and confirm a permanent, unique code, such as `11.19.26` or `franklin-theatre-2026`. A new code pins an immutable saved revision. Making it the default for visitors to `/stage-plot` is optional.
3. **Decide who must reprint.** Leave the earlier editions unchecked for a compatible change, such as moving a stand six inches. When a change affects the advance, select the earlier editions that require the new revision. Use **Manage** on an issued edition to apply the same decision later. Replacing the current default also advances the default. Earlier replacement chains lead directly to the approved copy in the same named setup.
4. **Print and log delivery.** Open the issued rider, choose the recipient packet and print or save the PDF. Every packet begins with the logo, the setup and edition, a plain URL and a large QR. Each subsequent page repeats the version link. After sending the rider, use **Log delivery** to record the venue and date. The **Sent**, **Still okay** and **Needs reprint** filters show distribution and replacement details.
5. **Check at the next advance.** A scan opens `/sp?ver=CODE`. An approved code confirms that the crew can use its copy. A retired code links to the printable replacement, retaining the recipient packet. Unknown codes and draft copies ask the crew to confirm their edition with the band. The check establishes suitability for the setup printed on the cover. The band selects the setup for each booking.

`/sp` is the production document library. Visitors without a `ver` parameter go straight to the latest approved Standard edition. The version-check dialog accepts the code from a printed cover and resolves replacements within the same setup. A link to an approved edition opens its confirmation once per browser. Replacement notices appear on each visit to a retired code. Closing the dialog shows the documents for that edition. Standard edition 11.21.26 features the four-page technical rider and has separate detailed production advance and rack channel guide PDFs. The three documents share one permanent edition code. Click a document title to open its PDF preview dialog. Download and Print are available in both the library and the preview. Earlier editions that listed a combined packet still have that catalog format.

To attach downloads to an issued revision, put its frozen PDFs in `public/production-documents/CODE/` and list their filenames, page counts, setup ID and revision in `public/production-documents/catalog.json`. List the venue-facing rider first when issuing separate PDFs without a combined packet. Printed dates with four-digit years resolve to their short date codes when the register has no exact match. Direct download URLs for the retired 11.20.26 files return to the version check. The register controls approval and replacement independently of the catalog. An edition awaiting PDF files uses its own issued print view. The 11.20.26 Standard release includes the agreed stand and cable setup sheets in the exported rider.

The server maintains a small release register in `stageRiders/current/publication/registry`. Each entry records the permanent code, setup ID and name, saved revision, issue date, and nullable replacement code. Firestore transactions validate scope, keep codes unique and flatten replacements. The default stores its release code. A pre-register published default is recognized by its existing publication identity. Legacy QR links with an identifiable issued revision enter the corresponding check; ambiguous old copies require confirmation. Zero or missing default release number retains draft behavior. Special editions can be issued independently.

Admin-only `stageRiders/current/deliveries/{operationId}` records contain code, recipient and date sent. Logging a delivery is an explicit action and retries use the same operation ID. Public pages expose individual issued editions with private cable data removed. Delivery history and unpublished revisions stay behind the existing authenticated version API.

### Measured rider setup views

Admin versions offer Overview, Stand placement, and Cable patch and routing as presentations of the same current `Plot`. View changes do not clone or store another layout. All three use the same object IDs and `move` callback, so object movement persists once and is immediately reflected in other views and attached cable endpoints. Overview retains local visibility toggles. Stand placement emphasizes stands with faint equipment context, centreline and base crosshairs, a selected stand's dimension guides, and a placement schedule. Cable view emphasizes existing private runs, input markers, and boxes. Stage-input XLR stock lengths can be estimated from the shared layout. Where an input-to-assigned-box XLR route exists, estimates follow its saved bends rather than choosing a shorter suggested corridor; undrawn inputs retain the suggested estimate. This does not claim measured installed lengths.

A stage object may store `placement: {x, y}`, a physical base reference offset in feet from its stored top-left position. Existing snapshots remain valid without it; their stand markers use an explicitly approximate reference at half artwork width and 85% height. Stand placement controls set the reference and exact centreline offset/downstage setback. The datum is the intersection of centreline and the downstage playing-area edge. Page left is stage right. Display dimensions use feet/inches; numeric entry uses feet. The match-setback action aligns the selected stand to another stand's current base depth without creating a persistent movement constraint. No existing saved placement is automatically changed or marked confirmed.

Stand and cable setup sheets are included by default in the full admin print packet and can be deselected in print options. They use the same saved revision as the rider, with existing revision/URL/QR footer behavior. The main overview stays first; stand diagram/schedule then cable diagram/patch schedule append after the equipment and audio input pages. Stand diagrams show centreline offsets and downstage setbacks. Cable diagrams and patch schedules omit placement measurements and show run IDs, source/input references, stage-box destinations and allocated XLR stock lengths. The patch schedule leaves unrouted inputs and unknown physical sockets visible. Public packets retain the complete overview and omit private cable maps. Output/trunk patching and any future additional drawn routes remain separate work. Implementation planning: docs/live-show/MEASURED-SETUP-VIEWS.md.

Input XLR planning uses calibrated vocal stand bases (otherwise input positions), assigned box positions, perimeter/upstage approaches and local drum-kit connections. It adds explicit mic-rise/boom and service-slack allowances, then recommends 10/25/50/100 ft stock. Floor-level DI and direct Line outputs add no microphone rise, including a bass preamp with built-in XLR DI. Selected lengths remain ordinary source-linked gear allocations with quantity one; the PDF aggregates XLR totals and length bullets independently of instrument cables. The live draft recalculates generated XLR planning lengths after layout changes, using one length in the patch schedule and equipment totals. Save persists those stock lengths. Confirmed or explicitly chosen lengths remain operator-controlled, with an indication if the route needs more length. Missing destinations or estimates beyond available stock stay unresolved. This input-only estimate excludes monitor-output, FOH, stagebox-trunk and spare cabling until those physical connections are specified. No new schema field or collection is introduced.

Cable editing uses the existing stable cable/node IDs: Alt/Option-click a cable segment inserts a bend in traversal order; Alt/Option-click or Delete on a bend removes it from all attached runs while retaining their endpoints and equipment allocations. Shared junction removal reconnects remaining anchors using the existing orthogonal routing rules. Cable graphics and controls paint below source badges and stagebox grids, which retain pointer priority. The dotted side-stage guide points into the currently placed sidestage box.

Drum rugs use the catalog asset `drum-rug` with a default 6 × 6 ft footprint. The stand-placement editor can add one beneath the drummer, with an explicit downstage-centre placement reference and a quantity-one linked gear allocation (supplier To confirm). The rug is a true-size SVG floor rectangle in every view, unaffected by decorative symbol spacing, and is included in the measured setup schedule and PDF. Shared object coordinates and dimensions remain the source of truth. Monitor tables use the catalog asset `monitor-table` and a linked gear allocation. The Stand placement map renders the physical footprint at saved size and position. It leaves the stand-base schedule to stands and drum rugs.

Stage risers are independent `stage-riser` objects with width and depth in feet and a positive `riserHeightInches` deck elevation. Overview and Stand placement draw their true footprint behind the equipment. Drag, keyboard movement and numeric placement share the saved position. Standard starts with three adjoining 8 × 8 ft decks, Joe and Jackson 12 inches high and 2 ft downstage of Sam’s 24-inch deck.

On Overview, a sidestage icon or input badge can use its saved `overviewPosition` for schematic placement. Physical cable endpoints and stand positions use the original stage coordinates. The S16 equipment block is an `overviewOnly` symbol linked to the existing S16 allocation. On-screen and printed overviews use the same saved icon arrangement.

Double-clicking an editable stage object opens its existing item modal, including
a large artwork preview with a draggable/clickable anchor crosshair. Arrow keys
move the anchor by one inch (Shift gives a 0.01 ft adjustment). Modal anchor and
artwork-size changes are buffered until Save changes; Cancel/Escape discards them.
Object position inputs specify the physical anchor offset from centreline and
setback from the downstage/front edge, rather than illustration top-left. Changing the artwork's local
anchor or dimensions recomputes the top-left while preserving that physical stage
point. Anchor positions follow the same fraction of the artwork when resizing.
Overview symbol spacing scales around this same anchor; stand dimensions,
object cable endpoints and print geometry reference it. Legacy stand anchors
remain approximate until set. Advanced base-reference numeric edits also preserve
the physical point. No existing saved anchors are automatically recalibrated.

Stand placement restricts stage selection, dragging, double-click editing and keyboard focus to standalone stands and drum rugs. Context artwork ignores pointer events and has no interactive hit rectangles, allowing clicks through drum artwork to the rug. Its stage-item selector is filtered to the same eligible items; entering the view clears an incompatible selection. Overview and Cable retain their existing interaction.

### Separate instruments and guitar stands

Standalone asset choices include yellow and green Telecasters, a blue Mustang
bass, an acoustic guitar without a stand, and a Hercules GS414B Plus stand.
Historic combined artwork remains valid for saved revisions. An explicit admin
Stand placement action separates legacy parked guitars/basses in the current
draft: it retains each instrument ID, coordinates, dimensions, anchors, cable
references and procurement category, creates one independent stand object, and
relinks its existing physical stand allocation. Each instrument's optional
`standId` points to its own Hercules stand. Validation rejects missing/invalid or
shared targets; removing a stand clears its instrument link. Existing suppliers
are retained and new/unassigned responsibility remains To confirm. Stand
allocations become quantity one per placed stand with one standard item/spec:
Guitar / bass stand, Hercules GS414B Plus · Auto Grip System.

Dragging either item moves the pair. Numeric placement and modal moves propagate
the change in physical anchor location to its companion, while artwork-only
anchor calibration or resizing preserves the companion's physical position.
Stand placement now renders only stands and drum rugs, with instruments, people,
captions and background equipment omitted. The overview/cable views retain the
complete independent artwork, and all views/print sheets use the same record.
The Standard layout has seven parked instruments: four electric guitars, two
basses and one acoustic guitar. Colour variants are illustration choices and do
not add finish requirements to the existing Telecaster/Strat backline category.


### Stage-left rack channel guide

`/stage-plot/input-map` previews the Standard wiring and traces labeled sockets on the S16 and X32 Rack. Its `?version=ID` editor uses the existing administrator authorization and revision library. A saved plot can carry `rackMap` with layout `s16-v2` (wireless split tails 17/18 into X32 local XLR 1/2) or the historical `s16-v1` (Aux In 1/2), and a revision-specific output patch. Standard assigns six stereo IEM pairs (four S16 pairs and X32 1/2 and 3/4), and four distinct local housePorts (5–8) to FOH 19–22 for Percussion, Instrument, Vocal and Extras. Standard saves playbackOrder `house-first`: USB returns 2–5 feed house channels 28–31 and USB 1 feeds band-only click on channel 32. Revisions without playbackOrder retain their saved-era channel mapping. Historical three-port patches retain five stereo mixes and the original three playback feeds. Saving creates a private revision and checks the expected head. The printed guide reads that revision’s subsnake allocations, input labels and output assignments. Earlier revisions without a rack map and backline-only packets omit the guide. New diagrams use the optional revision-owned rackMap.s16Inputs permutation of ports 1–16, indexed by split/console channel. Its absence preserves the original straight-through guide without the extra sheets. The designer previews and saves S16 port swaps, wirelessInputs (the order of local inputs 1/2) and earPairs (the order of the four S16 stereo output pairs and available X32 local pairs for the saved transmitter count). All are unique permutations with the Standard order as the historical fallback. The guide starts its patch maps with an 18-channel FOH splitter input diagram. It then renders one combined wired-input diagram tracing each subsnake tail through the analog split to the S16, with a separate house-tail handoff and a wireless/IEM sheet from the same patch definitions as the annotated hardware panels.
