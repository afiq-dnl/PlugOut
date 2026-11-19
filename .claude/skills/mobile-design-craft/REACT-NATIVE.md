# React Native

How the craft layer becomes working code. Assumes Expo unless the project says otherwise.

---

## Stack

Match what the project already uses before introducing anything. Where there is no established choice:

| Need | Use |
|---|---|
| Animation | `react-native-reanimated` |
| Gestures | `react-native-gesture-handler` |
| Safe areas | `react-native-safe-area-context` |
| Long lists | `@shopify/flash-list` |
| Navigation | Expo Router, or React Navigation directly |
| Bottom sheets | `@gorhom/bottom-sheet` |
| Haptics | `expo-haptics` |
| Blur | `expo-blur` |
| SVG / icons | `react-native-svg` |
| Client state | `zustand` |
| Server state | TanStack Query |

Do not reach for a bottom-sheet library for a simple modal, and do not hand-roll one for a real draggable sheet. The line is whether it needs velocity handling and detents.

---

## Animation

Everything animated runs on Reanimated's UI thread. The old `Animated` API with `useNativeDriver` still works but cannot animate layout-adjacent properties off the JS thread and cannot be driven by a gesture without a bridge hop.

```tsx
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, Easing } from 'react-native-reanimated';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EASE_DRAWER = Easing.bezier(0.32, 0.72, 0, 1);
const SPRING = { duration: 350, dampingRatio: 1 };          // bounce 0
const SPRING_MOMENTUM = { duration: 350, dampingRatio: 0.8 }; // after a flick only
```

`withSpring` accepts `{ duration, dampingRatio }` - the same two-parameter model Apple uses. `dampingRatio: 1` is critically damped (no overshoot); lower values bounce. Prefer this over `stiffness`/`damping`/`mass`, which are far harder to reason about.

### Press feedback

Feedback belongs on press-down, and it is platform-specific: scale (or opacity) on iOS, ripple on Android. One component, two behaviors.

```tsx
import { Platform, Pressable } from 'react-native';

function PressableScale({ children, onPress, style, rippleColor = 'rgba(0,0,0,0.12)' }) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const ios = Platform.OS === 'ios';

  return (
    <Pressable
      onPressIn={() => { if (ios) scale.value = withTiming(0.96, { duration: 120, easing: EASE_OUT }); }}
      onPressOut={() => { if (ios) scale.value = withSpring(1, SPRING); }}
      onPress={onPress}
      hitSlop={8}
      android_ripple={{ color: rippleColor, foreground: true }}   // ripple is the Android feedback
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}
```

Notes: `onPressIn`, not `onPress`. `hitSlop` extends the touch target without changing the visual size, which is how you reach 44 pt (48 dp on Android) on a 32 pt icon button. `foreground: true` draws the ripple over the children so it is visible on an opaque card; the ripple color comes from the token layer at roughly 12% of the on-surface color. If you want a subtle scale on Android too, keep it well under the iOS value and never ship scale without the ripple.

### Gestures with velocity handoff

```tsx
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

const pan = Gesture.Pan()
  .activeOffsetY(10)                       // hysteresis before committing
  .onUpdate((e) => {
    translateY.value = Math.max(0, e.translationY);   // 1:1 tracking
  })
  .onEnd((e) => {
    const projected = translateY.value + (e.velocityY / 1000) * 0.998 / (1 - 0.998);
    const target = projected > DISMISS_THRESHOLD ? SHEET_HEIGHT : 0;
    translateY.value = withSpring(target, { ...SPRING, velocity: e.velocityY });
  });
```

Three things make this feel native and all three are commonly skipped: the hysteresis before activation, the momentum projection rather than a distance threshold, and passing `velocity` into the spring so there is no stall at release.

For pure momentum with no snap points, `withDecay({ velocity, deceleration: 0.998, clamp: [min, max] })` does the projection for you.

### Layout animations

Reanimated's `LinearTransition`, `FadeIn`, `FadeOut`, and friends are the right tool for list items entering and leaving. Keep them off high-frequency lists and cap them on long ones.

```tsx
<Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} layout={LinearTransition} />
```

### Reduced motion

Reanimated's `withTiming`, `withSpring`, and layout animations default to `reduceMotion: ReduceMotion.System`, which **skips the animation entirely** when the system flag is on - the value jumps to its target. That is the "zero" this skill says to avoid. Substitute a gentler animation yourself, and mark the substitute `ReduceMotion.Never` so it actually plays:

```tsx
import { useReducedMotion, ReduceMotion, FadeIn, SlideInDown } from 'react-native-reanimated';

const reduced = useReducedMotion();
const enter = reduced
  ? FadeIn.duration(150).reduceMotion(ReduceMotion.Never)
  : SlideInDown.duration(300);

// same idea for imperative animations
scale.value = withTiming(1, { duration: 150, reduceMotion: ReduceMotion.Never });
```

Gesture tracking (1:1 while the finger is down) is not an animation and should keep working under reduced motion; only the release motion gets gentler.

---

## Typography

React Native has no text styles. Build the scale yourself and export it as tokens; hard-coded `fontSize` scattered through components is how type systems die.

```ts
export const type = {
  display:  { fontSize: 34, lineHeight: 38, fontWeight: '700', letterSpacing: -0.6 },
  title:    { fontSize: 22, lineHeight: 27, fontWeight: '600', letterSpacing: -0.2 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body:     { fontSize: 17, lineHeight: 25, fontWeight: '400' },
  label:    { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  caption:  { fontSize: 13, lineHeight: 17, fontWeight: '400' },
} as const;
```

`lineHeight` in RN is an absolute number, not a multiplier - compute it from the ratio and keep the ratio in a comment or a helper.

### Dynamic Type

`<Text>` scales with the system text-size setting by default (`allowFontScaling` is true). **The layout around it does not.** This is the single most common accessibility failure in React Native apps.

- Never set a fixed `height` on a container holding text. Use `minHeight` and let it grow.
- Use `maxFontSizeMultiplier` sparingly - it caps how far someone can enlarge text, so reserve it for genuinely constrained chrome like tab bar labels (1.2–1.4 is reasonable there), never for body content.
- Scale spacing and icon sizes alongside text where it matters: `PixelRatio.getFontScale()` gives you the multiplier.
- Test at the largest accessibility size. It is not a rare setting.
- At accessibility sizes, switch composition when needed: stack horizontal groups, change flex priority, allow scrolling, and move persistent actions with keyboard/safe-area-aware containers. Protect atomic values such as prices, times, measurements, and short changing figures from character-by-character wrapping without disabling scaling for the surrounding content.

### Custom fonts

Load with `expo-font` and preload before hiding the splash screen, or the first frame renders in the fallback and reflows. Load the actual weights you use - synthesizing bold from a regular face distorts it.

Set `includeFontPadding: false` on Android for custom faces; Android adds extra vertical padding that breaks alignment against iOS.

---

## Color and theming

RN's color parser takes hex, `rgb()`/`rgba()`, `hsl()`/`hsla()`, named colors, and `PlatformColor()`. It does **not** take `oklch()`. Generate ramps in OKLCH in whatever tool builds your tokens, then ship hex.

Two-tier tokens, resolved at the theme layer:

```ts
const primitives = { neutral0: '#FFFFFF', neutral950: '#0B0B0C', accent500: '#3B6EF6', /* … */ };

const light = { bgBase: primitives.neutral0, textPrimary: primitives.neutral950, accentSolid: primitives.accent500 };
const dark  = { bgBase: primitives.neutral950, textPrimary: primitives.neutral0, accentSolid: primitives.accent400 };
```

Read the appearance with `useColorScheme()` and follow the system. `PlatformColor('label')` / `PlatformColor('systemBackground')` on iOS gives you Apple's own semantic colors, which adapt to appearance and to Increase Contrast for free - worth using for chrome.

Remember elevation inverts: in dark mode a raised surface is *lighter*, not more shadowed. Android `elevation` and iOS `shadow*` props are separate and neither reads well on dark backgrounds.

---

## Layout

### Safe areas

```tsx
const insets = useSafeAreaInsets();
<View style={{ paddingBottom: insets.bottom + 16 }} />
```

Prefer `useSafeAreaInsets` over `<SafeAreaView>` - the component applies padding to all edges, which is almost never what a scrolling screen wants. Background and media bleed to the edges; controls and text respect the insets.

### Keyboard

`KeyboardAvoidingView` needs `behavior="padding"` on iOS and usually nothing on Android, and it does not handle a scrolling form well. For anything more than one field, `react-native-keyboard-controller` is worth the dependency - it gives you the keyboard's real animation curve so content moves *with* the keyboard rather than after it.

### Pressed states

`Pressable`'s `style` accepts a function of `{ pressed }`, and `android_ripple` gives Android its native ripple. Do both - a scale-only press feels foreign on Android, and a ripple-only press feels foreign on iOS.

---

## Lists

- Under ~50 static items: `ScrollView` is fine and simpler.
- Anything longer, or anything that grows: `FlashList`. It recycles views rather than mounting all of them. v2 (New Architecture) needs no size hints; on v1 an accurate `estimatedItemSize` is what makes it work.
- Memoize row components and keep `renderItem` stable. An inline arrow function in `renderItem` re-renders every row on every parent render.
- Stable `keyExtractor` - index keys break animations, selection, and scroll position.
- Reserve space for async content. A row that changes height when an image loads causes the list to jump under the reader's thumb.
- Give lists a real empty state, a real loading state, and a real error state before you consider them done.

---

## Performance

- **Anything animated goes on the UI thread.** A `setState` in a `onScroll` handler is the classic frame-dropper; use `useAnimatedScrollHandler`.
- **Avoid re-rendering the whole screen from a shared value.** Reanimated's whole point is that shared values change without React re-rendering.
- **Images:** `expo-image` over `<Image>` for caching, placeholders, and transitions. Always set explicit dimensions or an `aspectRatio`.
- **Blur is expensive.** `expo-blur` over a scrolling list is a measurable cost on mid-range Android. A solid or near-solid surface is usually the better call.
- **Profile on a real mid-range Android device.** iOS simulators on a laptop will tell you everything is fine.

---

## Screenshots and visual QA

Gate 4 needs real renders. Capture from a running app, not from your head.

**Getting the app running.** `npx expo start` is a long-running interactive process; run it in the background (or in a second terminal) and wait for "Bundling complete" before capturing, or the first screenshot is the splash. A dev build (`npx expo run:ios` / `run:android`) is more reliable than Expo Go for anything with native modules and is what the commands below assume.

```bash
npx expo run:ios & METRO=$!                 # builds, installs, starts Metro; ~2-5 min the first time
# ...wait for the app to appear on the simulator (poll `xcrun simctl listapps booted` or watch the log), then:
sleep 2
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
xcrun simctl io booted recordVideo core-path.mov & REC=$!                    # ...exercise the path...
kill -INT $REC; wait $REC                                                    # SIGINT finalizes the .mov; pull/open only after wait
```

**Android emulator / device** (full detail, including font scale, night mode, and predictive back, in [ANDROID.md](ANDROID.md#screenshots-and-visual-qa)):

```bash
npx expo run:android &
adb exec-out screencap -p > shot-light.png
adb shell cmd uimode night yes                    # dark; `no` to revert
adb exec-out screencap -p > shot-dark.png
adb shell settings put system font_scale 2.0      # largest text; 1.0 to revert
sleep 1; adb exec-out screencap -p > shot-dark-fs2.png       # capture before resetting
adb shell settings put system font_scale 1.0
```

**Forcing states.** Seed the store from a dev-only switch so the real screen renders the real empty, error, or large-collection path (method in [QA.md](QA.md#forcing-states-and-recording-transitions)):

```ts
// store/fixtures.ts
export const FIXTURE = __DEV__ ? (process.env.EXPO_PUBLIC_FIXTURE as Fixture | undefined) : undefined;
// EXPO_PUBLIC_FIXTURE=empty npx expo start    -> store hydrates from fixtures.empty instead of storage
```

A long-press on the app title that opens a fixture picker works when restarting Metro per state is too slow. Offline: `xcrun simctl status_bar booted override --dataNetwork none` only changes the status bar; for a real offline state use the emulator's airplane mode (`adb shell cmd connectivity airplane-mode enable`) or inject a rejecting repository.

**No simulator available?** `npx expo start --web` renders most layouts in a browser where a headless browser can screenshot them at a phone viewport. That catches composition, hierarchy, asset, and rhythm problems; it does not catch gesture feel, safe areas, or platform chrome. Say so in the handoff, and mark visual QA as partial.

Capture the representative screens in light and dark, default and largest text, and with the relevant empty and error states forced (a dev flag or a mock toggle is fine). Then open the PNGs and critique them against the direction sheet - see [TASTE.md](TASTE.md#how-to-critique-a-screenshot). Complete the proportional verification map in [QA.md](QA.md): walk a real core path, capture its consequential transient states, compare pixels with accessibility semantics, and recapture every blocker after the fix.

---

## Persistence and real interactions

Ship-ready means the data survives relaunch and the buttons do things.

- **Persist user-created data** with `@react-native-async-storage/async-storage` for small key-value state, `react-native-mmkv` for fast synchronous reads, or `expo-sqlite` / a Drizzle-on-SQLite setup for relational data. `zustand` persists through its `persist` middleware with any of these as the storage adapter. An in-memory array is a prototype, and should be labeled as one.
- **Hydrate before first paint** where it matters: keep the splash screen up (`SplashScreen.preventAutoHideAsync()`) until persisted state has loaded, so the first frame is not an empty state flashing into a full one.
- **Links open**: `Linking.openURL` or `expo-web-browser` for external; `expo-router` `Link`/`router.push` for internal. No `onPress={() => {}}` in anything called done.
- **Permissions at the feature moment**: request camera, photos, notifications, or location when the person taps the feature that needs them, with the system prompt preceded by context in your UI if the reason is not obvious.
- **Destructive flows**: `Alert.alert` or an action sheet to confirm, or a toast with Undo. The delete button is never the primary filled action.

---

## Platform differences worth honoring

Sharing a codebase does not mean shipping one interface. Back navigation, press feedback, sheets, tab-bar height, type size, touch-target size, elevation, bottom insets, and text scaling all differ; the full table and the Android-specific implementation notes (edge-to-edge on Android 15, predictive back, ripple, M3 type mapping, emulator capture) are in [ANDROID.md](ANDROID.md). Read it before calling any Expo build done on Android.

The two that bite most often: handle the Android system back explicitly on any screen with a custom dismissal, and keep bottom-anchored controls above the navigation bar inset, which can be 48 dp on 3-button navigation.
