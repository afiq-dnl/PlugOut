# SwiftUI

SwiftUI gives you more of the craft layer for free than any other mobile stack - Dynamic Type, semantic colors, appearance adaptation, and Apple's own spring model are built in. Most of the work is knowing what *not* to rebuild.

Baseline assumed here is iOS 17 (`spring(duration:bounce:)`, `.smooth`/`.snappy`, `@Observable`, `.sensoryFeedback`). Anything newer is marked.

---

## Animation

### The spring model

`Animation.spring(duration:bounce:)` is exactly the two-parameter model in MOTION.md. Use it directly.

```swift
extension Animation {
    static let ui: Animation       = .spring(duration: 0.35, bounce: 0)     // default for everything
    static let momentum: Animation = .spring(duration: 0.35, bounce: 0.2)   // after a flick or drag release
    static let sheet: Animation    = .spring(duration: 0.3,  bounce: 0.15)
}
```

The built-in presets map to the same idea: `.smooth` (no bounce), `.snappy` (slight), `.bouncy` (more). Reach for `.smooth` as a default and `.snappy` where you want it crisper.

Prefer `.animation(_:value:)` scoped to the value that changed over `withAnimation` wrapping a broad state mutation - the scoped form does not animate unrelated changes that happen to land in the same update.

```swift
.animation(.ui, value: isExpanded)
```

### Press feedback

Do not add a `.scaleEffect` to a `Button` with a tap gesture - build a `ButtonStyle`, which gets `configuration.isPressed` for free and fires on press-down as it should.

```swift
struct ScaleButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.spring(duration: 0.16, bounce: 0), value: configuration.isPressed)
    }
}
```

### Gestures with momentum projection and velocity handoff

`predictedEndTranslation` tells you where the gesture was heading and is useful for choosing a snap target. It does **not** pass the release speed into the settling animation. Normalize `DragGesture.Value.velocity` into the spring's unit space so the view does not stall when the finger lifts.

```swift
DragGesture()
    .onChanged { value in
        offset = max(0, value.translation.height)      // 1:1 tracking
    }
    .onEnded { value in
        let projected = value.predictedEndTranslation.height
        let target: CGFloat = projected > dismissThreshold ? sheetHeight : 0
        let remainingDistance = target - offset
        let initialVelocity = remainingDistance == 0
            ? 0
            : value.velocity.height / remainingDistance

        withAnimation(.interpolatingSpring(
            duration: 0.35,
            bounce: 0.2,
            initialVelocity: initialVelocity
        )) {
            offset = target
        }
    }
```

For rubber-banding past a boundary, damp the translation as you assign it rather than clamping it - a hard clamp reads as frozen.

### Shared element transitions

`matchedGeometryEffect` connects two views across a state change so an element travels rather than crossfades. On iOS 18+, `.matchedTransitionSource` plus `.navigationTransition(.zoom(sourceID:in:))` gives you the system zoom transition for navigation pushes, which is both cheaper and more native-feeling than building it by hand.

### Numbers and text

`.contentTransition(.numericText())` animates digit changes properly. Pair with `.monospacedDigit()` so the layout does not shift.

### Reduced motion

```swift
@Environment(\.accessibilityReduceMotion) private var reduceMotion

// swap movement for a fade; keep the animation, lose the motion
.transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
.animation(reduceMotion ? .ui : .momentum, value: isPresented)   // no overshoot under reduced motion
```

Gentler, not zero - keep opacity transitions that aid comprehension, drop movement, parallax, and overshoot. `.animation(nil, value:)` is the zero case; reserve it for decorative motion that has no comprehension job. Also worth reading: `\.accessibilityReduceTransparency` (make materials near-solid) and `\.colorSchemeContrast` (raise borders and contrast).

---

## Typography

### Use text styles, not point sizes

```swift
Text("Bench press").font(.headline)
Text("Last set: 5 × 80 kg").font(.subheadline).foregroundStyle(.secondary)
```

Text styles scale with Dynamic Type automatically and carry Apple's tracking and leading tables. A hard-coded `.font(.system(size: 17))` opts out of all of it.

When you need a specific size, keep it relative: `.font(.system(.body, design: .rounded, weight: .semibold))` gives you a variation on a text style rather than a fixed size.

### Scale everything else with the text

`@ScaledMetric` scales non-text values alongside Dynamic Type - icon sizes, padding, fixed heights.

```swift
@ScaledMetric(relativeTo: .body) private var iconSize: CGFloat = 20
```

Never set a fixed `.frame(height:)` on a container holding text. Use `minHeight`, or nothing at all.

Design and test at the largest accessibility size. `.dynamicTypeSize(...DynamicTypeSize.accessibility3)` caps it where genuinely necessary - chrome only, never body content.

At accessibility sizes, change the composition instead of compressing the default one. Read `dynamicTypeSize` from the environment and use `ViewThatFits`, `AnyLayout`, conditional stacking, or a scrollable alternative when priority changes. Keep atomic values such as prices, times, measurements, and short changing figures from wrapping character by character; give them an appropriate layout rather than capping all nearby text. A bottom action that falls below an unscrollable viewport is a layout failure, even if every individual `Text` scales correctly.

### Custom fonts

Register with `UIAppFonts`, then wire them through `.custom(_:relativeTo:)` so they still scale with Dynamic Type:

```swift
.font(.custom("Editorial-Bold", size: 34, relativeTo: .largeTitle))
```

Without `relativeTo:`, a custom face silently opts the whole screen out of Dynamic Type.

---

## Color

Define colors in the asset catalog with light, dark, and high-contrast variants, then reference them as `Color("TextPrimary")`. That is the two-tier system with the platform doing the theming.

Use Apple's semantic colors for chrome - `Color(.systemBackground)`, `Color(.secondaryLabel)`, `Color(.separator)`. They adapt to appearance, Increase Contrast, and elevation without any work.

`.foregroundStyle(.secondary)` and `.tertiary` are the idiomatic way to express text hierarchy. Prefer them over hand-picked grays.

Never build a light/dark toggle that ignores the system. Follow `\.colorScheme`.

---

## Layout

### Safe areas

`.ignoresSafeArea()` on backgrounds and media. `.safeAreaInset(edge:)` for floating chrome - it inserts a view *and* adjusts the safe area for everything beneath it, so scroll content stops in the right place without manual padding.

```swift
ScrollView { content }
    .safeAreaInset(edge: .bottom) { CheckoutBar() }
```

### Layout system

- `Grid` for real two-dimensional alignment; nested `HStack`/`VStack` for everything else.
- `ViewThatFits` to hold an expanded layout as long as it fits and collapse late.
- `layoutPriority` to decide which sibling gives up space first.
- `alignmentGuide` for optical alignment when geometric alignment looks wrong.
- Prefer `.padding()` on children over fixed frames on parents.

### Materials

`.background(.regularMaterial)` for translucent chrome, with content scrolling underneath. Never stack a light material on another light material - legibility collapses. On iOS 26+, `.glassEffect()` provides Liquid Glass; keep it in the functional chrome layer and off content.

---

## Screenshots and visual QA

Gate 4 needs real renders.

**Simulator.** Build with an explicit `-derivedDataPath` so the `.app` lands somewhere predictable; hunting for it in `~/Library/Developer/Xcode/DerivedData` is where this step usually stalls.

```bash
xcrun simctl list devices available | grep -i iphone
xcrun simctl boot "iPhone 16 Pro" 2>/dev/null; open -a Simulator
xcodebuild -scheme <Scheme> -configuration Debug \
  -destination 'platform=iOS Simulator,name=iPhone 16 Pro' \
  -derivedDataPath build -quiet build
APP=$(find build/Build/Products -name '*.app' -maxdepth 3 | head -1)
BUNDLE_ID=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$APP/Info.plist")
xcrun simctl install booted "$APP"
xcrun simctl launch booted "$BUNDLE_ID"
sleep 2                                           # let the first frame settle before capturing
xcrun simctl io booted screenshot shot-light.png
xcrun simctl ui booted appearance dark
xcrun simctl io booted screenshot shot-dark.png
xcrun simctl ui booted content_size accessibility-extra-extra-extra-large   # largest Dynamic Type
sleep 1; xcrun simctl io booted screenshot shot-dark-ax5.png                 # capture BEFORE resetting
xcrun simctl ui booted appearance light
sleep 1; xcrun simctl io booted screenshot shot-light-ax5.png
xcrun simctl ui booted content_size medium                                   # back to default
xcrun simctl ui booted increase_contrast enabled
sleep 1; xcrun simctl io booted screenshot shot-light-contrast.png
xcrun simctl ui booted increase_contrast disabled
```

Every settings change is followed by its own capture; a variant that was switched on and reset without a screenshot was not tested. Give the simulator a beat after each switch or the capture shows the previous state.

Use `xcodebuild -showBuildSettings -scheme <Scheme> | grep -E 'PRODUCT_BUNDLE_IDENTIFIER|FULL_PRODUCT_NAME'` if the `find`/PlistBuddy lines do not resolve.

**Forcing states.** Launch with arguments and read them in the app's entry point to seed the store:

```bash
xcrun simctl launch booted "$BUNDLE_ID" -fixture empty        # or: one-item, large, long-names, error
```

```swift
#if DEBUG
let fixture = UserDefaults.standard.string(forKey: "fixture")   // simctl passes `-key value` into UserDefaults
let store = Store.seeded(fixture)                                 // nil -> real persistence
#endif
```

Airplane mode for offline states: Simulator has no network toggle, so point the client at an unreachable host or inject a failing repository in the fixture.

**Recording transitions** for the core path (sheets, undo, post-save):

```bash
xcrun simctl io booted recordVideo --codec h264 core-path.mov & REC=$!
# ...exercise the path...
kill -INT $REC; wait $REC        # SIGINT finalizes the file; open it only after wait returns
```

**Previews** are the fast loop. Stack the variants you must see so one render shows them all:

```swift
#Preview("Light") { PlantListView().environment(store) }
#Preview("Dark, AX5") {
    PlantListView().environment(store)
        .preferredColorScheme(.dark)
        .environment(\.dynamicTypeSize, .accessibility5)
}
#Preview("Empty") { PlantListView().environment(Store.empty) }
```

Previews render layout, type, color, and assets faithfully; they do not render gesture feel, haptics, or scroll physics. Where a screenshot of the preview canvas is all that is available, use it and say that device QA is still outstanding.

Capture the representative screens in light and dark, default and largest text, and with the relevant empty and error states forced. Open the PNGs and critique them against the direction sheet - see [TASTE.md](TASTE.md#how-to-critique-a-screenshot). Then use the proportional verification map in [QA.md](QA.md): walk a real core path, capture its consequential transient states, compare pixels with accessibility semantics, and recapture every blocker after the fix.

---

## Persistence and real interactions

- **Persist user-created data**: SwiftData (iOS 17+) for model objects, `UserDefaults` / `@AppStorage` for small preferences, a file in the app's documents directory for documents. `@State` arrays vanish on relaunch; an app with them is a prototype and should be labeled one.
- **Links open**: `Link(destination:)` or `openURL` from the environment. A `Button` whose action is empty is not a button.
- **Permissions at the feature moment**: request photo library, camera, notifications, or location from the feature that needs them, never from `onAppear` of the first screen.
- **Destructive flows**: `.confirmationDialog` or `.alert` with a destructive role, or an undo toast. Use `.swipeActions` with `role: .destructive` in lists - people expect it.
- **Discard protection**: `.interactiveDismissDisabled(hasUnsavedChanges)` on editing sheets, plus a discard confirmation.

---

## Components

Use the system controls. A rebuilt `Toggle`, `Picker`, or `TextField` loses Dynamic Type, VoiceOver, keyboard handling, appearance adaptation, and every OS-level improvement, in exchange for a look you could usually have achieved with a style.

Customize through the style protocols (`ButtonStyle`, `ToggleStyle`, `LabelStyle`) and appearance modifiers (`.tint`, `.controlSize`, `.buttonBorderShape`, `.listRowBackground`) instead.

- `NavigationStack` with a typed path, not the deprecated `NavigationView`.
- `.sheet` with `.presentationDetents([.medium, .large])` for detented sheets - no library needed.
- `.confirmationDialog` for choices following an action; `.alert` only for critical, actionable information.
- `.searchable` for search; it places itself correctly per platform.
- SF Symbols via `Image(systemName:)`. They inherit weight and scale from the surrounding font automatically; `.symbolRenderingMode()` and `.symbolEffect()` cover most icon animation without custom work.
- `.sensoryFeedback(.impact, trigger: value)` for haptics, tied to the causal state change.

---

## Performance

- **`List` over `LazyVStack` in a `ScrollView`** for long collections - it recycles cells; `LazyVStack` only defers creation and never releases.
- **Stable `Identifiable` ids.** Index-based ids break diffing, animations, and scroll position.
- **Keep view bodies cheap.** No sorting, filtering, formatting, or date math inside `body` - it runs constantly. Precompute in the model.
- **`@Observable` over `ObservableObject`** (iOS 17+): it tracks property-level access, so a view only re-renders for the properties it actually reads.
- **`.drawingGroup()`** flattens an expensive view tree into a single rendered layer. Useful for complex static graphics, counterproductive on anything simple.
- **`.equatable()`** or an explicit `EquatableView` on expensive subviews that receive frequently-changing parents.
- **Blur and shadow are the expensive modifiers.** An animated blur is the most expensive thing in this document.
- **Profile with Instruments on a real device.** SwiftUI's `_printChanges()` tells you why a view re-rendered.
