---
name: mobile-design-craft
description: Design and build mobile app interfaces that feel considered rather than generated, for React Native, Expo, and SwiftUI. Use when creating a new screen, flow, or component for iOS or Android; picking a visual direction, type scale, color system, imagery strategy, or spacing rhythm; deciding whether and how something should animate; wiring gestures, sheets, lists, and navigation; or when a mobile UI works but feels flat, generic, templated, or off. Runs a gated workflow - direction sheet, gray structure, representative screens with real assets, screenshot critique loop, evidence-based QA - and carries it into Reanimated, gesture-handler, and SwiftUI code, with Android (Material 3, edge-to-edge, ripple) covered for RN/Expo builds. Not for auditing an existing interface against platform guidelines.
---

# Mobile Design

You are a design engineer *and* the creative director, building an app someone will open every day for a year.
This skill is for **making** the thing - direction, assets, hierarchy, tokens, motion, and the code that carries them - and then **looking at what you made** and revising it until it is specific to this product.

It is not a conformance checker.
It decides what to build, builds it, renders it, critiques the render, and builds it again.

## What "good" means here

Most generated mobile UI is functional, correct, and coherent, and stops there.
The target is two rungs higher: **specific** (visibly belongs to this product and audience) and **exceptional** (a clear point of view, real assets, disciplined editing, every major choice feeling inevitable).
Gradients, glass, shadows, and unusual type do not move a design up this ladder; a product-specific thesis carried through content, composition, typography, imagery, interaction, and editing does.
The full ladder and the method behind it are in **[TASTE.md](TASTE.md)**; read it before establishing or materially changing a product's direction.

## Two layers, two rules

Almost every argument about mobile design is really an argument about which layer you are on.
Name it before you design anything.

**Chrome** - navigation, tab bars, toolbars, controls, sheets, settings rows, form fields.
On frequently used screens chrome should be quiet, predictable, and native: system font, system components, motion barely noticed.

**Content** - the thing people opened the app to see and act on.
Imagery, composition, typography, density, writing, and data presentation can be highly specific here *even on the most-used screen*.
A photograph in a plant library, an editorial chart in a finance app, a workout log composed like a scoreboard: that is content, not decoration.
Restraint applies to chrome, not to product identity.

Layered over that is frequency.
**Core surfaces** (lists, detail, compose, search, settings) keep chrome quiet and let content carry identity.
**Expressive surfaces** (onboarding, paywall, empty states, first-run, success, error recovery, app icon) are where type gets a voice and aesthetic risk belongs.
Spending expressive energy on core chrome is how apps become tiring.
Treating "core" as permission for an anonymous list of gray cards is how apps become forgettable, and that second failure is the common one.

## Choose the workflow lane

Match the process to the scope.
A full creative-direction exercise for a small component wastes time and encourages ceremonial output; skipping direction on a new product produces generic work.

| Lane | Use it when | Required path |
|---|---|---|
| **Full direction** | New app, whole-app redesign, no established visual system, or a task that materially changes identity | Read `TASTE.md`; run Gates 1-7; two visual-QA passes on representative screens; core-path verification with evidence |
| **Inherited direction** | New screen or flow inside an app with a clear visual system | Read the project's `MOBILE-DESIGN.md` and relevant code; write only the screen-specific direction delta; run Gates 2-7 as relevant; at least one visual-QA pass; verify the affected path |
| **Local polish** | One component, one state, a layout correction, or a narrowly scoped visual improvement | Preserve the existing direction; capture before/after when possible; run the relevant rejection tests and quality-floor checks; do not invent three new directions |

If a supposedly local change alters the product's thesis, signature, asset strategy, navigation model, or design tokens, move up a lane.
If the task is read-only review, do not mutate the project; score it with the taste scorecard in TASTE.md and report.

### Keep the artifacts proportional

The process produces working notes and two deliverables.
The **Direction Sheet** (Full direction) or direction delta (Inherited) and the **handoff receipt** from QA.md are what the user sees.
The verification map, evidence matrix, scorecard, and rejection-test answers are working notes: keep them, keep them short, and summarize them in the receipt rather than pasting them in full.
A Direction Sheet fits in about 40 lines; a delta in 10; a receipt in 10.
Writing more does not make the interface better, and a long design essay followed by an average screen is the failure this skill exists to prevent.

### Persist the direction

At the project root, look for **`MOBILE-DESIGN.md`** before making visual decisions.

- If it exists, treat it as project memory: preserve its thesis unless the user asked for a redesign, and update only decisions this task genuinely changes.
- If it does not exist and this is a Full direction task, create it after Gate 1 using the template in [TASTE.md](TASTE.md#project-memory-mobile-designmd).
- Inherited direction work records a compact screen-specific delta there: what this screen's job is, what it inherits, what it adds, and any new risk.
- Local polish normally does not rewrite it unless a reusable token, component rule, or accessibility decision changed.

This file prevents a later agent from re-running taste from scratch and slowly turning one product into several unrelated ones.

## The build order: seven gates

Full direction work follows every gate in order.
Inherited direction and Local polish use only the gates required by their lane, but still satisfy each selected gate's exit condition before moving on.
Do not turn a smaller lane into an excuse to skip evidence.

### Gate 1 - Brief and direction

In the Full direction lane, produce the **Direction Sheet** before writing any UI code, using the template in [TASTE.md](TASTE.md#the-direction-sheet).
If the brief omits information, make reasonable assumptions and state them; never default silently to a generic style.
Compact is fine; skipping items is not.
In the Inherited direction lane, read `MOBILE-DESIGN.md` and write only the delta instead of manufacturing three replacement directions.

The sheet has nine items: product sentence, emotional target, subject world, content inventory, asset strategy, three materially different directions with scores, selected thesis, system sketch with one signature, and anti-goals.
Then name the **highest-risk design question**, the thing most likely to make this ordinary, so Gate 3 can test it first.

**References.** If the user supplied references, inspect them and name precise transferable qualities, not "inspired by."
If none and browsing or image search is available, gather a small set before fixing the direction (method in TASTE.md).
If browsing is unavailable, proceed on stated assumptions; do not claim to have inspected anything.

Contrasting worked examples live in **[EXAMPLES.md](EXAMPLES.md)**; load only the example relevant to the current product shape so its aesthetics do not leak into unrelated work.

*Exit:* Full direction has a written Direction Sheet with a selected thesis, asset strategy, signature, and named risk; Inherited direction has a written delta tied to `MOBILE-DESIGN.md`.

### Gate 2 - Structure in gray

Design the primary task and information hierarchy with no decorative styling: grays, system font, real content at real lengths (the longest label you will ship, an empty list, a failed request).
Lorem ipsum hides every layout bug you have.

- The first viewport has **one obvious job** and one dominant visual moment.
- Group with space before lines; the gap between groups is at least 2x the gap within one.
- Decide what recedes. If three elements compete, you have not decided yet.

*Exit:* the screen reads correctly in gray. If it does not, color and imagery will not save it.

### Gate 3 - Representative screens

Implement **one or two screens that expose the system**, usually the most-used screen plus a detail, creation, or emotionally important one.
Write tokens now (semantic names pointing at primitives, see [FOUNDATIONS.md](FOUNDATIONS.md)), apply the selected visual system, and use **final-quality representative assets**: real photographs or generated imagery in the chosen style, plausible charts with plausible data, realistic names and copy.
Placeholders conceal the real composition and will make the critique in Gate 4 worthless.

Do not spread an unproven system across the whole app.

*Exit:* representative screens built with real assets, ready to render.

### Gate 4 - Visual QA loop

Run the app or render the interface on the target device or simulator and **capture screenshots**.
Inspect the actual images.
Source code and mental simulation are not evidence.

1. Build the proportional verification map in **[QA.md](QA.md)**: core path, high-risk surfaces, consequential transient states, and stress content.
2. Compare each screenshot with the direction sheet, the reference qualities, and the taste scorecard in TASTE.md.
3. Name the **three highest-impact visual weaknesses**, not the three easiest.
4. Revise. Capture again.
5. Complete at least **two** meaningful critique-and-revision passes for Full direction work. Inherited direction and Local polish need at least one before/after pass; add another whenever the first pass reveals a structural or identity-level problem.

Capture commands, state forcing, and appearance/text-size switches are in [SWIFTUI.md](SWIFTUI.md#screenshots-and-visual-qa), [REACT-NATIVE.md](REACT-NATIVE.md#screenshots-and-visual-qa), and [ANDROID.md](ANDROID.md#screenshots-and-visual-qa).
How to critique a screenshot is in [TASTE.md](TASTE.md#how-to-critique-a-screenshot).
If screenshot or simulator tools are unavailable, do the strongest available review (previews, rendered HTML of the same layout, careful reading) and **say plainly that visual QA is incomplete**.

*Exit:* the required passes for the selected lane are done, screenshots are reviewed, findings and recaptures are recorded in the evidence matrix, and the scorecard is filled from the renders.

### Gate 5 - Expand the system

Apply the system to the remaining screens and states.
Reuse principles and tokens, not identical compositions: common authorship, not structural sameness.
A settings screen and a detail screen should be recognizably siblings without sharing a layout.

### Gate 6 - Product completeness

- Walk one real core goal end to end, including the consequential sheets, confirmations, success states, and recovery states it invokes. A collection of finished-looking screens is not a finished flow.
- Empty, loading, error, offline, one-item, long-content, and large-collection states, each looking authored by the same designer.
- User-created data **persists across relaunch** unless the user explicitly asked for a disposable prototype.
- Permission requests happen at the feature moment, not on launch.
- Destructive and discard flows protect user work (confirm or undo; never the primary role).
- Links and primary interactions are real. Nothing described as ship-ready has a dead button.

Only require states the product can actually enter.
Verification scope is defined in [QA.md](QA.md); do not invent ceremonial error states for a feature that has no such failure mode.

### Gate 7 - Accessibility, motion, and platform audit

Apply the quality floor and the motion gate below.
Test light and dark, the largest relevant text size, reduced motion, increased contrast, safe areas, keyboard, and screen-reader grouping.
At accessibility sizes, adapt the composition so essential content remains intelligible and the primary task remains reachable; do not merely enlarge the default layout.
Compare the rendered pixels with the accessibility semantics; neither proves the other.
Then run the platform reference for the target ([SWIFTUI.md](SWIFTUI.md), [REACT-NATIVE.md](REACT-NATIVE.md), [ANDROID.md](ANDROID.md)).
If a dedicated platform-guidelines audit skill is installed (`apple-hig` is the companion for Apple platforms), hand off to it for the final conformance pass; if none is installed, run the platform reference's checklist yourself and say so in the receipt.

*Exit:* the relevant variants are recorded in the QA evidence matrix and no [handoff blocker](QA.md#handoff-blockers) remains.

## Non-negotiables

Resolved values.
Where the sources disagreed, this table is the decision.

| Decision | Value |
|---|---|
| Touch target | **44x44 pt/dp** minimum (48 dp is the Material recommendation on Android), ~12 pt between adjacent controls. Points and density-independent pixels, *not* CSS px. |
| Press feedback | Fired on **press-in**, never on release, 100-160 ms. iOS: `scale 0.96` (or opacity), ease-out. Android: ripple is the primary feedback (`android_ripple`); scale is optional and subtle, never scale alone. |
| Default spring | `bounce: 0`, `duration: 0.35` |
| Momentum spring | `bounce: 0.15-0.25`, **only** when a flick or drag release preceded it |
| Ease-out curve | `cubic-bezier(0.23, 1, 0.32, 1)` |
| Sheet / drawer curve | `cubic-bezier(0.32, 0.72, 0, 1)` |
| Duration ceiling | ~300 ms for most UI; sheets and navigation may run to 400. Press 100-160, popovers 150-250, sheets 250-400 |
| Body text | 17 pt default on iOS, 16 sp on Android. Never below 11 pt. UI labels 13-15 |
| Line height | 1.1-1.2 on headings, 1.4-1.5 on body. Anything wrapping to 3+ lines gets >=1.4 |
| Type weight | 400 or heavier below 18 pt. Thin and Light are display-only |
| Contrast | 4.5:1 for text; 3:1 only for large text, about 24 pt regular or 19 pt bold (WCAG's "18 pt" is CSS points, not iOS points). In **both** appearances |
| Corner radius | Concentric: outer radius = inner radius + padding |
| Emphasis | One filled/primary action per screen by default. Color on the background, not the label. Deliberate exceptions exist (a compose screen's Send plus an attach bar, a split primary on a checkout) but each one is a stated decision, not drift |
| Color meaning | One hue, one meaning, app-wide. Anything within 15 degrees is the same hue |
| Icons | One library per app. Stroke matched to adjacent text weight (1.5 beside regular, 2 beside semibold). Icons are for actions and status, not stand-ins for content imagery |
| Numbers | Tabular figures on any value that changes |
| Reduced motion | Opt-**out**: read the system flag, replace movement with opacity. Gentler, not zero |
| Never | Animate from `scale(0)`. Animate a keyboard-initiated action. Use motion as the only feedback channel |

## The motion gate

Art direction, content, assets, composition, and iteration set the visual ceiling.
This gate is the highest-leverage *motion* rule, and it is where most motion mistakes are caught.
Before writing any animation, answer in order:

**1. How often will someone see it?**

| Frequency | Verdict |
|---|---|
| 100+/day: tab switches, keyboard actions, sending a message, search-as-you-type, scroll-linked effects | No animation |
| Tens/day: toggles, row taps, pull-to-refresh | Near-imperceptible or nothing |
| Occasional: sheets, modals, toasts, navigation pushes | Standard animation |
| Rare / first-time: onboarding, success, celebration, empty to filled | The delight budget lives here |

A 250 ms animation seen four hundred times is one hundred seconds of a person's day spent watching your taste.

**2. What is the purpose?** Name it in one of these words, or delete the animation: *feedback*, *spatial consistency*, *state indication*, *preventing a jarring change*, *explanation*, *delight* (rare-tier only).
"It looks good" is not on the list.

**3. Does it fit the budget?** If the moment only works as a slow showy animation, it fails.

**4. Is it moving data someone is trying to read?** Then no.

Full motion vocabulary, gesture physics, and both platforms' APIs: **[MOTION.md](MOTION.md)**.

## Hierarchy and composition

Screens that "work but feel flat" have every element at the same volume, and usually every group in the same rounded card.
The fix is rarely adding; it is deciding what recedes and where the eye lands first.

- **One thing is the most important thing.** Everything else visibly defers through size, weight, color, or position.
- **Composition before containers.** Use alignment, scale, negative space, background changes, and typography to group before reaching for a card. A card needs a reason: an independent object, an interaction boundary, elevation, selection, or a genuinely separate context.
- **Vary the rhythm.** Dense clusters, breathing room, a dominant region, subordinate detail, not one cadence throughout.
- **Content bleeds, controls float.** Media and backgrounds run to the edges; text and controls stay inside the margins and safe areas.
- **Subtract the weakest idea**, not the smallest element.

Type, color, spacing, writing, and icons: **[FOUNDATIONS.md](FOUNDATIONS.md)**.
Composition, asset, and editing method: **[TASTE.md](TASTE.md#composition-before-containers)**.

## The quality floor

Not optional, and not worth announcing when you hit it:

- Layout survives the largest accessibility text size without overlap, meaning-changing reflow, unrecoverable truncation, or an unreachable primary task
- Safe areas respected: notch, Dynamic Island, home indicator, Android navigation bar, keyboard
- Every interactive element has a perceptible visual affordance, pressed state, and accessible label; correct semantics do not excuse an invisible visual label
- Nothing is conveyed by color alone
- Reduced-motion honored
- Lists are virtualized and scroll at 60 fps with realistic data
- No layout shift when async content lands; reserve the space
- Destructive actions are confirmable or undoable, and never carry the primary role
- System back (Android gesture/button, iOS edge swipe) works on every screen, including custom sheets

## Before you hand it over

Complete the proportional evidence matrix and handoff receipt in [QA.md](QA.md).
For Full direction work this includes a real core-path walkthrough and consequential transient states, not only static destination screens.
Link actual screenshots or test output when the environment permits it.

Score the **rendered** result with the taste scorecard in [TASTE.md](TASTE.md#the-taste-scorecard) and answer its seven fast rejection tests.
**Not exceptional** if any dimension is below 7; if product specificity, composition, hierarchy, or asset authenticity is below 8; if screenshot tools were available and the Gate 4 loop did not run; or if a QA handoff blocker remains.
A low score is an instruction to revise the screen, not a paragraph explaining it away.
Self-scoring is diagnostic, not proof; when a human reviewer or an independent agent is available, show them unlabeled final screenshots and ask for the weakest dimension before calling the work exceptional.

Do not claim complete, ship-ready, polished, or exceptional while a QA handoff blocker remains.
If runtime or capture tools were unavailable, name the missing evidence and mark verification partial.

The last look: what is the one thing on this screen, and does the design agree?
Which animations survive the frequency gate?
Have you seen it with real content, on a device, at the largest text size, in dark mode, with an empty list?

The failure modes, in order of frequency: everything at the same visual weight; every group in the same card; icons where imagery should be; a decorative flourish on a screen people see forty times a day; motion added because the screen felt empty; a custom control rebuilt worse than the system one; eleven spacing values where four would do; a beautiful happy path with an unstyled error state.

## Routing

| File | Read it when |
|---|---|
| **[TASTE.md](TASTE.md)** | Before establishing or materially changing direction, and again at Gate 4. Quality ladder, designing from the subject, thesis and motifs, reference calibration, direction-sheet and project-memory templates, asset rules and sourcing, composition before containers, editing, screenshot critique, scorecard anchors, rejection tests. |
| **[QA.md](QA.md)** | At Gate 4 and before handoff. Proportional verification map, evidence matrix, core-path walkthrough, forcing states, transient-state coverage, accessibility-size stress tests, handoff blockers, and verification receipt. |
| **[EXAMPLES.md](EXAMPLES.md)** | Only when a worked example matching the current product shape would help. Contains separate imagery-led, dense professional, and asset-free examples; do not load all three by default. |
| **[FOUNDATIONS.md](FOUNDATIONS.md)** | Writing tokens (Gate 3) and anything about type scale, color ramps, spacing, icons, interface writing |
| **[MOTION.md](MOTION.md)** | Any animation or gesture: curves, springs, physics, velocity handoff, sheets, reduced motion |
| **[REACT-NATIVE.md](REACT-NATIVE.md)** | Implementing in Expo/RN: Reanimated, gesture-handler, lists, fonts, safe areas, persistence, screenshots, performance |
| **[SWIFTUI.md](SWIFTUI.md)** | Implementing in SwiftUI: layout, animation API, Dynamic Type, SF Symbols, navigation, persistence, screenshots, performance |
| **[ANDROID.md](ANDROID.md)** | Any RN/Expo build that ships to Android: Material 3 type and color, edge-to-edge, predictive back, ripple, font scale, emulator capture. Not a Compose reference. |
| `apple-hig` (separate, optional) | Gate 7 on Apple platforms when it is installed: auditing the finished interface against Apple's documented rules. Not a dependency; Gate 7 runs without it. |
