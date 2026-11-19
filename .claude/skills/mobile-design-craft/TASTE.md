# Taste

How to get from correct to exceptional. SKILL.md holds the gates and the thresholds; this file holds the method behind them - how to find a thesis, choose assets, compose without containers, critique a screenshot, and edit.

---

## The quality ladder

1. **Functional** - the task can be completed.
2. **Correct** - native patterns, accessibility, states, behavior are sound.
3. **Coherent** - hierarchy, spacing, type, color, components form a system.
4. **Specific** - the interface visibly belongs to this product and this audience.
5. **Exceptional** - a clear point of view, excellent content and assets, disciplined editing, and enough craft that every major choice feels inevitable.

Levels 1–3 are achievable by following rules. Levels 4–5 need a decision that rules cannot make for you: *what is this product's idea?* Everything in this file is about making that decision well, carrying it through, and checking the result with your eyes.

**Exceptional is not "more styled."** A gradient, a glass panel, a drop shadow, a spring, a display face - none of these moves a design up the ladder. They are ingredients, and most exceptional interfaces use few of them. What moves a design up is a product-specific thesis held consistently through content, composition, typography, imagery, interaction, and what got cut.

---

## Chrome versus content

The chrome/content split and the core/expressive frequency layer are defined in SKILL.md and not repeated here. The one-line version: quiet chrome plus specific content is the target, and the common failure is not "too expressive on a core screen" but a core screen so anonymous that the product has no identity at all.

---

## Design from the subject, not the category

Do not begin with "what does a [category] app look like?" That question returns the category's average. Begin with the subject:

- What **physical objects, environments, rituals, tools, materials, and language** belong to this subject? A strength log has cast iron, chalk, knurling, plates in standard colors, hand-written logbooks, scoreboards. A plant-care product has terracotta, soil, labels on stakes, field guides, seasons, the light in a particular window.
- What does the user **already handle, notice, collect, compare, or care about**? A cyclist compares routes and elevation. A home cook compares timing and doneness. A freelancer compares invoices to cashflow.
- Which qualities should the interface **emotionally convey**: urgency, calm, precision, warmth, momentum, authority, intimacy, play? Pick three. Name two it must avoid.
- What should this product **never resemble**? Name it concretely - "a bank's app," "a meditation app," "a crypto dashboard."

Derive the thesis from those answers. Green for plants, blue for finance, purple for AI, orange for food - these are category defaults, and a strong direction frequently chooses against them.

### One thesis, a few motifs

Choose **one visual thesis** and **two or three supporting motifs**. Do not stack unrelated ideas to appear creative; that reads as indecision.

A plant-care product might choose **"a living field journal"** - supported by natural-light photography, specimen-label typography for names and species, and seasonal status language ("Thirsty since Tuesday," "Dormant"). A different team might choose **"a calm household maintenance tool"** - quiet system type, a weekly calendar as the dominant object, status conveyed by a single well-used color, photography small and secondary. Both are valid. They produce completely different screens. The skill's job is to **explore before choosing** - which is why Gate 1 demands three directions.

The **signature** - the single thing the app is remembered by - should be a *consequence* of the thesis, not an ornament added afterward. The field journal's signature might be how every plant is shown: a large, warmly lit photo with a specimen label set in small caps beneath it. Remove that and the concept is gone. That is the test of a real signature.

---

## Reference calibration

References calibrate your eye. They are not a collage and not permission to clone.

**When the user provides references:** inspect them and name *precise transferable qualities*. Not "inspired by Things 3" - "Things 3's list rows have no containers; grouping is carried by a bold heading and 12 pt of extra space, and the only color on the screen is the checkbox tint." That is borrowable. "Looks like Things" is not.

**When references are absent and browsing or image search is available:** gather a small set - four to six - before fixing the direction. Prefer a mix:

- A best-in-class product at a **comparable usage frequency**
- An interface solving a **similar information problem** (dense comparison, timeline, collection browsing, logging) regardless of category
- A **non-software reference** from the subject's physical world - a seed catalogue, a lab notebook, a transit map, a climbing guidebook, a price tag
- **One that challenges the category convention** - the finance app that is warm, the fitness app that is quiet

For each reference, record four lines: what is worth borrowing; what should not be copied; why it fits this product; how the result will remain original.

**When browsing is unavailable:** proceed on stated assumptions. Do not write "after reviewing references" when you reviewed none.

---

## The Direction Sheet

Produced at Gate 1, before any UI code. Keep it compact - a page, not a deck - but do not skip items. Where the brief is silent, decide and say so.

```
DIRECTION SHEET - <product>

1. Product sentence
   <concrete product> for <audience> who <repeated job>, opened <frequency>.

2. Emotional target
   Convey: <a>, <b>, <c>.   Avoid: <d>, <e>.

3. Subject world
   Objects / materials / environments / rituals / language: …

4. Content inventory
   People look at / compare / create / act on: …

5. Asset strategy
   <photography | illustration | data viz | generated imagery | asset-free treatment>
   Source: <user-supplied | generated with <tool> | searched via <tool> | none available → treatment below>
   Style constraints: …

6. Three directions
   A. <name> - composition: … imagery: … type voice: … color/material: … motion: …
   B. <name> - …
   C. <name> - …
   Scores (1–10): fit / distinct / usability / content / platform / feasibility
   A: – – – – – –   B: – – – – – –   C: – – – – – –

7. Selected thesis
   <direction> because <audience, job, frequency, platform>. Supporting motifs: …

8. System sketch
   Type roles · color roles · spacing rhythm · composition model · icon approach · motion character · signature

9. Anti-goals
   Must not drift toward: <1>, <2>, <3>.

Highest-risk question: …
```

**The three directions must differ in at least composition, imagery, and typographic voice.** Same layout, three palettes, is one direction. Useful axes to vary: photographic vs. illustrated vs. data-led; full-bleed vs. contained vs. typographic; one dominant object per screen vs. a dense grid vs. a timeline; editorial serif vs. quiet system vs. mono-and-labels; warm material vs. cool flat vs. high-contrast.

**Scoring.** Rate each direction 1–10 on product fit, distinctiveness, long-term usability (will it still feel right at opening 2,000?), content compatibility (does it survive the real content inventory - long names, missing photos, 300 items?), platform fit, and implementation feasibility in the time available. Then **choose**. Do not average the directions, and do not pick the highest total if your judgment disagrees - the scores are there to make the reasoning explicit, not to make the decision.

---

## Project memory: `MOBILE-DESIGN.md`

The Direction Sheet chooses a direction once. `MOBILE-DESIGN.md` keeps that decision alive across screens, sessions, and agents.

Create it at the project root after Gate 1 for Full direction work. Read it before any later visual work. Keep it short enough that an agent can absorb it before touching a screen; it is a living contract, not a design-history archive.

```md
# Mobile design direction

## Product
<product sentence, audience, repeated job, frequency>

## Thesis
<selected direction and why>

Convey: <three qualities>. Avoid: <two qualities>.

## Subject world and motifs
<objects, materials, rituals, language>

Supporting motifs: <two or three>

## Content and assets
Primary content: …

Asset strategy and source: …

Style/crop/data constraints: …

## System
Chrome posture: …

Type roles: …

Color roles: …

Spacing rhythm: …

Composition model: …

Icon approach: …
Motion character: …

## Signature
<the product-specific idea that would break the concept if removed>

## Anti-goals
1. …
2. …
3. …

## Reference qualities
<specific qualities worth carrying forward; no vague brand names>

## Screen decisions
- `<screen>` - job: … · inherits: … · adds: … · risk: …

## Open risks
- …
```

**Update discipline.** Record reusable decisions, not every local adjustment. A new radius token belongs here; moving one label by 2 pt does not. When a redesign changes the thesis, keep the old direction in version control rather than preserving contradictory prose in the active file.

---

## Content is the visual system

High-quality consumer UI is usually carried by its content more than its chrome. Photography, illustration, charts, maps, avatars, covers, diagrams, and realistic copy are **first-class design materials**, not things that arrive later.

### Asset rules

- **Decide the imagery strategy before designing content-heavy screens.** A list designed around 64 pt thumbnails and a list designed around full-bleed hero images are different lists.
- **Use realistic, product-appropriate assets in mock data.** Real plant photographs, plausible transaction descriptions, a chart with data that has a shape.
- **Do not use repeated SF Symbols, Material Icons, emoji, or generic gradients as primary content artwork** unless that *is* the explicit concept. A row of leaf icons is not a plant library. A gradient tile with a dumbbell glyph is not a workout.
- **System icons are excellent for actions and status** - and usually poor substitutes for photography, illustration, identity, or editorial content.
- **If suitable assets are unavailable and image-generation or image-search tools exist, use them.** Generate or find a *set*, and keep it stylistically consistent - same lighting, same crop discipline, same level of realism. One generated photo next to one stock photo next to one illustration is worse than any of them alone.
- **If assets genuinely cannot be produced**, say so, and design an intentional asset-independent treatment rather than shipping placeholders as if they were finished. Asset-free directions that work: typographic (the name *is* the object, set large with a data line beneath), data-led (a sparkline, a ring, a bar that carries the identity), material (a color field per item derived from its data), monogram/initial (for people and organizations, consistently styled). Each of these is a choice. A gray rectangle with an icon is not.

### Sourcing, practically

- **User-supplied**: ask for or locate real assets first. They beat anything generated.
- **Generated**: write one style prompt and reuse it for every asset in the set (subject, lighting, lens, background, palette). Generate more than you need and cut the inconsistent ones.
- **Searched**: prefer sources that permit use; note the license in the project. Match crop and color treatment across the set.
- **Data**: for charts and maps, build plausible datasets with realistic variance, gaps, and outliers. A perfectly smooth curve reads as fake.
- Store assets in the project (asset catalog, `assets/`) and load them the way production would - `expo-image` with explicit dimensions, `Image(...)` with `.resizable().aspectRatio(contentMode:)` - so layout shift and loading states are real in the screenshots.

---

## Composition before containers

Do not solve every grouping problem with a rounded rectangle.

- **Establish a dominant visual moment in the first viewport** - a hero image, a large number, a bold title with generous space, a chart. One. Everything else defers to it.
- **Use alignment, scale, negative space, background changes, and typography before adding containers.** A strong heading with 24 pt above and 8 pt below groups as clearly as a card, with less noise.
- **A card must have a reason**: it is an independent object (a product, a plant, a person), an interaction boundary (tap the whole thing), an elevated layer, a selection, or a genuinely separate context. "I needed to group these" is not a reason; space does that.
- **Three consecutive sections in identical rounded cards** usually means hierarchy has been delegated to the containers. Ask which one is most important and let that decide treatment.
- **Vary rhythm deliberately.** Dense clusters, breathing room, a dominant region, subordinate detail - these should not all sit on the same cadence. A screen with one 20 pt gap between everything has no hierarchy, however consistent.
- **Repetition creates a system; sameness exposes a template.** Rows in a list should repeat. The list, the summary, the actions, and the chart above it should not look like the same component in four sizes.
- **Bleed content, contain controls.** Photography and backgrounds go to the edge. Text and controls live inside the margins.

Typography and color carry character too, within the floors in [FOUNDATIONS.md](FOUNDATIONS.md): a title role with real scale contrast (34 over 15, not 20 over 17), a considered tracking on labels, a single accent used with intent and a neutral ramp that is not pure gray, a material that belongs to the subject. Character without costume.

---

## Taste is disciplined editing

After the interface works, remove the **weakest idea** - not merely the smallest element. Ask:

- Which choice is trying too hard?
- Which choice is generic despite being attractive?
- Which element exists because the screen felt empty?
- Where is a component louder than the content it serves?
- Which two ideas compete for authorship?
- What would a strong designer simplify, enlarge, crop, align, rewrite, or remove?

Polish is not the number of details. It is the absence of unresolved ones.

---

## How to critique a screenshot

Gate 4 is only as good as the looking. With the actual render in front of you:

1. **Three-second test.** Look, look away, say what the screen is for and how it feels. If the answer is "a list" and "fine," the first viewport has no job and no tone.
2. **Squint.** Blur the screenshot mentally or literally. What survives? That is your hierarchy. If nothing survives - uniform gray rectangles - the screen has none.
3. **Trace the reading order.** Where does the eye land first, second, third? Does that match the product's priorities?
4. **Count the containers.** How many rounded rectangles? Could half of them become space and alignment?
5. **Check the direction sheet.** Is the thesis visible? Is the signature present? Are the motifs doing work, or did the build quietly revert to a template?
6. **Check the assets.** Do they look like one set? Do they look like this product? Are any icons standing in for imagery?
7. **Check rhythm.** Are there at least three distinct spacing magnitudes at work? Is there a dominant region and a subordinate one?
8. **Check type.** Is there real scale contrast between roles? Is anything below the floors? Is character present without costume?
9. **Rebrand test.** Swap the logo and accent in your head. Does it become another product? Then it is still generic.
10. **Name the three highest-impact weaknesses.** Fix those, not the three easiest. Then capture again.

Two passes minimum. The first pass usually fixes hierarchy and containers; the second usually fixes assets, rhythm, and the signature. A third is often worth it.

This is the still-image critique method. Before handoff, use [QA.md](QA.md) to exercise a real core path, inspect consequential transient states, stress the layouts most likely to fail, and compare the visible render with its accessibility semantics.

---

## The taste scorecard

Score the rendered result 1–10 per dimension. Screenshot-based where tools permit; code-only intentions earn nothing.

| Dimension | Question | A 5 looks like | An 8+ looks like |
|---|---|---|---|
| Product specificity | Could this belong to another product after changing logo and accent? | Yes, easily | The thesis is visible in composition, assets, and language |
| Composition | Dominant region, intentional rhythm, controlled reading order? | Uniform cards, one gap size | One clear moment, varied rhythm, the eye is led |
| Hierarchy | Primary job unmistakable within three seconds? | Several peers competing | One answer, everything else defers |
| Typography | Useful hierarchy and appropriate character without costume? | Two sizes, one weight | Real scale contrast; voice matched to subject |
| Color and material | Meaning and atmosphere rather than decoration? | Category default accent on gray | Color carries state or identity; material fits the subject |
| Asset authenticity | Intentional, consistent, appropriate to the subject? | Icons or gradients as content | A coherent set that could only be this product's |
| Content quality | Realistic content improves the design? | Lorem-ish, uniform lengths | Real names, long and short, data with shape |
| Platform fit | Native without being anonymous? | Either web-ish or a stock template | System chrome, specific content |
| Interaction craft | Actions, state changes, feedback, recovery clear and satisfying? | Press states missing; no recovery | Press-in feedback, undo, real sheets |
| State completeness | Non-happy-path states authored by the same designer? | Plain "No results" | Empty, loading, error each designed and on-voice |

**Release threshold.** Do not call the result exceptional if any dimension is below 7; if product specificity, composition, hierarchy, or asset authenticity is below 8; if the visual QA loop did not run while screenshot tools were available; or if a [QA handoff blocker](QA.md#handoff-blockers) remains. A low score means revise the screen.

---

## Fast rejection tests

1. Could this be rebranded for a different product by changing labels, icons, and accent color? If yes, it is still generic.
2. Are system icons acting as stand-ins for content imagery? If yes, obtain real assets or make the asset-free direction intentional.
3. Are most sections expressed as similar rounded cards? If yes, revisit composition and grouping.
4. Does every gap, radius, heading, and surface use the same rhythm? If yes, the system lacks hierarchy.
5. Is the "signature" an ornament that could be removed without affecting the concept? If yes, it is not a signature.
6. Does the first viewport communicate one clear job and one clear emotional tone within three seconds?
7. Would an experienced designer describe the result with a specific idea, or only as "clean," "modern," "polished"?

---

Worked examples are separated by product shape in [EXAMPLES.md](EXAMPLES.md). Load the closest one only when needed; examples are scaffolding for reasoning, not palettes or styles to reuse.
