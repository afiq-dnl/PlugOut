# Motion

Mobile motion is mostly *gesture* motion, and gesture motion is a different discipline from web transition motion. On the web, an animation usually plays from A to B. On a phone, a finger is on the glass and the animation has to start from wherever the element currently is, inherit the speed of the hand, and be grabbable again at any instant.

That is the whole subject. Everything below serves it.

---

## The gate

Before writing any animation, pass the four-question motion gate in SKILL.md: frequency (100+/day means none), purpose (name it or delete it), budget (under ~300 ms, 400 for sheets and navigation), and function (data being read does not move for style). The strongest move, when unsure whether motion feels right, is to delete it.

---

## The vocabulary

Two curves and one spring. That is the entire motion system for most apps.

```
ease-out    cubic-bezier(0.23, 1, 0.32, 1)     entrances, exits, anything responding to a person
ease-drawer cubic-bezier(0.32, 0.72, 0, 1)     sheets, drawers, anything sliding from an edge
spring      bounce 0, duration 0.35            everything gesture-driven or interruptible
```

**Never `ease-in` on UI.** It delays movement at the exact moment someone is watching most closely. A 300 ms `ease-in` dropdown *feels* slower than a 300 ms `ease-out` one.

The platform's generic timing curves (`.easeInOut`, `Easing.ease`, `Easing.linear`) are weak for UI. Use the curves above or the platform's *spring* presets (`.smooth`, `.snappy`, Reanimated `withSpring`), which are good.

### Durations

| Element | Duration |
|---|---|
| Press feedback | 100–160 ms |
| Toggles, small popovers | 125–200 ms |
| Menus, dropdowns | 150–250 ms |
| Sheets, modals, navigation | 250–400 ms |
| Onboarding / explanatory | Can be longer |

Faster reads as more responsive. A 180 ms sheet feels better than a 400 ms one, and a faster spinner makes loading *feel* faster at identical load times.

---

## Springs

Springs beat fixed-duration animations for anything a finger touches, because they have no fixed duration - new input just changes the target and the motion stays continuous.

Think in Apple's two parameters, not the physics triplet:

- **Bounce** (damping) - overshoot. `0` is critically damped: no bounce, smooth settle. Higher overshoots.
- **Duration** (response) - how quickly it reaches the target. Not a runtime; the settle emerges from the parameters.

**Defaults:**
- `bounce: 0` for essentially everything. Overshoot on a menu that just faded in feels wrong.
- `bounce: 0.15–0.25` **only when the gesture itself carried momentum** - a flick, a throw, a drag release. Overshoot on a card you actually threw feels right.

Values worth copying:

| Interaction | Bounce | Duration |
|---|---|---|
| Reposition / move | 0 | 0.4 |
| Sheet, drawer | 0.15 | 0.3 |
| Rotation | 0.2 | 0.4 |
| Flick release | 0.2 | 0.35 |

---

## Interruptibility

The most important principle in gesture UI, and the one most implementations miss.

Every animation must be grabbable and reversible at any moment. Someone closing a sheet who changes their mind mid-swipe must be able to catch it - not wait for it to finish closing and then reopen.

- **Never lock out input during a transition.**
- **Always animate from the presentation value**, meaning the element's live on-screen position, never from the logical target. Starting from the target causes a visible jump on interrupt.
- **When a gesture reverses, blend velocity - do not hard-cut it.** Replacing one animation with another at a reversal creates a velocity discontinuity that reads as a brick wall.
- **Decompose 2D motion into independent X and Y springs.** One spring on a 2D distance desyncs when the axes have different velocities.
- **Avoid keyframe animations for anything gesture-driven.** They restart from zero. Springs start from the current value by default, which is exactly what interruption needs.

---

## Direct manipulation

Touch and content move together.

- **1:1 tracking.** While a finger is down, the element follows it exactly. Respect the offset from *where it was grabbed* - snapping to the element's center on grab breaks the illusion instantly.
- **Feedback lives on press-down, not release.** Highlight the moment the finger lands. Waiting for touch-up feels dead.
- **Feedback is continuous during the interaction**, not only at the end. A drag updates the UI the whole way through.
- **Hysteresis before committing to a direction.** ~10 pt of movement before deciding this is a pan and not a tap, then track 1:1.
- **Allow cancel-by-dragging-away** and coming back.
- **Track a short velocity history** (the last few move events), not just the current point - you need velocity at release.

---

## Velocity handoff

The seam between dragging and animating is where "fluid" separates from "fine." When the finger lifts, the animation continues **at the finger's exact velocity**.

Pass the gesture's release velocity into the spring as its initial velocity; skipping it produces a small but perceptible stall at release. Reanimated accepts velocity in the animated value's units per second. SwiftUI's `interpolatingSpring(...initialVelocity:)` expects normalized unit-space velocity, so divide the gesture velocity by the remaining distance to the target. `predictedEndTranslation` helps choose the target, but projection alone is not velocity handoff.

---

## Momentum projection

Do not snap to the nearest boundary from the *release point*. Use velocity to project where the gesture was *going*, then snap to the target nearest that projection. This is what makes a flick feel like a throw rather than a nudge.

Apple's projection function, from the *Designing Fluid Interfaces* sample code:

```js
// decelerationRate ~0.998 for a normal scroll feel; 0.99 is snappier
function project(initialVelocity, decelerationRate = 0.998) {
  return (initialVelocity / 1000) * decelerationRate / (1 - decelerationRate);
}

const projected = currentPosition + project(releaseVelocity);
const target = nearestSnapPoint(projected);
```

Note this is exponential decay, not the physics-textbook `v²/(2·decel)`. Use this form - it is what the platform's own scroll views do, so anything built with it feels native.

---

## Rubber-banding

At a boundary, resist progressively instead of stopping hard. A hard stop reads as *frozen*; continuous resistance reads as *responsive, but there is nothing more here.*

```js
function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
```

Apply it whenever a drag exceeds its bounds - sheets dragged up past full height, lists pulled past their end, carousels at the first and last item.

---

## Spatial consistency

- **Enter and exit along the same path.** A sheet that rises from the bottom dismisses to the bottom. In-from-the-right, out-the-bottom feels broken.
- **Anchor to the source.** Menus and popovers originate from the control that triggered them, scaling from that point rather than their own center. Modals and full-screen sheets are exempt - they have no anchor.
- **Never animate from zero scale.** Nothing in the physical world appears from nothing. Start at `0.9–0.97` with opacity.
- **Mirror the curve on reversible transitions** so the return path matches the outbound one.
- **Hint in the direction of travel.** Intermediate frames should telegraph the outcome, not just interpolate blindly toward it.

---

## Asymmetric timing

Slow where the person is deciding, fast where the system is responding.

Hold-to-delete: 2 s linear fill while held, 200 ms ease-out snap-back on release. Press: 120 ms in, and the release can be quicker still. Symmetric timing on a press-and-release interaction is a mistake worth fixing.

Exits are generally softer and shorter than entrances.

---

## Stagger

When several items enter together on a screen people see *occasionally*, stagger them 30–80 ms apart. It reads as more considered than everything landing at once.

Constraints: never on a high-frequency surface, never blocking interaction, and never on a list that can contain a hundred items - stagger the first few and let the rest appear.

---

## Reduced motion

Read the system flag and honor it. Reduced motion means **gentler, not zero** - keep opacity and color transitions that aid comprehension, drop movement, parallax, scale, and overshoot.

Also worth avoiding regardless of the setting: full-screen moving backgrounds, slow looping oscillations near one cycle per five seconds, and abrupt brightness jumps when switching appearance.

---

## Haptics

Three rules for combining senses:

1. **Causality** - trigger on the actual causal event (the toggle flipping, the item snapping home), and match the haptic's character to the action's physicality.
2. **Harmony** - visual, sound, and haptic fire on the *same frame*. Latency between them destroys the effect entirely.
3. **Utility** - reserve haptics for meaningful moments: commit, success, error, snap. Over-feedback trains people to ignore all of it, and drains battery doing so.

Never make a haptic the only signal. Some people have them disabled system-wide.

---

## Performance

- Animate only what the compositor can handle: **transform and opacity**. Animating width, height, margin, padding, or position forces layout every frame.
- On React Native, animations must run on the UI thread. A JS-thread animation drops frames the moment a fetch resolves or a list re-renders.
- Blur is expensive on both platforms and very expensive when animated. Keep radii small and prefer a static blur to an animated one.
- Shadows on Android (`elevation`) and animated shadows anywhere are costly. Prefer a surface color change.
- Test motion on a real mid-range device. Flagship phones and simulators hide every performance problem you have.

---

## Debugging feel

- **Slow it down.** Temporarily run at 3–5× duration. What looks wrong at 10% speed is what feels subtly wrong at full speed.
- **Look for two objects.** In a crossfade, do you see one thing changing or two things overlapping? If it is two, a small blur (under 8 pt) during the transition bridges them.
- **Check the origin.** Does it scale from the right point, or from its own center by default?
- **Check the sync.** Are opacity, transform, and color actually moving together?
- **Come back tomorrow.** You will notice things with fresh eyes that were invisible while building.
- **Real device, real hand.** Gesture feel cannot be judged with a mouse.
