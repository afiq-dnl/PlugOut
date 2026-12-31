# MOBILE-DESIGN.md — PlugOut design direction (project memory)

Written by the `mobile-design-craft` skill (Inherited-direction lane). Keep this short; update only reusable decisions.

## Fixed brand (do not redesign)
- Black / white / lime `#C1FF72` only. Lime is a **fill** (bars, pills, buttons); never lime text on a light background (use `C.accentFg`).
- Semantic colours stay semantic: red = costs more / bad, yellow = estimate / caution. No other hues (the old blue/green/purple data colours were removed).
- Poppins + Inter, sentence-case headings, plain voice. See project memory for the full brand guide.

## Look (redesign, 2026-12-30, branch `redesign-dark`)
The approved design is the dark one: https://claude.ai/artifact/PRVY47F6J1HzhkJkucMpgD, source in `brand/redesign-dark/`. Dark is the default theme; light is a setting and must work on every screen.
- It should look like an ordinary, well-made app: real maps, real photos used sparingly, standard icons, clear type. **No vector illustrations, no 3D renders**; the user rejected both.
- Build every screen from `src/components/ui/kit.tsx` (`Page`, `TopBar`, `H1`, `H3`, `Sub`, `Btn`, `CircleBtn`, `Chip`, `Segments`, `List`, `Row`, `ToggleRow`, `Stats`, `Bar`, `Field`, `Note`, `Sheet`). Change the kit rather than restyling one screen.
- Depth comes from tone, not borders or shadows: `cardBg`, `innerBg`, `sheetBg`. Only things floating over the map get a shadow.
- Lime marks the one main action on a page, battery level and the route. A selected chip is the inverted neutral, not lime.
- Secondary text uses `textSub`. Text fields never get a `lineHeight` (iOS pushes typed text off its baseline) and set `keyboardAppearance` from the theme.
- Brand logos sit on a white tile, because several are dark blue or black.
- **Car photos and logos** are bundled (`assets/cars`, `assets/logos`) and listed in `src/core/data/carArt.ts`. Photos are real ones from Wikimedia Commons (free licences only), cut out so every car sits on the card the same way, with readable number plates blurred. Settings > Photo credits is required by the licences. Prefer bright, clean, front three-quarter shots of the right generation. To add a model: `swiftc -O scripts/art/car-cutout.swift -o cut-tool`, `cut-tool photo.jpg cut/<id>.png`, `scripts/art/car-photos.py`, then add the file, the model and the credit to `carArt.ts`. `npm test` (carart) fails if a model has no photo, a brand has no logo or a photo has no credit. Wikimedia blocks bulk downloads without a contact in the User-Agent and allows one request at a time.
- Words are plain and short, in sentence case. Say what the app does not know ("No status listed", "Battery level not set") instead of guessing.
- `ToggleRow`: the knob is always white. A knob colour that changes with the value sometimes doesn't apply on iOS.
- Chips and quiet buttons on a sheet use `onSheet` (grey in light mode; sheets are white).
- `Row`: extra buttons go in `actions`, beside the row. A button inside a button cannot be reached by screen readers.
- QA tip: the forum is intentionally empty in production. To see it populated, temporarily stub `getThreads` / `getThread` / `getReplies` in `forumService.ts`, then `git checkout` that file. Never seed the live database.

## Community moderation (Apple guideline 1.2)
- `supabase/02_moderation.sql` holds the rules: reports, blocks, suspensions and the word filter. The server enforces them; the app only shows the result. Run `npm run test:db` after any change to it.
- Reported posts and blocked people's posts are left out by the database's read rules. `Hidden` in `ForumScreen.tsx` only covers the moment before the next load.
- The three dots on a post or reply open `PostActions.tsx`. They never show on your own posts. Any new place that shows people's content needs them too.
- Refusals come back as `words_not_allowed`, `name_not_allowed` or `posting_suspended`; `postProblem()` turns them into words.
- Reports are handled in plugout-admin under Reports.

## Map and driving
- Chargers and services are two clustered `ShapeSource`s, never per-pin annotations. Chargers: lime bubble with a pointer, bolt and top power; a group is the same bubble with a charging-station icon, the count and a second bubble behind it. No outlines. Redraw with `scripts/art/charger-pins.py` (needs Pillow); the pointer tip sits 8 pt above the image's bottom edge, which `PIN_OFFSET` corrects. Workshops and tyre shops: dark rounded squares. Images are in `assets/map/`.
- The idle `<Camera>` sets `followUserLocation={false}` explicitly, and after a drive the map is flattened and reframed about half a second later. Until the map has stopped following the car it ignores camera moves.
- `fitToPoints()` keeps the route clear of the status bar and the bottom panel, whose height is measured (`routePanelH`).
- With location off, routes start from "Central Kuala Lumpur", say they are a preview, and offer "Turn on location" instead of "Start driving".
- Turning on Workshops or Tyre shops makes the nearby list show those instead of chargers.
- Restricted chargers are labelled, listed after public ones, and never chosen as the nearest charger or a charging stop.
- Charging stops (`chargeStop.ts` picks, `smartRouteService.ts` checks): the stop must be reachable with the current battery, on the right side of the highway, and the real route through it may add at most 12 km. Do not go back to choosing by distance along the way alone. Run `npm run test:chargestop`.
- The "You're here" prompt shows only within 50 m while driving, or within 150 m when End is pressed.

## Icons
- One icon library: `MaterialCommunityIcons` from `@expo/vector-icons` (it has the EV glyphs: `ev-station`, `ev-plug-type2`, `ev-plug-ccs2`, `car-electric`). Do not mix in Lucide/Feather/Ionicons.
- Run `npm run check:icons` after touching any screen. A wrong name does not crash, it renders a "?". The script validates every icon name passed to `name=` / `icon:` / `iconName` against the real glyph map and suggests the right name (e.g. `zap` → `lightning-bolt`). `npx tsc --noEmit` covers icons typed as `MCIName`.

## Installed agent skills and who wins
Skills in `.claude/skills/`: `mobile-design` (original), `mobile-design-craft`, `ui-ux-pro-max`, `expo-design-system`, `expo-animation`, `eas-app-stores`, `eas-update`, `react-native-best-practices`. Each vendored one has a `SOURCE.md` (upstream, pinned commit, local changes).
- **This file wins** when a skill disagrees: icons stay MaterialCommunityIcons (not SF Symbols), colours stay black/white/lime, tokens stay in `src/theme/` (do not add a second theme or a new styling library), no new dependencies without asking.
- `expo-design-system` / `react-native-best-practices` are audit tools here: use them to find hard-coded values or perf problems, then fix inside the existing system.
- `eas-update` and `eas-app-stores` can change remote state (OTA publish, App Store / TestFlight submit, costs). Always confirm project, channel and target with the user first; never publish to production unprompted.
- Not installed on purpose: `eas-simulator` (cloud sessions cost money), `eas-observe` (adds telemetry to the app), `expo-native-ui` / `expo-ui` (native HIG look and new packages would fight the brand).

## Data services: Overpass (workshops, tyre shops)
- Both go through `src/core/services/overpassClient.ts` (wired in `overpass.ts`): cache on a ~2 km grid (memory + AsyncStorage, 6 h), retry with backoff, endpoint rotation (`CONFIG.API.OVERPASS` + `OVERPASS_MIRRORS`, remembers the one that last worked), Retry-After, one request at a time, de-duplication, and stale-on-error. Requests carry `Accept` + `User-Agent` because overpass-api.de answers 406 to anonymous clients.
- `useNearbyWorkshops(enabled)` / `useNearbyTyreShops(enabled)` only fetch while the matching map filter is on, and only re-fetch after the user moves ~2 km.
- Run `npm run test:overpass` (or `npm test`) after touching the client (13 behaviour tests, no network). Mirrors are public volunteer servers: re-check them (`curl` a tiny query) if the pins stop loading; at last check overpass.openstreetmap.fr answered, kumi.systems was flaky.
- Workshops and tyre shops are ONE clustered `ShapeSource` (`servicesSource`, features carry `kind`), so the two kinds cluster together instead of stacking. Markers are dark rounded squares with a white edge (pre-rendered PNGs `pin-workshop`, `pin-tyre`, `cluster-service` in `assets/map/`, same recipe as the charger glyphs: draw with PIL from the MaterialCommunityIcons font at 3x). A cluster is the same square with its count on it, so dark squares = services and lime bubbles = chargers at every zoom.
- Every cluster marker is the same size (chargers get a slightly wider bubble from 100 up; the service square is 40 pt): the number carries the count, not the diameter. Clusters fade with the others while a route is active.
- Chargers (nationwide list, ~1,000 items, ~1.7 MB per download) are managed by `chargerSync.ts`, wired in `useNearbyChargers`: the last good list is persisted (`@plugout_chargers_v1`, ~470 KB) and shown instantly on launch; it is re-downloaded only when older than 15 min (also on returning to the foreground; never polled in the background); the store is only updated when the data changed (so the map does not re-cluster for nothing); an empty/failed download never replaces good data, and Google's 20 results alone (OpenChargeMap down) are only shown when there is no full list and never saved. It retries at 2, 4, 8 min up to 15. It used to download every 60 s (~100 MB/hour).
- `npm test` runs five suites (Overpass client, charger sync, charger info, charging stop, EV stats) with no network. Add new pure modules to `scripts/run-tests.js`.

## Favourites and saved places

- The heart on a charger's page saves it. "Where to?" lists Home, Work, other named places and favourite chargers before Recent, and is the only place they are added or edited. The map gets a Favourites chip once there is one.
- `src/core/utils/savedPlaces.ts` has the rules (tested), `src/core/store/saved.ts` keeps one list per account on the phone and syncs it with the `saved_places` table (`supabase/03_saved_places.sql`). Changes made offline, or before the table exists, wait on the phone.
- This is where people live: owner-only access, never in logs, cleared from the phone at sign-out, and trips to a saved place are not added to Recent.
