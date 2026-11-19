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
Profile/Dashboard is already close to the brand. Not yet polished: Community/forum, charger detail sheets, Settings.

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
