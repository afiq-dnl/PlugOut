import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { updatePassword } from '../../core/services/authService';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { DARK, type ColorSet } from '../../theme/themes';
import { T, FontFamily } from '../../theme/typography';

const cardBg  = (C: ColorSet) => (C === DARK ? C.card : C.surface);
const innerBg = (C: ColorSet) => (C === DARK ? C.surface : C.card);

interface Props {
  onDone: () => void;
}

export function ResetPasswordScreen({ onDone }: Props) {
  const C      = useThemeColors();
  const s      = React.useMemo(() => makeStyles(C), [C]);
  const insets = useSafeAreaInsets();

  const [password,  setPassword]  = useState('');
  const [confirm,   setConfirm]   = useState('');
  const [showPass,    setShowPass]    = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [done,      setDone]      = useState(false);

  async function handleSubmit() {
    setError('');
    if (password.length < 6)          { setError('Password must be at least 6 characters'); return; }
    if (password !== confirm)          { setError('Passwords do not match'); return; }

    setLoading(true);
    try {
      await updatePassword(password);
      setDone(true);
    } catch (e: any) {
      setError(e?.message ?? 'Could not update password. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={[s.root, { paddingTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={[s.scroll, { paddingBottom: Math.max(insets.bottom, 16) }]} keyboardShouldPersistTaps="handled">

        <View style={s.logoWrap}>
          <View style={s.logoIcon}><MaterialCommunityIcons name="lightning-bolt" size={32} color={C.accentFg} /></View>
          <Text style={s.logoTitle}>PlugOut</Text>
          <Text style={s.logoSub}>Malaysia's EV companion</Text>
        </View>

        <View style={s.card}>
          {done ? (
            <>
              <View style={s.successIcon}>
                <MaterialCommunityIcons name="check-circle" size={28} color={C.accentFg} />
              </View>
              <Text style={s.cardTitle}>Password updated</Text>
              <Text style={s.cardSub}>Your password has been changed. You can now sign in with your new password.</Text>
              <TouchableOpacity style={s.submitBtn} onPress={onDone} activeOpacity={0.85}>
                <MaterialCommunityIcons name="login" size={16} color={C.onAccent} />
                <Text style={s.submitBtnText}>Sign in</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={s.cardTitle}>Set a new password</Text>
              <Text style={s.cardSub}>Choose a new password for your account.</Text>

              <View style={s.inputWrap}>
                <MaterialCommunityIcons name="lock" size={18} color={C.textSub} style={{ marginRight: 10 }} />
                <TextInput
                  style={[s.input, { flex: 1 }]}
                  placeholder="New password"
                  placeholderTextColor={C.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPass}
                  autoCapitalize="none"
                  autoFocus
                />
                <TouchableOpacity onPress={() => setShowPass(v => !v)} style={{ padding: 8 }} accessibilityLabel={showPass ? 'Hide password' : 'Show password'}>
                  <MaterialCommunityIcons name={showPass ? 'eye-off' : 'eye'} size={18} color={C.textSub} />
                </TouchableOpacity>
              </View>

              <View style={s.inputWrap}>
                <MaterialCommunityIcons name="lock" size={18} color={C.textSub} style={{ marginRight: 10 }} />
                <TextInput
                  style={[s.input, { flex: 1 }]}
                  placeholder="Confirm new password"
                  placeholderTextColor={C.textMuted}
                  value={confirm}
                  onChangeText={setConfirm}
                  secureTextEntry={!showConfirm}
                  autoCapitalize="none"
                  returnKeyType="go"
                  onSubmitEditing={handleSubmit}
                />
                <TouchableOpacity onPress={() => setShowConfirm(v => !v)} style={{ padding: 8 }} accessibilityLabel={showConfirm ? 'Hide password' : 'Show password'}>
                  <MaterialCommunityIcons name={showConfirm ? 'eye-off' : 'eye'} size={18} color={C.textSub} />
                </TouchableOpacity>
              </View>

              {error ? (
                <View style={s.errorBox}>
                  <MaterialCommunityIcons name="alert-circle" size={13} color={C.red} />
                  <Text style={s.errorText}>{error}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[s.submitBtn, loading && s.submitBtnDisabled]}
                onPress={handleSubmit}
                activeOpacity={0.85}
                disabled={loading}
              >
                {loading
                  ? <ActivityIndicator color={C.onAccent} size="small" />
                  : <>
                      <MaterialCommunityIcons name="check" size={16} color={C.onAccent} />
                      <Text style={s.submitBtnText}>Update password</Text>
                    </>
                }
              </TouchableOpacity>
            </>
          )}
        </View>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    root:   { flex: 1, backgroundColor: C.bg },
    scroll: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 24 },

    logoWrap:  { alignItems: 'center', gap: 8 },
    logoIcon:  { width: 72, height: 72, borderRadius: 22, backgroundColor: cardBg(C), alignItems: 'center', justifyContent: 'center' },
    logoTitle: { ...T.displaySm, color: C.text },
    logoSub:   { ...T.bodyMd, color: C.textSub, textAlign: 'center' },

    card:     { backgroundColor: cardBg(C), borderRadius: 24, padding: 20, gap: 14 },
    cardTitle:{ ...T.titleLg, color: C.text },
    cardSub:  { ...T.bodyMd, color: C.textSub, marginTop: -6 },

    inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: innerBg(C), borderRadius: 14, paddingHorizontal: 14, height: 54 },
    // No lineHeight on text inputs: on iOS it pushes typed text off the icon / placeholder baseline.
    input:     { flex: 1, height: 54, paddingVertical: 0, fontFamily: FontFamily.interRegular, fontSize: 16, color: C.text },

    errorBox:  { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.red + '18', borderRadius: 12, padding: 12 },
    errorText: { ...T.bodySm, color: C.text, flex: 1 },

    submitBtn:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.accent, borderRadius: 16, height: 54, marginTop: 4 },
    submitBtnDisabled: { opacity: 0.6 },
    submitBtnText:     { ...T.titleSm, color: C.onAccent },

    successIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: innerBg(C), alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 4 },
  });
}
