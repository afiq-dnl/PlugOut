// The shared parts of the app's design. Every screen is built from these, so sizes, colours and
// spacing are decided here once. Sizes come from the approved prototype (brand/redesign-dark).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, BackHandler, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable,
  ScrollView, StyleProp, StyleSheet, Switch, Text, TextInput, TextInputProps, TextStyle, TouchableOpacity,
  View, ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { FontFamily, T } from '../../theme/typography';
import { DARK, type ColorSet } from '../../theme/themes';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** A block that sits on the page. */
export const cardBg = (C: ColorSet) => (C === DARK ? C.card : C.surface);
/** A button or chip on a sheet. Light sheets are white, so it needs the grey there too. */
export const innerBg = (C: ColorSet) => C.surface;
/** Bottom sheets and floating panels. */
export const sheetBg = (C: ColorSet) => (C === DARK ? C.bg : C.card);

export function Icon({ name, size = 24, color, style }: { name: IconName; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const C = useThemeColors();
  // The glyph is a private-use character: hide it so VoiceOver reads the label, not the glyph.
  return <MaterialCommunityIcons name={name} size={size} color={color ?? C.text} style={style} accessible={false} importantForAccessibility="no" />;
}

// ── Text ─────────────────────────────────────────────────────────────────────

export function H1({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const C = useThemeColors();
  return <Text accessibilityRole="header" style={[T.displayLg, { color: C.text }, style]}>{children}</Text>;
}

export function H3({ children, style, lines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; lines?: number }) {
  const C = useThemeColors();
  return <Text numberOfLines={lines} style={[T.titleSm, { color: C.text }, style]}>{children}</Text>;
}

/** Secondary text. `lead` is the larger line under a page title. */
export function Sub({ children, lead, style, lines }: { children: React.ReactNode; lead?: boolean; style?: StyleProp<TextStyle>; lines?: number }) {
  const C = useThemeColors();
  return <Text numberOfLines={lines} style={[lead ? T.bodyLg : T.bodyMd, { color: C.textSub }, style]}>{children}</Text>;
}

// ── Buttons ──────────────────────────────────────────────────────────────────

type BtnKind = 'primary' | 'quiet' | 'white' | 'danger';

export function Btn({ label, onPress, kind = 'primary', icon, loading, disabled, style, onSheet }: {
  label: string; onPress: () => void; kind?: BtnKind; icon?: IconName;
  loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; onSheet?: boolean;
}) {
  const C = useThemeColors();
  const dark = C === DARK;
  const bg = kind === 'primary' ? C.accent : kind === 'white' ? C.text
    : kind === 'danger' ? (dark ? '#3A1512' : '#FDE8E6') : onSheet ? innerBg(C) : cardBg(C);
  const fg = kind === 'primary' ? C.onAccent : kind === 'white' ? C.bg
    : kind === 'danger' ? (dark ? '#FF8F86' : '#B42318') : C.text;
  const off = disabled || loading;
  return (
    <TouchableOpacity
      onPress={onPress} disabled={off} activeOpacity={0.8}
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={[k.btn, { backgroundColor: bg, opacity: disabled && !loading ? 0.45 : 1 }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Icon name={icon} size={22} color={fg} />}
          <Text numberOfLines={1} style={[T.titleSm, { color: fg }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function CircleBtn({ icon, label, onPress, size = 44, bg, color, style, disabled }: {
  icon: IconName; label: string; onPress: () => void; size?: number; bg?: string; color?: string;
  style?: StyleProp<ViewStyle>; disabled?: boolean;
}) {
  const C = useThemeColors();
  return (
    <TouchableOpacity
      onPress={onPress} disabled={disabled} activeOpacity={0.75} hitSlop={4}
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
      style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg ?? cardBg(C), opacity: disabled ? 0.4 : 1 }, style]}
    >
      <Icon name={icon} size={Math.round(size * 0.52)} color={color ?? C.text} />
    </TouchableOpacity>
  );
}

export function TextLink({ label, onPress, style, disabled }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const C = useThemeColors();
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.7} accessibilityRole="button" style={[{ minHeight: 44, justifyContent: 'center' }, style]}>
      <Text style={[T.labelLg, { fontSize: 16, color: disabled ? C.textSub : C.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Chip({ label, on, onPress, icon, style, onSheet }: {
  label?: string; on?: boolean; onPress: () => void; icon?: IconName; style?: StyleProp<ViewStyle>; onSheet?: boolean;
}) {
  const C = useThemeColors();
  const fg = on ? C.bg : C.text;
  return (
    <TouchableOpacity
      onPress={onPress} activeOpacity={0.8} hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button" accessibilityState={{ selected: !!on }} accessibilityLabel={label}
      style={[k.chip, { backgroundColor: on ? C.text : onSheet ? innerBg(C) : cardBg(C) }, style]}
    >
      {icon && <Icon name={icon} size={19} color={fg} />}
      {label ? <Text style={[T.label, { fontSize: 15, color: fg }]}>{label}</Text> : null}
    </TouchableOpacity>
  );
}

/** Two or three equal choices. */
export function Segments<K extends string>({ items, value, onChange }: { items: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const C = useThemeColors();
  return (
    <View style={[k.seg, { backgroundColor: cardBg(C) }]} accessibilityRole="tablist">
      {items.map(it => {
        const on = it.key === value;
        return (
          <TouchableOpacity key={it.key} onPress={() => onChange(it.key)} activeOpacity={0.8} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[k.segItem, on && { backgroundColor: C.text }]}>
            <Text style={[T.label, { fontSize: 15, color: on ? C.bg : C.text }]}>{it.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ── Page scaffold ────────────────────────────────────────────────────────────

/** Row at the top of a page: back (or close) on the left, optional action on the right. */
export function TopBar({ onBack, close, right }: { onBack?: () => void; close?: boolean; right?: React.ReactNode }) {
  return (
    <View style={k.topBar}>
      {onBack ? <CircleBtn icon={close ? 'close' : 'chevron-left'} label={close ? 'Close' : 'Back'} onPress={onBack} /> : <View />}
      {right ?? null}
    </View>
  );
}

/**
 * A full page: safe area, scrolling body, and an optional footer that stays above the keyboard.
 * `inTabs` = the tab bar is showing below, so the footer does not need the home-indicator space.
 * With `onBack`, the hardware back button (Android) and a swipe from the left edge also go back.
 */
export function Page({ children, footer, onBack, inTabs, style, scrollRef }: {
  children: React.ReactNode; footer?: React.ReactNode; onBack?: () => void; inTabs?: boolean;
  style?: StyleProp<ViewStyle>; scrollRef?: React.Ref<ScrollView>;
}) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const back = useRef(onBack);
  back.current = onBack;

  useEffect(() => {
    if (!onBack) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back.current?.(); return true; });
    return () => sub.remove();
  }, [!!onBack]);

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => !!back.current && g.x0 < 28 && g.dx > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => { if (g.dx > 70) back.current?.(); },
  }), []);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      {...pan.panHandlers}
    >
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={[{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 10, paddingBottom: footer ? 16 : inTabs ? 28 : Math.max(insets.bottom, 16) + 12 }, style]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {footer ? <View style={[k.footer, { paddingBottom: inTabs ? 14 : Math.max(insets.bottom, 16) }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

// ── Lists ────────────────────────────────────────────────────────────────────

/** Rows separated by hairlines. `boxed` puts them on a rounded block. */
export function List({ children, boxed, style }: { children: React.ReactNode; boxed?: boolean; style?: StyleProp<ViewStyle> }) {
  const C = useThemeColors();
  const rows = React.Children.toArray(children);
  return (
    <View style={[boxed && { backgroundColor: cardBg(C), borderRadius: 18, paddingHorizontal: 16 }, style]}>
      {rows.map((row, i) => (
        <View key={i} style={i > 0 && { borderTopWidth: 1, borderTopColor: C === DARK && boxed ? '#2C2E2C' : C.border }}>{row}</View>
      ))}
    </View>
  );
}

export function Row({ icon, left, title, sub, right, chevron, onPress, danger, busy, titleLines = 2, label, selected, actions }: {
  icon?: IconName; left?: React.ReactNode; title: string; sub?: React.ReactNode; right?: React.ReactNode; chevron?: boolean;
  onPress?: () => void; danger?: boolean; busy?: boolean; titleLines?: number; label?: string; selected?: boolean;
  /** Extra buttons. They sit beside the row, not inside it: screen readers can't reach a button in a button. */
  actions?: React.ReactNode;
}) {
  const C = useThemeColors();
  const color = danger ? C.red : C.text;
  const body = (
    <>
      {left}
      {icon && <View style={{ width: 28, alignItems: 'center' }}>{busy ? <ActivityIndicator color={color} /> : <Icon name={icon} size={25} color={color} />}</View>}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={titleLines} style={[T.titleSm, { color, fontFamily: FontFamily.poppinsMedium }]}>{title}</Text>
        {typeof sub === 'string' ? <Sub lines={3}>{sub}</Sub> : sub}
      </View>
      {typeof right === 'string' ? <Sub>{right}</Sub> : right}
      {chevron && <Icon name="chevron-right" size={24} color={C.textMuted} />}
    </>
  );
  if (!onPress) return <View style={k.row}>{body}</View>;
  const main = (
    <TouchableOpacity style={[k.row, !!actions && { flex: 1 }]} onPress={onPress} disabled={busy} activeOpacity={0.65} accessibilityRole="button" accessibilityState={{ selected, busy }}
      accessibilityLabel={label ?? [title, sub, right].filter(x => typeof x === 'string').join(', ')}>
      {body}
    </TouchableOpacity>
  );
  return actions ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>{main}{actions}</View> : main;
}

export function ToggleRow({ icon, title, sub, value, onChange }: { icon?: IconName; title: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  const C = useThemeColors();
  return (
    <Row icon={icon} title={title} sub={sub} right={
      <Switch value={value} onValueChange={onChange} accessibilityLabel={title} style={{ alignSelf: 'center' }}
        trackColor={{ false: C === DARK ? '#3A3C3A' : '#D5D7D3', true: C.accent }} ios_backgroundColor={C === DARK ? '#3A3C3A' : '#D5D7D3'}
        thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined /* iOS keeps its own white knob: a colour that changes with the value sometimes didn't apply */} />
    } />
  );
}

/** Key figures side by side on one block. */
export function Stats({ items, style, onSheet }: { items: { value: string; label: string }[]; style?: StyleProp<ViewStyle>; onSheet?: boolean }) {
  const C = useThemeColors();
  return (
    <View style={[k.box, { backgroundColor: onSheet ? (C === DARK ? C.card : C.surface) : cardBg(C), justifyContent: 'space-between' }, style]}>
      {items.map(it => (
        <View key={it.label} style={{ flexShrink: 1 }} accessible accessibilityLabel={`${it.label}: ${it.value}`}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[T.titleLg, { color: C.text, fontVariant: ['tabular-nums'] }]}>{it.value}</Text>
          <Sub>{it.label}</Sub>
        </View>
      ))}
    </View>
  );
}

export function Box({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const C = useThemeColors();
  return <View style={[k.box, { backgroundColor: cardBg(C) }, style]}>{children}</View>;
}

export function Bar({ pct, height = 10, color, style }: { pct: number; height?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const C = useThemeColors();
  const w = Math.max(0, Math.min(100, pct));
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: C === DARK ? '#2C2E2C' : '#E3E5E1', overflow: 'hidden' }, style]}>
      <View style={{ width: `${w}%`, height: '100%', borderRadius: height / 2, backgroundColor: color ?? (w > 20 ? (C === DARK ? C.accent : C.accentFg) : C.red) }} />
    </View>
  );
}

// ── Forms ────────────────────────────────────────────────────────────────────

/** Label above the value inside one tall box; the edge turns lime while typing. */
export function Field({ label, value, onChange, unit, prefix, secure, right, onSheet, inputRef, ...rest }: {
  label: string; value: string; onChange: (v: string) => void; unit?: string; prefix?: string; secure?: boolean;
  right?: React.ReactNode; onSheet?: boolean; inputRef?: React.RefObject<TextInput | null>;
} & Omit<TextInputProps, 'value' | 'onChange' | 'onChangeText'>) {
  const C = useThemeColors();
  const own = useRef<TextInput>(null);
  const ref = inputRef ?? own;
  const [focused, setFocused] = useState(false);
  const [show, setShow] = useState(false);
  const bg = onSheet ? (C === DARK ? C.card : C.surface) : cardBg(C);
  return (
    <Pressable onPress={() => ref.current?.focus()} accessible={false}
      style={[k.field, { backgroundColor: bg, borderColor: focused ? C.accentFg : bg }]}>
      <View style={{ flex: 1 }}>
        <Text style={[T.caption, { color: C.textSub }]}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {prefix ? <Text style={[k.input, { color: C.textSub, flex: 0 }]}>{prefix}</Text> : null}
          <TextInput
            ref={ref} value={value} onChangeText={onChange} accessibilityLabel={label}
            secureTextEntry={secure && !show} placeholderTextColor={C.textMuted}
            selectionColor={C === DARK ? C.accent : C.text} keyboardAppearance={C === DARK ? 'dark' : 'light'}
            style={[k.input, { color: C.text }]}
            {...rest}
            onFocus={e => { setFocused(true); rest.onFocus?.(e); }}
            onBlur={e => { setFocused(false); rest.onBlur?.(e); }}
          />
          {unit ? <Text style={[T.bodyMd, { color: C.textSub }]}>{unit}</Text> : null}
        </View>
      </View>
      {secure && (
        <TouchableOpacity onPress={() => setShow(v => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'}>
          <Icon name={show ? 'eye-off-outline' : 'eye-outline'} size={23} color={C.textSub} />
        </TouchableOpacity>
      )}
      {right}
    </Pressable>
  );
}

/** A message under a form: what went wrong, or what just worked. */
export function Note({ text, ok, style }: { text: string; ok?: boolean; style?: StyleProp<ViewStyle> }) {
  const C = useThemeColors();
  return (
    <View accessibilityLiveRegion="polite" style={[{ flexDirection: 'row', gap: 8, marginTop: 12 }, style]}>
      <Icon name={ok ? 'check-circle' : 'alert-circle'} size={20} color={ok ? C.accentFg : C.red} style={{ marginTop: 1 }} />
      <Text style={[T.bodyMd, { flex: 1, color: ok ? C.accentFg : C.text }]}>{text}</Text>
    </View>
  );
}

// ── Bottom sheet ─────────────────────────────────────────────────────────────

/** Bottom sheet. Drag the top part down, tap outside, or use the back button to close it. */
export function Sheet({ visible, onClose, title, right, children, footer }: {
  visible: boolean; onClose: () => void; title?: string; right?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode;
}) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(0)).current;
  const close = useRef(onClose);
  close.current = onClose;
  // The dimmed background fades with the modal while the sheet itself slides up.
  useEffect(() => {
    if (!visible) return;
    y.setValue(420);
    Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
  }, [visible]);
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
    onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > 90 || g.vy > 0.9) close.current();
      else Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(); },
  }), []);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <Animated.View accessibilityViewIsModal style={[k.sheet, { backgroundColor: sheetBg(C), borderColor: C.border, maxHeight: '88%', transform: [{ translateY: y }] }]}>
          <View {...pan.panHandlers}>
            <Grabber />
            {title ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }}>
                <Text accessibilityRole="header" style={[T.displaySm, { color: C.text, flex: 1 }]}>{title}</Text>
                {right}
              </View>
            ) : null}
          </View>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: footer ? 12 : Math.max(insets.bottom, 16) + 8 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingTop: 8, paddingBottom: Math.max(insets.bottom, 16) }}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Grabber() {
  const C = useThemeColors();
  return <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: C === DARK ? '#454845' : '#CFD1CD', alignSelf: 'center', marginBottom: 12 }} />;
}

const k = StyleSheet.create({
  btn:     { height: 54, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  chip:    { height: 38, borderRadius: 19, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  seg:     { flexDirection: 'row', borderRadius: 22, padding: 4 },
  segItem: { flex: 1, height: 38, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  topBar:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: 18 },
  footer:  { paddingHorizontal: 20, paddingTop: 10, gap: 10 },
  row:     { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingVertical: 11 },
  box:     { flexDirection: 'row', gap: 14, borderRadius: 18, padding: 16 },
  field:   { minHeight: 66, borderRadius: 16, borderWidth: 2, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  // No lineHeight: on iOS it pushes typed text off the placeholder's baseline.
  input:   { flex: 1, fontFamily: FontFamily.interRegular, fontSize: 17, paddingVertical: 2, minHeight: 26 },
  sheet:   { borderTopLeftRadius: 26, borderTopRightRadius: 26, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20, paddingTop: 10 },
});
