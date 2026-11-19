# Foundations

Type, color, spacing, icons, and words. Mobile values throughout - points and dp, not CSS pixels.

---

## Typography

### Start from the system font

SF Pro on iOS, Roboto on Android. Both ship optical sizing, tracking tables, and legibility tuning you will not reproduce. They also respect the user's text-size setting for free.

A custom face is an expressive-surface decision. When you use one, it takes display and title roles; body and captions stay on the system font. A custom face at 13 pt in a dense list is a legibility cost with no payoff - nobody reads a timestamp and admires the typeface.

### The scale

Six roles is enough. Define them once, name them by use, and deviate as little as possible.

| Role | iOS | Android | Weight | Line height |
|---|---|---|---|---|
| Display | 34 | 32 | 700 | 1.1 |
| Title | 22 | 22 | 600 | 1.2 |
| Headline | 17 | 16 | 600 | 1.3 |
| Body | 17 | 16 | 400 | 1.45 |
| Label | 15 | 14 | 500 | 1.3 |
| Caption | 13 | 12 | 400 | 1.3 |

Floors: never below 11 pt for anything a person must read. Weight 400 or heavier below 18 pt - Thin and Light disappear at text sizes and are display-only above 28 pt.

### Tracking and leading move with size

Letter-spacing is size-specific; one value for the whole app is wrong somewhere.

- Large display type wants slightly **negative** tracking (`-0.02em` and up) - letters read too far apart as they grow.
- Small uppercase labels want slightly **positive** tracking, or they crowd.
- Body copy at reading sizes wants neither.

Line height moves inversely: tight on headings, loose on body. Anything that wraps to three or more lines gets at least 1.4 even in a height-constrained row.

### Build hierarchy from weight + size together

Weight adds presence without taking space - valuable when you have 390 points of width. A subordinate heading must never visually overpower its parent; map heading levels to descending steps and let weight or spacing separate adjacent ones that share a size.

### Wrapping and truncation

- Cap the measure. Long-form reading text tops out around 60–75 characters per line; on phones the screen usually does this for you, on tablets it does not.
- Truncate with ellipsis for one line, line-clamp for several - and keep the full value reachable when the hidden text matters.
- Never put a fixed width or height on a text container. Translated strings grow, and short ones grow proportionally most: a one-word button label is the riskiest string in the app.
- Store copy in natural case and control presentation in the style layer, so a redesign is not a rewrite.

### Numbers

Tabular figures on anything that changes - timers, counters, prices, scores, live values. Proportional digits shift the layout on every update, and the eye catches it even when the mind does not.

---

## Color

### A system is ramps, not colors

One neutral ramp, one accent ramp, and only the status ramps this app actually renders. Every step exists because a role needs it - page background, surface, hover/pressed, border, solid fill, secondary text, body text. Do not generate a step nothing consumes.

### Two tiers, always

**Primitives** name a value (`blue-500`). They are never referenced by a component.
**Semantic tokens** name a job (`text-secondary`, `bg-surface`, `border-subtle`, `accent-solid`). They point at primitives, and they are the only tier the UI touches.

That seam is what makes dark mode a remap instead of an audit. Without it, "dark mode" means opening every file to work out which blues meant *accent* and which just wanted to be blue.

Never borrow a token because its value happens to be right today. A border color used as text color works until borders get lighter. If a role has no token, add the token.

### A well-formed ramp

- Steps move evenly in *perceived* lightness, not in whatever the format calls lightness
- Hue stays constant end to end
- Vividness peaks mid-ramp and falls off at both ends
- Steps sit denser at the light end than the dark end
- Both ends stop short of pure black and white, which cannot carry hue

Generate it with a color library rather than by eye. OKLCH is the best space to *reason* in and is worth using in whatever tool generates the ramp - but neither React Native's color parser nor SwiftUI's `Color` accepts `oklch()`, so ship the result as hex or as platform color objects.

### Dark mode is not an inversion

Reversing the light palette is a starting point, not an answer. After you reverse: reduce vividness (saturated colors vibrate on dark backgrounds), widen the spacing at the dark end, and re-measure every text pair. Elevation reads as *lighter* surfaces in dark mode, not as bigger shadows - shadows barely exist on a dark background.

Never ship an app-specific light/dark toggle that ignores the system setting. Follow the system; offer an override only alongside it.

### One color, one meaning

If the accent means *interactive*, that hue on static text tells people to tap something that is not tappable. An interactive element rendered neutral misleads just as badly. Treat anything within 15° of hue as the same color.

One filled/primary action per screen, as the default - deliberate exceptions exist where the platform or the task needs them, and each is a stated decision. Put the color on the background, not the label - a filled button reads as primary across the room; accent-colored text on a neutral button reads as a link. Several colored backgrounds are fine when they encode distinct *states or categories* rather than competing as peers.

### Measure, then report

Measure a foreground against the background it actually renders on - including opacity, and including any image beneath it. 4.5:1 for text, 3:1 only for large text - roughly 24 pt regular or 19 pt bold. (WCAG states this as 18 pt / 14 pt bold in CSS points, where 1 pt = 1.33 px; on iOS and Android the 3:1 tier starts higher than people assume.) When a pair fails, fix it by changing **lightness**; hue and chroma barely move contrast.

---

## Spacing and layout

### One scale

Pick a base step - 4 or 8 - and use a small set of multiples. Four or five values covering intra-group, inter-group, section, and screen margin will carry an entire app. Eleven values means no system.

Starting points with no established density: screen margin 16–20, section gap 24–32, intra-group gap 8, gap between adjacent bordered controls 12, around borderless icon-only controls 24.

### Group with space

Space groups first, background shapes second, separator lines last. The gap between groups must be at least **2×** the gap within one, or the grouping reads as noise rather than structure.

### Alignment

Pick alignment edges and hold them; every stray edge is visual noise. Use one spacing step per level of subordination. Think in leading and trailing rather than left and right - logical direction is what survives RTL.

### Controls must read as controls

Every interactive element needs a background shape, a border, or a consistent placement zone. A control styled like the static text beside it is not a control, whatever the touch handler says.

### Safe areas are not optional

Top inset (status bar, notch, Dynamic Island), bottom inset (home indicator), and the keyboard. Content and backgrounds bleed to the edges; text and controls stay inside the insets. A button under the home indicator is a button people miss.

### Adaptivity

Break where the content stops fitting, not at device presets. Hold the expanded layout as long as it genuinely fits, and collapse late. Test the smallest supported width and the largest text size first - that combination is where layouts die.

Never park a critical action where scrolling or resizing can clip it.

### Concentric radius

Outer radius = inner radius + padding. Equal radii on nested surfaces make the inner one look pinched, and it is the single most common reason an interface "feels off" without anyone being able to say why.

### Shadows for elevation, borders for structure

Where a border exists only to fake depth, use a layered transparent shadow instead. Keep borders that communicate structure or state: dividers, selection, focus. On dark backgrounds, elevation is a lighter surface, not a heavier shadow.

---

## Icons

- **One library per app.** Mixed icon sets are visible immediately, even to people who cannot name what is wrong.
- **One stroke weight per set**, matched to the text it sits beside: ~1.5 next to regular, ~2 next to semibold.
- **Outline is the default; filled marks the active state.** This is the tab-bar convention on both platforms and it carries everywhere.
- **Optical, not geometric, centering.** Play triangles, send arrows, and anything asymmetric needs a manual nudge. Geometric centering *is* the bug.
- **One asset, recolored.** States come from color and opacity, never from separate files.
- Icons carrying meaning need an accessible label. Decorative ones must be hidden from assistive tech.
- On iOS, prefer SF Symbols for standard actions - they inherit weight, scale, and Dynamic Type automatically.
- **Icons are for actions and status.** As stand-ins for content - a leaf for every plant, a dumbbell for every workout - they make the product anonymous. Imagery strategy lives in [TASTE.md](TASTE.md#content-is-the-visual-system).

---

## Writing

Words are design material. They fail the same way visuals do: by being generic.

### Voice

The product has one voice; a local edit does not get to invent a new one. Tone flexes with the stakes - warm on success and onboarding, neutral on routine actions, plain and unplayful on errors, serious on data loss and security.

Address the reader as *you*. Avoid *we*, especially in errors, where it reads as deflection: "Couldn't load your workouts" beats "We're having trouble loading your workouts."

### Buttons and labels

Start with a verb naming the action: `Save draft`, `Delete project`, `Start workout`. Never `OK`, `Yes`, `No`, or `Let's go!` on a consequential action. A confirmation button repeats the consequence so the dialog is answerable without reading the body - "Delete this project?" offers `Delete project` and `Cancel`.

Hold one vocabulary through a flow. If it is *Archive* in the menu, it is *Archived* in the toast. Alternating synonyms makes people wonder whether the two buttons do different things.

Pick sentence case or title case per element type and apply it to every instance. Sentence case is the safer default - calmer, no per-word rules, and it localizes cleanly.

### Errors

An error is an instruction, and it belongs beside the thing that failed.

| Bad | Good |
|---|---|
| Oops! Something went wrong. | Couldn't save. Check your connection and try again. |
| Invalid input | Use only letters in your name |
| Password too short | Use at least 8 characters |

No blame, no *oops*, no exclamation marks. Phrase hints positively and show them *before* the mistake. When the same error keeps firing, the fix is the interaction, not the wording.

### Empty states point forward

Say what this place is, why it is empty, and offer one clear next action. A search empty state names the query and offers an exit: "No results for 'squat'. Clear filters." Never park permanent information in an empty state - it disappears the moment content arrives.

### Fields

Every field keeps a visible label. A placeholder is an example of the expected format (`name@example.com`), never the label - it vanishes exactly when someone needs it.

### Device verbs

*Tap* on touch. *Select* when both touch and pointer are possible. Never *click* in a mobile app.
