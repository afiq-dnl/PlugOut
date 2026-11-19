# Verification

How to prove the built interface works and still looks intentional outside its ideal screenshot. `SKILL.md` defines the gates and handoff threshold; this file defines the evidence.

Verification is proportional to scope. It is not a demand to capture every screen in every possible configuration. It is a demand to choose the states most likely to fail, exercise a real user goal, inspect the pixels, and leave evidence for claims such as "tested," "ship-ready," or "exceptional."

---

## Build a verification map

Before the final QA pass, write a compact map with four parts:

1. **Core path** - the shortest meaningful journey from entry to the product's promised outcome. Examples of the shape, not prescribed product flows: create → confirm → find it later; choose → act → recover; open → edit → save → relaunch.
2. **High-risk surfaces** - screens or states with dense data, fixed geometry, media overlays, keyboard input, bottom chrome, custom controls, destructive actions, permissions, or multiple competing actions.
3. **Transient states** - sheets, dialogs, menus, loading, success, error, undo, post-save, expanded, selected, and disabled states that are part of the core path or recovery.
4. **Stress content** - the longest plausible labels and user content, missing assets, maximum or zero values, a large collection, and any data combination that materially changes the composition.

Only include states relevant to the product and requested scope. An offline-only local utility does not need a fake sync error. A local component correction does not need a whole-app walkthrough. A state that can lose work, hide the primary action, or end the core path is always relevant.

---

## Evidence matrix

Keep a short receipt while testing:

| Surface / state | Why selected | Variant | Evidence | Finding | Revision / status |
|---|---|---|---|---|---|
| `<screen or transition>` | `<core path or risk>` | `<appearance · text size · content>` | `<screenshot path or test output>` | `<visible defect or pass>` | `<change + recapture, pass, or incomplete>` |

Evidence means an actual screenshot, recording, accessibility-tree inspection, test result, or reproducible command output. A statement such as "checked dark mode" is not evidence by itself.

For **Full direction** work:

- Capture the representative surfaces in light and dark at default text.
- Capture the highest-risk content surfaces at the largest supported accessibility text size. If the user requested a particular size or matrix, use that exact requirement.
- Walk the core path on the target device or simulator and capture the consequential transient states.
- Record two visual critique-and-revision passes for the representative surfaces. Interaction and accessibility defects discovered later also require a recapture after the fix.

For **Inherited direction**, verify the affected path, its entry and outcome, the relevant appearance variants, and the highest-risk accessibility size. One meaningful before/after pass is the minimum.

For **Local polish**, capture the affected component before and after in the state that exposed the problem. Add appearance, text-size, or interaction variants only when they can change that component's result.

If capture or runtime tools are unavailable, identify the missing evidence and call the verification partial. Do not silently substitute source inspection for rendered evidence.

---

## Walk a real core path

Screens that look complete in isolation can fail when joined. Exercise one real user goal end to end rather than only tapping navigation tabs.

During the walkthrough, verify:

- The visible label, enabled state, and result of every consequential action.
- Input, keyboard avoidance, validation, cancel/discard protection, and recovery where applicable.
- Loading, permission, confirmation, success, error, undo, and post-action states that the path actually invokes.
- Persistence across navigation or relaunch when the product promises durable data.
- Back navigation and interruption do not strand the user or lose work unexpectedly.
- Copy reflects the current state and quantity; stale labels and broken pluralization count as interaction defects.

Use realistic actions and content. Do not populate a perfect static state directly if doing so skips the transition most likely to fail.

### Pixels and semantics must agree

Inspect both the rendered screen and its accessibility semantics where tools permit. Neither substitutes for the other.

- A control with a good accessibility label but an invisible, clipped, or illegible visual label fails.
- A visible icon or label without a useful accessible name, role, value, and grouping fails.
- A selected, disabled, loading, destructive, or error state must be perceptible visually and semantically.
- Color, motion, position, or sound may reinforce meaning but cannot be its only carrier.

---

## Forcing states and recording transitions

Empty, loading, error, offline, and post-save states rarely appear on their own while you are holding a screenshot tool. Make them reachable on purpose rather than hoping:

- **A debug state switch.** Behind a dev-only flag (`__DEV__` in React Native, `#if DEBUG` in Swift) or an environment/launch argument, expose a way to seed the store with a named fixture: `empty`, `one-item`, `large-collection`, `long-names`, `missing-assets`, `error`. A hidden menu, a long-press on the app title, or a launch argument all work. Remove or keep dev-only; never ship it.
- **Mock the data layer, not the view.** Force the state at the store/repository boundary so the real screen renders the real empty or error path, including its transition. Hard-coding a view into a state skips the transition most likely to break.
- **Simulate failure honestly.** Toggle airplane mode on the device or emulator, point the client at an unreachable host, or inject a rejected promise / thrown error in the mock repository. A fake "error" rendered from a boolean is not the same test.
- **Record transitions, not only destinations.** Sheets, undo toasts, and post-save states are motion and timing; a still frame proves the destination, not the journey. Use the platform's screen recording (`simctl io booted recordVideo`, `adb shell screenrecord`) for the core path and scrub it, or capture a short burst of stills at 100-200 ms intervals.
- **Record what was forced.** The evidence matrix's *Variant* column names the fixture or condition used so a reviewer can reproduce it.

Platform commands for each of these are in [SWIFTUI.md](SWIFTUI.md#screenshots-and-visual-qa), [REACT-NATIVE.md](REACT-NATIVE.md#screenshots-and-visual-qa), and [ANDROID.md](ANDROID.md#screenshots-and-visual-qa).

---

## Accessibility-size stress test

Large text is a different composition, not the default layout enlarged until it breaks.

- Change composition before shrinking text: stack, reorder, widen, scroll, disclose progressively, or use an alternate layout.
- Keep the primary task reachable. Fixed headers, tab bars, keyboards, and bottom actions must not trap essential content outside an unscrollable viewport.
- Protect atomic data - prices, times, measurements, codes, scores, and short changing values - from character-by-character wrapping or ambiguous reflow. Give it priority or a purpose-built accessible layout.
- Let user-authored and body content wrap. Do not solve content pressure by globally capping text scaling or truncating the information people came to read.
- Stress with long names and labels, multiple simultaneous values, zero and maximum values, missing media, and the densest plausible state for that product.
- Recheck reading order after visual reflow. A layout that looks correct but announces in a confusing order still fails.

Platform implementation patterns live in [SWIFTUI.md](SWIFTUI.md) and [REACT-NATIVE.md](REACT-NATIVE.md). The outcome above is the requirement; no single API is mandatory.

---

## Handoff blockers

Do not call work complete, ship-ready, polished, or exceptional while any applicable blocker remains:

- A primary action is hidden, obscured, unreachable, or visually indistinguishable from a disabled action.
- A visible interactive control has no perceptible label or affordance, even if its accessibility node is correct.
- Essential content overlaps, clips, truncates, or wraps in a way that changes meaning.
- The core path dead-ends, produces the wrong state, loses promised data, or offers no required recovery.
- A consequential transient state is unstyled, unreadable, or inconsistent with the action that opened it.
- Meaning exists only in color, motion, sound, position, or accessibility metadata.
- A required appearance, accessibility, content, or device variant was not tested while the necessary tools were available.
- Screenshots were captured but not opened and inspected.

Fix and recapture the blocker. If it cannot be fixed within scope, name the remaining defect and mark the handoff incomplete; do not average it away with a high taste score.

---

## Handoff receipt

Keep the final report compact but falsifiable:

```md
Verification
- Core path exercised: …
- Variants rendered: …
- Transient / recovery states inspected: …
- Evidence: …
- Highest-impact defects found and fixed: …
- Remaining gaps: none | …
```

This receipt is not process theater. Omit rows that do not apply, link the actual evidence, and never claim a variant or interaction was tested when it was only inferred from code.
