# MOBILE-DESIGN.md — PlugOut design direction (project memory)

Written by the `mobile-design-craft` skill (Inherited-direction lane). Keep this short; update only reusable decisions.

## Fixed brand (do not redesign)
- Black / white / lime `#C1FF72` only. Lime is a **fill** (bars, pills, buttons); never lime text on a light background (use `C.accentFg`).
- Semantic colours stay semantic: red = costs more / bad, yellow = estimate / caution. No other hues (the old blue/green/purple data colours were removed).
- Poppins + Inter, sentence-case headings, plain voice. See project memory for the full brand guide.

## Analytics screen (first screen polished, 2026-11-20)
- Hierarchy: big numerals carry the screen; section titles are sentence case, 18 pt, no icons or tracked caps.
- Depth comes from **tone, not borders**: cards use `cardBg(C)` (dark: `C.card`; light: `C.surface`), nested blocks use `innerBg(C)`, bar tracks use `trackBg(C)`. Light mode must keep a visible card edge, so never put a white card on the white page.
- No card-in-card. Stat tiles sit directly on the page.
- Scores are real meters (bar length = score); the old decorative rings were removed.
- Text floor: 11 pt minimum, secondary text uses `textSub` (never `textMuted` for anything readable). Tabular figures on changing values.
- Formulas stay (honest labelling) but live in one quiet "How it's calculated" block per section.
- Estimate tags: yellow icon, neutral `textSub` text (yellow text fails contrast on white).

## Next screens to bring in line
All main screens, sheets and auth screens are now on this system.

## Icons
- One icon library: `MaterialCommunityIcons` from `@expo/vector-icons` (it has the EV glyphs: `ev-station`, `ev-plug-type2`, `ev-plug-ccs2`, `car-electric`). Do not mix in Lucide/Feather/Ionicons.
- Run `npm run check:icons` after touching any screen. A wrong name does not crash, it renders a "?". The script validates every icon name passed to `name=` / `icon:` / `iconName` against the real glyph map and suggests the right name (e.g. `zap` → `lightning-bolt`). `npx tsc --noEmit` covers icons typed as `MCIName`.

## Community / Forum screen (polished 2026-11-20)
- Same system as Analytics: `cardBg` / `innerBg` helpers, no borders, lime fills only.
- Category colours removed: a category is a quiet icon + label in `textSub`. Only status keeps meaning: operational = lime fill, degraded = yellow tint, offline = red tint (status text stays `C.text`, never yellow/lime text on white).
- Active filter chip is the inverted neutral (`C.text` on `C.bg`), so lime stays reserved for the primary tab, FAB, Post/Send, voted upvote, and "operational".
- Removed the filler "N threads / Malaysian EV Community / Crowd-verified" strip; the count is a one-line caption. No emoji headings.
- Reputation tags are a single text line (`Long-range driver · Tesla owner`), not grey micro-pills.
- QA tip: the forum is intentionally empty in production. To see the populated UI, temporarily stub `getThreads` / `getThread` / `getReplies` in `src/core/services/forumService.ts` with fixture data, then `git checkout` that file. Never seed the live database.

## Installed agent skills and who wins
Skills in `.claude/skills/`: `mobile-design` (original), `mobile-design-craft`, `ui-ux-pro-max`, `expo-design-system`, `expo-animation`, `eas-app-stores`, `eas-update`, `react-native-best-practices`. Each vendored one has a `SOURCE.md` (upstream, pinned commit, local changes).
- **This file wins** when a skill disagrees: icons stay MaterialCommunityIcons (not SF Symbols), colours stay black/white/lime, tokens stay in `src/theme/` (do not add a second theme or a new styling library), no new dependencies without asking.
- `expo-design-system` / `react-native-best-practices` are audit tools here: use them to find hard-coded values or perf problems, then fix inside the existing system.
- `eas-update` and `eas-app-stores` can change remote state (OTA publish, App Store / TestFlight submit, costs). Always confirm project, channel and target with the user first; never publish to production unprompted.
- Not installed on purpose: `eas-simulator` (cloud sessions cost money), `eas-observe` (adds telemetry to the app), `expo-native-ui` / `expo-ui` (native HIG look and new packages would fight the brand).

## Navigation / map screen (polished 2026-11-20)
- Same system again. Floating things over the map (search card, Filter pill, "N nearby" pill, recenter button, nearby cards, route/HUD panels) use `cardBg` + a soft shadow (`lift`) + a hairline edge (`floatEdge`), because a dark card on a dark map has no contrast without one.
- Map pin colours are semantic and live in constants at the top of the file (`PIN_DC` lime = DC fast, `PIN_AC` white, `PIN_REGIONAL` amber, `PIN_OFFLINE` grey). Workshops and tyre shops are dark rounded squares with a white border (`PIN_SERVICE`), never blue/purple, and a different shape from charger circles. The sheets and cards reuse the same constants so legend and pins always match.
- Navigation mode: near-black maneuver banner with a lime turn tile and black icon; user arrow is a dark disc with a lime arrow (reads on light and dark maps). Recentre button is a lime fill with black text (the old accentFg fill made the label invisible in light mode).
- Secondary text uses `textSub` (never `textMuted` for anything readable). Sheets and modals are tonal (no borders), sentence-case labels, 12+ px text.
- Status bar: the map is full-bleed under it, so while the Navigate tab is showing, NavigationScreen mounts its own `<StatusBar>` (expo-status-bar merges by mount order, so it overrides the app-level one in App.tsx and hands control back when the tab is left). Text is light when the map is the night style or while navigating (dark banner), dark otherwise; the app theme toggle no longer decides it there.
- Charger pins are one clustered `Mapbox.ShapeSource` (`chargersSource`) with `CircleLayer`s + `SymbolLayer`s, not per-charger `PointAnnotation`s (~1,000 of them were heavy and cluttered). Clusters are dark discs of one fixed size with a lime ring and a white count; tapping one zooms to `getClusterExpansionZoom`. Single pins are coloured circles (DC / AC / regional / offline) with a dark glyph. Tapping a pin opens the charger sheet, and pins ignore taps while navigating or while a route analysis is showing.
- Cluster options (`clusterRadius`, `clusterMaxZoomLevel`) are only read when the native source is created, so changing them needs a remount: the source's `key` includes `CHARGER_CLUSTER_RADIUS`. Current radius is 80.
- Pin glyphs are PNGs in `assets/map/` (`pin-bolt`, `pin-plug`, `pin-bolt-outline`, 42x42), rendered from the MaterialCommunityIcons font, because `SymbolLayer` cannot draw icon fonts. Regenerate them if a glyph or colour changes.
- Route preview framing: the camera fits the whole route geometry (plus the suggested charge stop), not just the two endpoints, and keeps it clear of the status bar, the locate button and the summary panel. The panel's height is measured with `onLayout` (`routePanelH`), so the fit stays correct when the panel changes size (loading, charge stop added) and is redone when navigation ends and the preview returns. Padding lives in `fitToPoints()`.
- Arrival prompt: the "You've arrived! Start charging?" modal shows only when the user is actually there: automatically within 50 m of the destination while navigating, or when they press End Navigation within `ARRIVAL_PROMPT_RADIUS_KM` (150 m). Ending navigation early, far away, shows nothing. It also only uses `arrivalCharger`, i.e. `destinationCharger` while it is still the destination (that state is only cleared by the route panel's close button, so it can go stale).
- While a route is loading, previewed or driven (`routeActive`), cluster discs and counts fade to 30% opacity (300 ms transition) so the route leads; single pins stay fully visible because they are the real charging options. They return to full strength when the route is closed.
- The idle `<Camera>` sets `followUserLocation={false}` explicitly. Both `<Camera>`s share one React slot, so just dropping the prop after navigation left the native camera tracking the user and made every later `fitBounds` (the route fit) a silent no-op.

## Profile sheets, Add Vehicle and Auth (polished 2026-11-20)
- Same system everywhere. `cardBg` / `innerBg` helpers (also in `AuthScreen`, `ResetPasswordScreen`, `DashboardScreen`), no borders, sentence-case labels, type from `T` tokens, 52-54 pt controls.
- Settings is a grouped list built from `SettingsGroup` + `SettingsRow` (DashboardScreen): rows are 54 pt with a 20 pt icon, hairline dividers inset past the icon, Delete account in its own red group. Use these two for any new list-style screen (`onPage` when the group sits on the page background instead of inside a sheet).
- Text inputs must not carry a `lineHeight` (use `INPUT_TEXT`, or `fontFamily` + `fontSize` only) and should fill the field height; on iOS a line height pushes typed text off the icon/placeholder baseline and can clip descenders.
- Selected chips (connector types, filters) are the inverted neutral (`C.text` on `C.bg`); lime stays for the one primary button per screen. Secondary buttons are tonal, never outlined.
- Brand logo tiles (Add Vehicle, onboarding) keep their own brand colours because they are the brands' logos; everything around them is tonal. Brand grids use 3 equal columns that fill the width.
- Auth landing: no glow/gradient decoration; hero logo, one-line promise, three features, Get started (lime) + Sign in (tonal).
- Use `email-outline`, not `mail` (`mail` is an old newspaper-looking glyph in the MDI set).
- Not visually checked: onboarding "How many EVs" and "Confirm your vehicles" steps (they share the verified tokens), Settings and Add Vehicle in dark mode.

## Data services: Overpass (workshops, tyre shops)
- Both go through `src/core/services/overpassClient.ts` (wired in `overpass.ts`): cache on a ~2 km grid (memory + AsyncStorage, 6 h), retry with backoff, endpoint rotation (`CONFIG.API.OVERPASS` + `OVERPASS_MIRRORS`, remembers the one that last worked), Retry-After, one request at a time, de-duplication, and stale-on-error. Requests carry `Accept` + `User-Agent` because overpass-api.de answers 406 to anonymous clients.
- `useNearbyWorkshops(enabled)` / `useNearbyTyreShops(enabled)` only fetch while the matching map filter is on, and only re-fetch after the user moves ~2 km.
- Run `npm run test:overpass` (or `npm test`) after touching the client (13 behaviour tests, no network). Mirrors are public volunteer servers: re-check them (`curl` a tiny query) if the pins stop loading; at last check overpass.openstreetmap.fr answered, kumi.systems was flaky.
- Workshops and tyre shops are ONE clustered `ShapeSource` (`servicesSource`, features carry `kind`), so the two kinds cluster together instead of stacking. Markers are dark rounded squares with a white edge (pre-rendered PNGs `pin-workshop`, `pin-tyre`, `cluster-service` in `assets/map/`, same recipe as the charger glyphs: draw with PIL from the MaterialCommunityIcons font at 3x). A cluster is the same square with its count on it, so squares = services and circles = chargers at every zoom.
- Every cluster marker is the same size (`CLUSTER_DISC_RADIUS`, 20 px for chargers; the service square is 40 pt): the number carries the count, not the diameter. Clusters fade with the others while a route is active.
- Chargers (nationwide list, ~1,000 items, ~1.7 MB per download) are managed by `chargerSync.ts`, wired in `useNearbyChargers`: the last good list is persisted (`@plugout_chargers_v1`, ~470 KB) and shown instantly on launch; it is re-downloaded only when older than 15 min (also on returning to the foreground; never polled in the background); the store is only updated when the data changed (so the map does not re-cluster for nothing); an empty/failed download never replaces good data and retries at 2, 4, 8 min up to 15. It used to download every 60 s (~100 MB/hour).
- `npm test` runs both service suites (Overpass client, charger sync): 26 behaviour tests with a fake clock, no network. Add new pure services to `scripts/run-tests.js`.

