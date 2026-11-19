# Android

What changes when the build ships to Android.
The taste layer (TASTE.md), the gates, and the non-negotiables are platform-neutral; this file covers the craft and implementation decisions where Android differs from iOS and where a shared React Native codebase quietly ships an iOS app to Android users.
Written for React Native / Expo builds that ship to Android. Jetpack Compose is out of scope for this skill; a Compose one-liner appears only where the mapping is direct, and a native Android app needs a Compose-specific reference for navigation, theming, accessibility, motion, and adaptive layout.

## Platform baseline

Two numbers matter and they are not the same number.

- **Minimum supported behavior: Android 14 (API 34).** Everything below must hold on a device running 14: non-linear font scaling, font scale 2.0, predictive back available as an opt-in, gesture navigation common but 3-button still present.
- **Current target behavior: Android 16 (API 36).** Google Play's target-API requirement moves each August: new apps and updates must target API 35 or higher now, and **API 36 or higher from 31 August 2026**. Treat 36 as the target unless the project has a dated exemption. Targeting 35 or 36 changes behavior on devices running 15 and 16: edge-to-edge is enforced (API 35+), and predictive back is on by default (API 36+). Check `android.targetSdkVersion` (Expo: `expo-build-properties`) rather than assuming; a stale target hides both of these until the next bump.

Material 3 conventions and gesture navigation are assumed throughout.

---

## Type

Roboto is the system face; Material 3 names its roles differently from Apple and sizes them in **sp**, which scales with the user's font setting the same way Dynamic Type does.
Map the six roles from FOUNDATIONS.md onto M3 rather than inventing a third scale:

| Skill role | Material 3 role | sp | Weight |
|---|---|---|---|
| Display | headlineMedium / displaySmall | 28-36 | 400-700 |
| Title | titleLarge | 22 | 500-600 |
| Headline | titleMedium | 16 | 600 |
| Body | bodyLarge | 16 | 400 |
| Label | labelLarge | 14 | 500 |
| Caption | bodySmall / labelMedium | 12 | 400-500 |

- Body is **16 sp**, not 17. Labels are 14, captions 12. Below 11 sp nothing is readable.
- Android 14 applies **non-linear font scaling**: at the 200% setting, large type scales less than small type. Do not pre-compute scaled sizes with a single multiplier; let the platform scale `sp` and read `PixelRatio.getFontScale()` only for spacing and icons.
- `includeFontPadding: false` on every custom-font `<Text>`, or vertical centering drifts against iOS.
- Tabular figures: Roboto supports `fontVariant: ['tabular-nums']` the same as SF.

---

## Color and surfaces

- **Material You dynamic color** (wallpaper-derived palette) is a product decision, not a default. A product with a real thesis usually keeps its own ramp; a utility that wants to feel like part of the phone may adopt dynamic color. Either is fine. Half-adopting it (dynamic accent on a fixed neutral ramp) looks broken. If you adopt it, use a library that exposes the M3 tonal palette rather than sampling the wallpaper yourself.
- **Elevation in M3 is tonal, not shadowed.** Raised surfaces use the surface-container tiers (`surfaceContainerLow` through `surfaceContainerHighest`); in dark mode that means a slightly lighter surface, never a heavier shadow. Android `elevation` casts a real shadow and costs real GPU time; prefer a surface-color step.
- Status colors carry the same one-hue-one-meaning rule. Android has no system `systemRed` equivalent exposed to RN; define the ramp.
- Test with **high-contrast text** on (`settings put secure high_text_contrast_enabled 1`), which outlines text and exposes low-contrast pairs.

---

## Edge-to-edge and insets

**Targeting API 35+ enforces edge-to-edge**: content draws behind the status bar and the navigation bar whether you opted in or not. Under gesture navigation the navigation bar is transparent and the old `navigationBarColor` / `statusBarColor` APIs are ignored; under 3-button navigation the bar keeps a translucent scrim by default, so the same screen must survive both. Targeting API 36 removes the escape hatch entirely (`windowOptOutEdgeToEdgeEnforcement` is ignored).

- Use `react-native-safe-area-context` and apply `insets.bottom` to anything anchored to the bottom. On gesture navigation the inset is ~16-24 dp; on 3-button navigation it is ~48 dp. Emulators default to gesture nav; switch to 3-button to test the worse case (`adb shell cmd overlay enable com.android.internal.systemui.navbar.threebutton`).
- Expo: edge-to-edge is on by default from SDK 54 (the `android.edgeToEdgeEnabled` app.json field is deprecated and only `false` does anything, with a warning; on SDK 52-53 set it to `true`). Do not pair it with `react-native-safe-area-context`'s `<SafeAreaView>` on the root; use `useSafeAreaInsets` per edge. Verify the first view behind the status bar is content or a background, not a toolbar that ignores the inset.
- Backgrounds and media bleed under both bars; text and controls stay inside the insets. A primary action that sits behind the navigation bar is the single most common Android-only defect in shared codebases.
- Keyboard: `android:windowSoftInputMode="adjustResize"` (Expo sets this) plus `react-native-keyboard-controller` for forms longer than one field. `KeyboardAvoidingView` with `behavior="padding"` is an iOS setting; on Android it usually double-pads.

Compose: `enableEdgeToEdge()` in the Activity and `Modifier.windowInsetsPadding(WindowInsets.safeDrawing)` on the content that must stay clear.

---

## Navigation and back

- **System back must work on every screen**, including custom sheets, modals, and multi-step flows. On gesture navigation people swipe from either edge dozens of times a day; a modal that ignores it reads as a crash. React Navigation and Expo Router handle the stack; anything custom registers a `BackHandler` listener and returns `true` when it consumed the event.
- **Predictive back** (the back gesture previews the destination before committing) is opt-in on Android 13-15 via `android:enableOnBackInvokedCallback="true"` and **on by default for apps targeting API 36**. Expo exposes it as `android.predictiveBackGestureEnabled` in app.json, which defaults to `false` and writes the manifest flag either way; set it `true` and test, because the first time it is on is usually the first time a custom back handler that does synchronous work before returning breaks. On Android 13 and 14 the developer option must also be on to see the animation (`settings put global enable_back_animation 1`); Android 15 removed that option, and the manifest opt-in alone is enough there. React Navigation and Expo Router support it; custom modals need `BackHandler` returning `true` when consumed.
- Navigation rail and bottom navigation are M3's equivalents of the iOS tab bar. The bottom bar is 80 dp, icons outline/filled for inactive/active, labels always visible unless there are five destinations. Do not ship an iOS-height (49 pt) tab bar on Android.
- Top app bar is 64 dp and scrolls with content or collapses; a large title that collapses is an iOS pattern, not a defect on Android, but pick one and keep it.

---

## Touch, press, and haptics

- Minimum target is **48x48 dp** in Material 3 (the skill's 44 is the floor; 48 is what Android users and the accessibility scanner expect). `hitSlop` on `Pressable` extends the target without changing the visual.
- Press feedback is a **ripple**, not a scale. `Pressable` with `android_ripple={{ color, borderless, foreground: true }}`. A scale-only press reads as foreign; ripple-plus-scale is fine if the scale is subtle.
- Ripple color comes from the token layer, at roughly 12% opacity of the on-surface color.
- Haptics exist (`expo-haptics`) but motors vary widely and Android users expect fewer of them. Reserve for commit and snap moments; never for every tap.

---

## Text scaling and accessibility

- Font scale goes to **2.0** (Android 14: "Largest" in Display size & text). `sp` scales automatically; `dp` does not. Containers holding text use `minHeight`, never `height`.
- TalkBack groups differently from VoiceOver: `accessible={true}` on a row groups its children into one focusable node; `accessibilityRole`, `accessibilityState`, and `accessibilityLabel` map to the content description and role. Test reading order with TalkBack on, not by inspecting props.
- Reduced motion: Android exposes it as the **animator duration scale** (Developer options, or `settings put global animator_duration_scale 0`). Reanimated's `useReducedMotion()` reads it; the same opt-out logic as iOS applies, and the same "gentler, not zero" rule.
- Color contrast is measured the same way; Android's darker default surfaces in M3 dark mode help, but re-measure every pair over real content.

---

## Performance

- Profile on a **real mid-range device** (a 3-4 year old mid-tier phone), not the emulator and not a flagship. Jank that iOS simulators hide appears here first.
- `elevation`, animated shadows, and `expo-blur` over scrolling content are the usual suspects. Blur on Android falls back to a translucent fill on many devices; design so the fallback still works.
- Hermes is the default engine; keep it. `FlashList` over `FlatList` for anything that grows.
- Images: `expo-image` handles caching and decode off the main thread. Always set dimensions; Android is stricter about measuring unknown-size images and will reflow.
- Startup: keep the splash up until the store hydrates. Android shows a blank window between the system splash and the first React frame if you do not.

---

## Screenshots and visual QA

Emulator or device via `adb`. Start the app first (`npx expo run:android &` and wait for it, or `adb shell monkey -p <package> 1` to launch an installed build).

```bash
adb devices                                                  # confirm one device/emulator
adb exec-out screencap -p > shot-light.png
adb shell cmd uimode night yes                               # dark
adb exec-out screencap -p > shot-dark.png
adb shell settings put system font_scale 2.0                 # largest text
sleep 1; adb exec-out screencap -p > shot-dark-fs2.png
adb shell cmd uimode night no
sleep 1; adb exec-out screencap -p > shot-light-fs2.png
adb shell settings put system font_scale 1.0                 # reset
adb shell settings put secure high_text_contrast_enabled 1   # high-contrast text
sleep 1; adb exec-out screencap -p > shot-light-contrast.png
adb shell settings put secure high_text_contrast_enabled 0
adb shell cmd overlay enable com.android.internal.systemui.navbar.threebutton   # 3-button nav
sleep 1; adb exec-out screencap -p > shot-light-3button.png  # bottom actions still above the bar?
adb shell cmd overlay enable com.android.internal.systemui.navbar.gestural
adb shell settings put global animator_duration_scale 0      # reduced motion; record or capture the transition, then `1` to revert
adb shell cmd connectivity airplane-mode enable              # offline; capture the offline state, then `disable`
adb shell settings put global enable_back_animation 1        # predictive back preview, Android 13-14 only (see below)
```

Each settings change is followed by its own capture before the reset; a variant that was switched on and reset without a screenshot was not tested.

**Recording transitions:**

```bash
adb shell screenrecord --time-limit 90 /sdcard/core-path.mp4 & REC=$!
# ...exercise the path...
adb shell pkill -INT screenrecord          # SIGINT finalizes the file; or let the time limit expire
wait $REC                                  # do not pull until the recorder has exited
adb pull /sdcard/core-path.mp4 .
```

The `pkill` runs on the device, not on the host `adb` process; killing the host process mid-write leaves an unplayable file.

**Forcing states.** Same approach as iOS: a dev-only fixture switch at the store boundary (`EXPO_PUBLIC_FIXTURE=empty`, a long-press fixture picker, or an intent extra read at launch). Method in [QA.md](QA.md#forcing-states-and-recording-transitions).

**Density.** Capture on at least one ~2.75x device profile (Pixel-class) and glance at a 1.5-2x budget profile; layouts that depend on subpixel borders or 1 px hairlines fail on low-density screens. `adb shell wm density` shows the current value.

Then open the PNGs and critique them against the direction sheet ([TASTE.md](TASTE.md#how-to-critique-a-screenshot)), and complete the verification map in [QA.md](QA.md).
Android-specific things to look for in the renders: a bottom action hidden behind the navigation bar, an iOS-height tab bar, scale-only press feedback, system back that does not close a custom sheet, and text clipped at font scale 2.0 inside a fixed-height row.

---

## Platform differences worth honoring

| | iOS | Android |
|---|---|---|
| Back | Edge swipe, plus a leading back button | System back gesture / button, predictive back preview; must work everywhere |
| Press feedback | Scale / opacity | Ripple (scale optional and subtle) |
| Sheets | Detented, draggable, dimmed parent | Bottom sheet, generally taller, drag handle visible |
| Tab bar | 49 pt, labels optional | 80 dp navigation bar, labels visible |
| Typeface | SF Pro, 17 pt body | Roboto, 16 sp body |
| Touch target | 44 pt | 48 dp |
| Elevation | Shadow | Tonal surface tier (shadow optional) |
| Shadows | `shadowColor`/`shadowOpacity`/`shadowRadius` | `elevation` |
| Haptics | Rich, expected | Present, use more sparingly |
| Bottom inset | Home indicator (34 pt) | Gesture bar (~16-24 dp) or 3-button bar (~48 dp) |
| Text scaling | Dynamic Type to AX5 | Font scale to 2.0, non-linear on 14+ |
| Reduced motion | Accessibility setting | Animator duration scale |
