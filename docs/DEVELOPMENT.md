# Development guide

Setup, data updates, deployment and verification for contributors. For the museum itself, see the [README](../README.md).

## Getting started

```bash
npm install
npm run dev            # http://localhost:3000
```

The app reads the bundled snapshot, so that's all you need. Optional extras:

```bash
# Set WIKI_USER_AGENT first (see .env.example): Wikimedia asks every client
# to identify itself.

# Pull the collection from Wikipedia. Resumable: each artist is cached in
# data/wikipedia/artists, and --refresh re-fetches them all.
npm run ingest
npm run ingest -- --refresh
npm run ingest -- --new      # artists just added to scripts/seed.ts: only they are re-checked (minutes)

# Re-check the snapshot in place (non-artworks, images, dates, sizes,
# copyright, credits) and write a report. --dry-run writes nothing.
npm run repair-data

# Refresh only the enrichment (sizes, pageviews, ids, dates).
npm run enrich             # --dry-run, --keep-years, --keep-foreign

# Copy the gallery music into public/audio (needs ffmpeg with AAC).
npm run fetch-music

# Load the snapshot into Postgres (e.g. Neon) and read from it instead:
# put DATABASE_URL in .env.local, then
npm run load-db            # --allow-removals to drop artists the cache lacks
```

With `WIKI_HTTP_CACHE=<dir>` the scripts save API responses on disk. File
metadata and Wikidata claims also reuse records by file or item, so changed
batch boundaries don't trigger lookups of unchanged works.

`load-db` fills staging tables and swaps them in with one short transaction,
so it can run against a live database. Every gallery is prerendered at build
time and refreshed hourly.

### Data archive and the site snapshot

Other sources (WikiArt so far), Wikidata life facts, our own taxonomy
(`data/taxonomy/`) and a DuckDB warehouse in our own format
(`data/museum.duckdb`) are run by a local Dagster (`run_dagster.cmd`,
<http://127.0.0.1:3080>). See [`archive/README.md`](../archive/README.md).

The site reads `data/site/museum.json` when it exists: the ingest's snapshot
plus the works only WikiArt has, for public-domain artists. Otherwise it reads
`data/wikipedia/museum.json`. The full refresh, in order:

```bash
npm run ingest && npm run repair-data          # data/wikipedia
archive/.venv/Scripts/python -m archive.wikimedia manifest
archive/.venv/Scripts/python -m archive.wikidata artists
archive/.venv/Scripts/python -m archive.warehouse build
archive/.venv/Scripts/python -m archive.fingerprints
archive/.venv/Scripts/python -m archive.warehouse build
archive/.venv/Scripts/python -m archive.commons fetch   # data/commons: works only Commons has (thin galleries, museums' categories); it reads data/site, so new artists need an archive.site first
archive/.venv/Scripts/python -m archive.site   # data/site/museum.json, rooms.json (`archive.site rooms`: rooms.json only)
archive/.venv/Scripts/python -m archive.guide build   # data/site/guide: audio guide scripts
archive/.venv/Scripts/python -m archive.phases        # data/site/phases.json: the phases galleries follow
archive/.venv/Scripts/python -m archive.films fetch   # data/films/films.json: films about each artist, from their Wikipedia articles' links (reads data/site; the articles' links and every answer kept in data/films)
archive/.venv/Scripts/python -m archive.site films    # hangs them on the artists in data/site/museum.json (archive.site does it too)
archive/.venv/Scripts/python -m archive.site sizes    # puts wrong sizes right in data/site/museum.json (archive.site does it too): sides swapped, a decimal point lost, and the wrong units listed in archive/size_fixes.json; then archive.guide build
npm run load-db                                # reads data/site when present
```

(or Dagster's `wikidata_facts` then `warehouse_build` jobs after the ingest).
WikiArt images load from `uploads*.wikiart.org`, allowed in the CSP
(`next.config.ts`).

## How it's built

- **Routes:** `/` the timeline; `/museum/<artist>` an artist's gallery (prerendered); `/rooms` make a room and
  `/room?...` walk it (rendered on request: the selection, the room's design and its floor plan are the URL,
  `src/lib/room-query.ts`, chosen and hung by `src/lib/rooms.ts`; a room with floors has `&f=2` ..., joined by an
  elevator by the entrance); `/museums/<slug>` a recreated museum (`src/lib/museum-rooms.ts`), an ordinary room
  link; `/api/room` the picker's live count and preview (`?preview=1`); `/api/room/works?q=` the picker's search for works to add (title and
  artist words, `&a=` one artist's best known); the picker's drag and drop is `src/app/rooms/drag.ts` (a moved
  work is recorded in the link as `artist/painting@floor:place`, only the works moved); `/api/guide/<artist>` the audio guide's scripts (`data/site/guide`); `/api/work/<artist>/<work>` a work's
  tags, museums and same-year works for the inspect panel; `/api/films/where` whether the visitor is in Greece
  (ERT's films that play there only); `/surprise?from=<artist>` a gallery from another
  period (the "Surprise me" at a gallery's end); `/furniture` (development only) every
  room style's furniture (the layout picks among it room by room), for modelling it.

- **A real building, to plan** (`src/lib/spaces.ts`): a recreated museum can be walked as its building stands
  instead of as suites of rooms joined by an elevator. A space is a small description: each room a rectangle in
  metres where it really is (its place, length and doors from OpenStreetMap's indoor survey,
  `scripts/osm-rooms.mjs`; its width and height from photographs, against something of known size in them), its
  look (a room style and what the real room changes of it, `theme.ts` `RoomStyle`: wall, floor, plinth, frieze,
  the vault's form (`vault`: coves round a skylight, a round barrel glazed along its crown, a closed cloister
  vault), an `attic` (set back behind a gallery where the room is wider above its cornice), the glazing,
  ornament on the coves, a cord or rail before the walls, the door cases, niche bays), the doors and windows,
  the free-standing walls (bare, or in a stone surround; hung or not), the works with a known place (one may be
  a `shrine`: behind glass with a shelf and a curved rail, the Mona Lisa), and photographs of its ceiling. A
  room's link names its space (`sp=louvre-denon`); the link's floor plan then gives each room of the space its
  works, so they are chosen, kept and moved with the room picker like any other room's. A room's own works (`works`:
  what the museum hangs in it) take its walls first, others of its collection fill what is left; the rooms
  themselves cannot be moved or removed in the picker. The settings panel credits the plan and the photographs.
  `plan-layout.ts` hangs each room's works on its own walls and free-standing walls, clear of doors, columns and
  niches (small works two high; `rows: 2`: great canvases in two rows), cuts a long gallery into bays that hang,
  light and load one by one, sets seats down the middle (`seatEvery`) and keeps the visitor behind a room's cord;
  `plan-nav.ts` is where one may walk, what a line of sight meets and the way from room to room (`layout.ts`
  `confine`, `planRoute`, `firstWallHit` follow it when a layout has a `plan`); `plan-geometry.ts` builds each
  room's walls with their doors and windows, plinth, frieze, cornice, ceiling, arches on paired columns (each
  arch its own marble) and floor; `PlanRooms.tsx` draws the rooms around the visitor, each with its own
  materials (the room AO and the floor's boards follow the room's own frame, `room-shading.ts` `uRoomFrame`),
  all the floors sharing one reflection (`room-floor.tsx` `PlanFloors`), and each room gets its own reflection
  probe the first time one stands in it (`Room.tsx` `EnvSetup`). A plan's rooms are daylit from their glass, so
  they use fewer lights than a suite (six spots, two area lights; four and one in the fast tier).
- **A real ceiling, photographed** (`spaces.ts` `photos`, `plan-relief.ts`): stucco figures, gilding and painted
  vaults are not modelled but taken from photographs of the room on Wikimedia Commons (loaded from there as the
  paintings are, credited in NOTICE.md). Each photograph is laid on the surfaces it shows (a side's cove, its
  attic, the skylight's frame, a vault's flat top, a dome, a barrel vault's `end` wall) from where it was taken: `scripts/fit-photo.mjs` finds the
  camera's place, turn and lens from a few places marked on the picture whose position in the room is known,
  and `plan-nav.ts` `photoUV` gives every point of the surface its place on the picture. A side without a
  photograph of its own takes the opposite side's (`turned`), a row of like panels is carried on past the picture's
  edge (`shift`), and a painted cove with a repeating pattern is one photographed stretch of it (`tile`: its four
  corners on the picture, repeated `every` so many metres, every other one mirrored so that no seam shows). Each
  photograph has a `gain` and `black` so the sides sit together; they are drawn outside the renderer's tone curve
  (it would take a photograph's shadows down a second time), so what is on the screen is the photograph times its
  `gain`: match the sides by comparing the same part of each picture. On the full tier a patch with `relief` is raised where the photograph is light (white
  stucco, gilt frames) and every raised point looked up again on the picture, so figures stand before their
  ground and shift against it as one walks; the fast tier keeps the picture flat and loads a smaller one. Where
  an attic is set back, what the camera could not see behind the cornice is carried down from what it saw.

- **A classical building** (`plan-classical.ts`, `plan-ornament.ts`; the National Gallery's Barry Rooms): rooms
  with their corners cut off (a room's `corner`), columns with modelled Corinthian capitals in an opening (a
  door's `order`: under a beam or an arch), an entablature with its mouldings (`entablature`), coffered barrel
  vaults, a dome on spandrels, a lantern over a cove, painted lunettes, gratings in the floor, lamps on a hung
  track. The mouldings and capitals are geometry; the fast tier builds them with fewer steps.
- **Daylit rooms** (`RoomStyle.even`): a room whose walls the real daylight fills evenly takes that light on its
  walls, stone, gilding and ceiling, and leaves the pictures' lamps to the pictures and the floor (the
  `MUSEUM_NO_SPOTS` variant in `room-shading.ts`). It looks like the photographs, without a pool of light over
  every frame, and those surfaces skip the lamps' share of the shading.
- **What a space costs.** Rooms no open door shows are not drawn (`plan-nav.ts`, `suite-runtime.ts`); on the fast
  tier the rooms take a stand-in environment of their own colours instead of a captured one (`room-env.ts`,
  `quality.ts` `capturesProbe`), and plain materials share one program, so a building needs about 22 programs to
  start instead of about 50 (each is a freeze in Firefox). The rooms' surfaces are drawn once as depth alone before
  they are shaded (`PlanRooms.tsx` `DepthFirst`): the picture is the same to the pixel, and rooms of columns and
  coffers take about a tenth less time a frame (the plain ones the same). A room of a space may hang up to 200 works
  (`room-query.ts` `MAX_SPACE_WORKS`), a floor of rooms 120.

- **Rooms that differ** (`layout.ts`): each room has its own width (`SuiteRoom.halfWidth`: the suite's
  `hallWidth` or, now and then, wider) and each doorway its own centre (`Doorway.x`: on the axis or stepped
  to one side, zigzagging), seeded by the works so a gallery is the same on every visit. A palace's arches and
  the doorway a short suite's flagship closes keep to the axis. The walls, coves, rails and floor follow
  (`room-geometry.ts`); the room AO knows each room's width and each doorway's centre (`room-shading.ts`
  `setCrossWindow`); collision, routes and sight lines go through the doorways where they are (`confine`,
  `planRoute`, `firstWallHit`).

- **The films' corner** (`src/components/cinema`): an artist with films (`films` in museum.json, from
  `archive/films.py`) gets them in a corner of the second room (a single room's own): the room holds half a
  room's works, is as wide as the corner needs and nearly square, and its near doorway steps to the right. A
  free-standing wall of its works stands on its left, joined to the near wall (`layout.ts` `FilmNook`; its works
  carry `partition`, lit from a rail of their own); behind it two rows of the room style's chairs (the hall's
  furniture) face a plain screen on the near wall, the projector on its stand behind them (`FilmNook.tsx`,
  `Projector.tsx`). It adds no lights: the room materials darken behind the wall and take the picture's colour
  (`roomNook` in `room-shading.ts`, set each frame from the film). Open streams (ERT's HLS, Commons, the
  Internet Archive) play as a video texture whose colours light the beam and the corner; YouTube, Vimeo and
  Dailymotion play in their own player behind a hole in the canvas (`film-deck.ts`). Walking in starts the
  film, walking out pauses it; the top bar's Films takes one there (the teleport API's `films`).

- **Next.js 16** (App Router). The timeline and all 572 galleries are
  prerendered; data comes from the JSON snapshot (`data/site`).
- **React Three Fiber / three.js** galleries that only render when something
  changes (`frameloop="demand"`), so standing still costs no frames.
- **Suites** draw only what you can see: the neighbouring rooms, the works near
  you, and a fixed pool of 16 spotlights handed to the works in view, so
  walking never recompiles a shader. Textures load in steps as you get closer
  (thumbnail, wall, close-up, inspect).
- **Images** load straight from Wikimedia's servers at fixed thumbnail widths
  ([`src/lib/img.ts`](../src/lib/img.ts)), retrying if Wikimedia is busy.

## The timeline

The timeline is coded from scratch in `src/components/timeline/`: React, plain
DOM and SVG, no charting library. GSAP only tweens the fly-tos (zoom on a log
scale, so a long flight feels like travel).

- **One transform.** Zoom and pan are one `{ k, x, y }` (`timeline-math.ts`):
  `k` stretches the years (1× to 80×), `x` pans, `y` scrolls a wall taller
  than the screen. Wheel, pinch and drag write to a ref, and React renders at
  most once per animation frame.
- **Layout is a pure function, rerun every frame.** `computeWallLayout` and
  `computeStarLayout` take the data, the viewport and the transform and return
  boxes in screen pixels: plain loops over 573 artists in 35 periods, with no
  layout reads from the DOM. What zoom doesn't change is computed once: the
  period lanes (`assignLanes`, best-fit interval packing), each star's year
  and each constellation's figure (a minimum spanning tree).
- **Gallery Wall.** Each period owns its own stretch of its lane, so rows can
  never collide and need no search. A bisection finds the row height at which
  the lanes near the screen share the height; lanes fade in and out smoothly,
  so nothing jumps.
- **Culling.** Every row and star has an `onScreen` flag (the screen plus a
  margin). Off screen it renders as an empty, memoised button parked outside
  the view, so the DOM keeps one focusable node per artist for Tab and screen
  readers, but only what is in view is drawn. Grid lines and axis ticks are a
  few SVG paths, and each constellation is one path.
- **Labels never overlap.** `text-measure.ts` measures each string once on a
  canvas at 100 px and scales it (an estimate until the web fonts load). Wall
  titles sit on a rail above each lane (`placeRail` in `label-place.ts`),
  inside their band or as a callout with a leader. The Star Map places
  portraits and names greedily, largest body of work first, on an occupancy
  grid of 32 px cells, and steers them off constellation lines. What doesn't
  fit waits until you zoom in.
- **Starfield.** Three pre-rendered SVG tiles, each moved by one compositor
  transform and twinkled by CSS opacity, so it never repaints. The Star Map
  uses no CSS filters.

No timeline frame times are recorded yet: `perf-probe.mjs` measures the 3D
galleries only. `node scripts/verify-e2e.mjs` checks that no two visible labels
overlap: with All artists on, in both views, at the overview and zoomed in;
and on the Star Map at eight screen sizes (360×740 to 1600×900). To time the
timeline, record a Chrome DevTools Performance trace while zooming with All
artists on.

## Performance

Measured with `node scripts/perf-probe.mjs <slug> <baseUrl>` on a production
build (October 2026; headless Chrome, ANGLE/D3D11 on an RTX 4070, 1600×900).
The nine-room Caravaggio suite was walked end to end. Draws and framebuffer
binds are per rendered frame while walking. All 28 shader programs were
linked behind the entry doors; the count stayed at 28 throughout the walk.

| Gallery | Rooms | Draws / frame | FB binds | Idle frames | Programs | Images at doors → after full walk |
|---|---|---|---|---|---|---|
| Caravaggio | 9 | 15–103 | 7 | 0 | 28 → 28 | 2.68 → 30.89 MB |

Firefox (November 2026, `scripts/browser-probe.mjs`, on integrated AMD graphics): Firefox compiles every shader
program on the page's own thread, and on Windows each lit program goes through Direct3D's compiler. With
three.js's lights written out once per light (16 spots, 4 area lights) a gallery's 35 lit programs took 0.5 to
0.9 s each: the page was frozen for 21 s before the doors opened. Three changes brought that down:
the spot and area lights are real loops on Windows (`renderer-shader-patches.ts`: a third of the compile time,
and a frame 13 % cheaper); the floor reflection's programs are compiled only where the reflection is drawn
(`Gallery.tsx` `precompile`: half the lit programs in the fast tier); and Auto takes the fast tier for the name
Firefox gives integrated AMD graphics (`quality.ts`; on a computer with two cards Firefox on Windows draws on
the integrated one, whatever the page asks for). What each part of a frame costs there, at 1600×900: an area
light about 4 ms, edge smoothing 5 ms, the floor's reflection 2 ms, image-based lighting 5 ms, eight spots 2 ms.

## Deploy

Artist galleries are served one floor at a time, with at most six rooms per floor. The first floor keeps the
original `/museum/<artist>` URL; later floors use `/museum/<artist>/floor/<number>`. All floors are prerendered
and keep every work and phase. Films stay on the first floor. Custom museums retain their authored floor plans.
After entering, two low-priority requests warm the current floor's wall images in the browser cache, without
decoding or uploading extra GPU textures. Leaving cancels this work. The elevator fetches another floor only
when selected; the floor picker can jump directly to any floor. Data Saver and 2G connections skip background
image preloading.

Any Node host works (`npm run build && npm start`, or the Dockerfile). On
Vercel the project builds as it is; set `DATABASE_URL` only if you use
Postgres.

## Tests and tools

- `node scripts/verify-e2e.mjs [baseUrl]`: timeline behaviour checks.
- `node scripts/check-floors.mjs [baseUrl]`: desktop and touch floor navigation, elevator rides, history,
  direct links and 404s; set `VERIFY_REAL_IMAGES=1` to use the real artwork hosts instead of fixtures.
- `node scripts/suite-check.mjs`: walks a gallery suite (collision, doorways,
  navigator, inspect).
- `node scripts/perf-probe.mjs <slug> [baseUrl] [label]`: rendering cost.
- `node scripts/browser-probe.mjs <firefox|chrome> [path] [tier] [baseUrl]`: a gallery in Firefox or Chrome: how
  long the page is frozen while it loads and in which WebGL calls, the programs linked, the tier Auto picks, a
  frame's true cost standing and after walking (`W`, `H`, `DSF`: a screen's size and scaling; Firefox once
  needs `npx playwright install firefox`).
- `FX_CODE=<access phrase> node scripts/check-fx.mjs [baseUrl]`: hidden-tools startup on fast/full desktop
  and touch, unchanged light counts at unlock, effects budgets, marker hits, restoration and zero idle frames.
- `node scripts/shot-museum.mjs <slug> <prefix> [baseUrl]`: gallery screenshots.
- `node scripts/osm-rooms.mjs <south,west,north,east> <level> [axisRoom] [filter]`: a building's rooms and doors
  from OpenStreetMap's indoor survey, in metres: where each lies in the building's frame, and the room in its
  own frame (its true length and width, its doors by wall). `OSM_CACHE=<folder>` keeps the survey's answer.
- `node scripts/shot-space.mjs <slug> [outDir] [prefix] [tier] [baseUrl] [--at name:x,z,yaw] [--views file.json]`:
  a recreated building room by room (a view down each room, a wall, the ceiling), or from each camera of a views
  file (a photograph's own place and lens), to set beside photographs of it.
- `node scripts/fit-photo.mjs marks.json`: where a photograph of a room was taken from (place, turn, lens), from
  places marked on it; what a space's `photos` and a views file take.
- `node scripts/pair-shots.mjs <views.json> <photoDir> <shotDir> <prefix> <outDir>`: each photograph beside the
  model's screenshot from the same place.
- `node scripts/check-space.mjs <slug> [baseUrl] [part]`: a recreated building's plan (every room reached, works
  on their walls under the cornice, seats clear) and a walk through every door and at every room's walls. A large
  building takes minutes: run its parts (`1/3`, `2/3`, `3/3`) side by side.
- `node scripts/fps-space.mjs <slug> [baseUrl] [full|fast|both] [room-id,room-id]`: a frame's cost in each room of
  a recreated building, by graphics tier (headless: the integrated graphics, a weak laptop). One at a time: two
  share the card and both read slow.
- `node scripts/cost-space.mjs`: what of a room costs what (see its header).
- `node scripts/error-sweep.mjs [baseUrl]`: console-error sweep.
- `npm run check-layout`: collection and room-navigation checks up to 10,000 works.
- `npm run test:performance`: painting-upload priority, cancellation and frame pacing; identical hall geometry
  and room draw ranges when bounds calculations are deferred until the final merge; floor limits, artwork
  preservation and bounded, cancellable preloading.
- `npx tsx --test scripts/ingest.test.ts scripts/lib/wiki.test.ts scripts/lib/passes.test.ts scripts/lib/metadata.test.ts scripts/lib/item-cache.test.ts`:
  source validation, catalogue pagination, category traversal, series
  handling and stable metadata reuse.
- `node scripts/record-demo.mjs [baseUrl] [out.mp4]`: records the one-minute
  tour.

