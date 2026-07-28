import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { signIn, signUp, requestPasswordReset, resendConfirmationEmail, EMAIL_CONFIRMATION_REQUIRED } from '../../core/services/authService';
import { useStore } from '../../core/store';
import { ConnectorType, EVVehicle } from '../../core/types';
import { uuidv4 } from '../../core/utils';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { MALAYSIAN_EVS, EVBrand, EVModelSpec } from '../../core/data/malaysianEVs';
import type { ColorSet } from '../../theme/themes';

// ─── Vehicle step types ───────────────────────────────────────────────────────

const CONNECTOR_OPTIONS: ConnectorType[] = ['CCS', 'Type2', 'CHAdeMO'];
type VPickerStep = 'brand' | 'model' | 'details';

// ─── Small reusable field ─────────────────────────────────────────────────────

function Field({
  icon, placeholder, value, onChange, keyboardType, autoCapitalize, autoFocus,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  keyboardType?: 'default' | 'email-address' | 'number-pad';
  autoCapitalize?: 'none' | 'words' | 'sentences';
  autoFocus?: boolean;
}) {
  const C = useThemeColors();
  const a = React.useMemo(() => makeStyles(C), [C]);
  return (
    <View style={a.inputWrap}>
      <MaterialCommunityIcons name={icon} size={16} color={C.textMuted} style={{ marginRight: 10 }} />
      <TextInput
        style={a.input}
        placeholder={placeholder}
        placeholderTextColor={C.textMuted}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType ?? 'default'}
        autoCapitalize={autoCapitalize ?? 'sentences'}
        autoFocus={autoFocus}
      />
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export function AuthScreen() {
  const C = useThemeColors();
  const a = React.useMemo(() => makeStyles(C), [C]);

  const setProfile    = useStore(s => s.setProfile);
  const setVehicle    = useStore(s => s.setVehicle);
  const setBatteryPct = useStore(s => s.setBatteryPct);

  const [mode,     setMode]     = useState<'login' | 'signup' | 'forgot' | 'verify'>('login');
  const [step,     setStep]     = useState<1 | 2>(1);
  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,       setLoading]       = useState(false);
  const [error,         setError]         = useState('');
  const [showPass,      setShowPass]      = useState(false);
  const [resetSent,     setResetSent]     = useState(false);
  const [resending,     setResending]     = useState(false);
  const [resentOk,      setResentOk]      = useState(false);

  // Step 2 vehicle picker state
  const [vPickerStep, setVPickerStep] = useState<VPickerStep>('brand');
  const [vBrand,      setVBrand]      = useState<EVBrand | null>(null);
  const [vSpec,       setVSpec]       = useState<EVModelSpec | null>(null);
  const [vYear,       setVYear]       = useState('');
  const [vColor,      setVColor]      = useState('');
  const [vBatteryPct, setVBatteryPct] = useState('80');
  const [vConnectors, setVConnectors] = useState<ConnectorType[]>(['CCS']);

  // Pending profile — held until step 2 is done (or skipped)
  const [pendingProfile, setPendingProfile] = useState<{
    id: string; name: string; email: string;
  } | null>(null);

  function toggleConnector(c: ConnectorType) {
    setVConnectors(prev =>
      prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]
    );
  }

  function pickVBrand(b: EVBrand) { setVBrand(b); setVPickerStep('model'); }
  function pickVModel(m: EVModelSpec) {
    setVSpec(m); setVYear(String(m.year)); setVConnectors([...m.connectors]);
    setVPickerStep('details');
  }

  // ── Step 1 submit (login / signup) ────────────────────────────────────────

  async function handleSubmit() {
    setError('');
    if (!email.trim() || !password.trim()) { setError('Please fill in all fields'); return; }
    if (mode === 'signup' && !name.trim())  { setError('Please enter your name'); return; }
    if (password.length < 6)               { setError('Password must be at least 6 characters'); return; }

    setLoading(true);
    try {
      const user = mode === 'login'
        ? await signIn(email.trim(), password)
        : await signUp(email.trim(), password, name.trim());

      if (mode === 'signup') {
        setPendingProfile({ id: user.id, name: user.name, email: user.email });
        setStep(2);
      } else {
        setProfile({ id: user.id, name: user.name, email: user.email, createdAt: new Date().toISOString() });
      }
    } catch (e: any) {
      if (e?.code === EMAIL_CONFIRMATION_REQUIRED || e?.message === EMAIL_CONFIRMATION_REQUIRED) {
        setMode('verify');
        return;
      }
      setError(e?.message ?? 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setResending(true);
    try {
      await resendConfirmationEmail(email.trim());
      setResentOk(true);
    } catch {
      // silently fail — don't reveal whether the email exists
    } finally {
      setResending(false);
    }
  }

  async function handleForgotPassword() {
    setError('');
    if (!email.trim()) { setError('Please enter your email address'); return; }
    setLoading(true);
    try {
      await requestPasswordReset(email.trim());
      setResetSent(true);
    } catch (e: any) {
      setError(e?.message ?? 'Could not send reset email. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function finishOnboarding(withVehicle?: { vehicle: EVVehicle; pct: number }) {
    if (!pendingProfile) return;
    if (withVehicle) {
      setVehicle(withVehicle.vehicle);
      setBatteryPct(withVehicle.pct);
    }
    setProfile({ id: pendingProfile.id, name: pendingProfile.name, email: pendingProfile.email, createdAt: new Date().toISOString() });
  }

  // ── Step 2 submit (vehicle setup) ─────────────────────────────────────────

  function handleVehicleSubmit() {
    if (!pendingProfile || !vBrand || !vSpec) return;
    const pct = Math.min(100, Math.max(0, parseFloat(vBatteryPct) || 80));
    const vehicle: EVVehicle = {
      id:                     uuidv4(),
      make:                   vBrand.make,
      model:                  vSpec.model,
      year:                   parseInt(vYear, 10) || vSpec.year,
      color:                  vColor.trim() || undefined,
      batteryCapacityKwh:     vSpec.batteryKwh,
      rangeKm:                vSpec.rangeKm,
      efficiencyKwhPer100km:  Math.round((vSpec.batteryKwh / vSpec.rangeKm) * 100 * 10) / 10,
      maxChargeRateKw:        vSpec.maxChargeKw,
      connectorTypes:         vConnectors.length ? vConnectors : vSpec.connectors,
      lastChargedAt:          new Date().toISOString(),
    };
    finishOnboarding({ vehicle, pct });
  }

  function handleSkipVehicle() { finishOnboarding(); }

  // ── Step 2 UI ─────────────────────────────────────────────────────────────

  if (step === 2) {
    const step2Title = vPickerStep === 'brand' ? 'Select your EV brand'
      : vPickerStep === 'model' ? `${vBrand?.make} models`
      : 'Confirm your vehicle';

    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <View style={a.logoWrap}>
            <View style={a.logoIcon}><MaterialCommunityIcons name="lightning-bolt" size={32} color={C.green} /></View>
            <Text style={a.logoTitle}>Your EV</Text>
            <Text style={a.logoSub}>Pick your vehicle for accurate range & route planning</Text>
          </View>

          <View style={a.card}>
            {/* Step header with back */}
            <View style={a.step2Header}>
              {vPickerStep !== 'brand' && (
                <TouchableOpacity onPress={() => setVPickerStep(vPickerStep === 'model' ? 'brand' : 'model')} style={a.backBtn}>
                  <MaterialCommunityIcons name="arrow-left" size={16} color={C.textMuted} />
                </TouchableOpacity>
              )}
              <Text style={a.cardTitle}>{step2Title}</Text>
            </View>
            <Text style={a.cardSub}>Step 2 of 2 — you can update this later in Profile</Text>

            {/* Brand grid */}
            {vPickerStep === 'brand' && (
              <View style={a.brandGrid}>
                {MALAYSIAN_EVS.map(b => (
                  <TouchableOpacity key={b.make} style={a.brandCard} onPress={() => pickVBrand(b)} activeOpacity={0.75}>
                    <View style={[a.brandDot, { backgroundColor: b.color + '33', borderColor: b.color + '55' }]}>
                      <Text style={[a.brandInitial, { color: b.color }]}>{b.make.slice(0, 3).toUpperCase()}</Text>
                    </View>
                    <Text style={a.brandName}>{b.make}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Model list */}
            {vPickerStep === 'model' && vBrand && vBrand.models.map(mdl => (
              <TouchableOpacity key={mdl.model} style={a.modelRow} onPress={() => pickVModel(mdl)} activeOpacity={0.75}>
                <View style={{ flex: 1 }}>
                  <Text style={a.modelName}>{mdl.model}</Text>
                  <Text style={a.modelMeta}>{mdl.batteryKwh} kWh · {mdl.rangeKm} km · {mdl.maxChargeKw} kW</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={16} color={C.textMuted} />
              </TouchableOpacity>
            ))}

            {/* Details form */}
            {vPickerStep === 'details' && vBrand && vSpec && (<>
              <View style={[a.summaryChip, { borderColor: vBrand.color + '55', backgroundColor: vBrand.color + '18' }]}>
                <View style={[a.summaryDot, { backgroundColor: vBrand.color }]} />
                <Text style={[a.summaryTxt, { color: vBrand.color }]}>{vBrand.make} {vSpec.model}</Text>
                <TouchableOpacity onPress={() => setVPickerStep('brand')}>
                  <Text style={a.changeTxt}>Change</Text>
                </TouchableOpacity>
              </View>
              <View style={a.specsRow}>
                <View style={a.specBox}><Text style={a.specVal}>{vSpec.batteryKwh}</Text><Text style={a.specLbl}>kWh</Text></View>
                <View style={a.specBox}><Text style={a.specVal}>{vSpec.rangeKm}</Text><Text style={a.specLbl}>km range</Text></View>
                <View style={a.specBox}><Text style={a.specVal}>{vSpec.maxChargeKw}</Text><Text style={a.specLbl}>kW max</Text></View>
              </View>
              <View style={a.row}>
                <View style={{ flex: 1 }}>
                  <Field icon="calendar" placeholder="Year" value={vYear} onChange={setVYear} keyboardType="number-pad" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field icon="droplet" placeholder="Color (optional)" value={vColor} onChange={setVColor} />
                </View>
              </View>
              <Field icon="percent" placeholder="Current battery % (e.g. 80)" value={vBatteryPct} onChange={setVBatteryPct} keyboardType="number-pad" />
              <Text style={a.fieldLabel}>Connector Type(s)</Text>
              <View style={a.chips}>
                {CONNECTOR_OPTIONS.map(c => (
                  <TouchableOpacity key={c} style={[a.chip, vConnectors.includes(c) && a.chipActive]} onPress={() => toggleConnector(c)}>
                    <Text style={[a.chipTxt, vConnectors.includes(c) && a.chipTxtActive]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity style={a.submitBtn} onPress={handleVehicleSubmit} activeOpacity={0.85}>
                <MaterialCommunityIcons name="check-circle" size={16} color={C.onAccent} />
                <Text style={a.submitBtnText}>Save & Continue</Text>
              </TouchableOpacity>
            </>)}

            <TouchableOpacity onPress={handleSkipVehicle} style={{ marginTop: 4 }}>
              <Text style={a.skipTxt}>Skip for now</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Email confirmation UI ─────────────────────────────────────────────────

  if (mode === 'verify') {
    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <View style={a.logoWrap}>
            <View style={a.logoIcon}><MaterialCommunityIcons name="lightning-bolt" size={32} color={C.green} /></View>
            <Text style={a.logoTitle}>EV Navigator</Text>
            <Text style={a.logoSub}>Malaysia's EV companion</Text>
          </View>

          <View style={a.card}>
            <View style={a.successIcon}>
              <MaterialCommunityIcons name="email" size={28} color={C.green} />
            </View>
            <Text style={a.cardTitle}>Confirm your email</Text>
            <Text style={a.cardSub}>
              We sent a confirmation link to{'\n'}
              <Text style={{ color: C.text, fontWeight: '700' }}>{email}</Text>
              {'\n\n'}Open it to activate your account, then come back and sign in.
            </Text>

            {resentOk ? (
              <View style={a.infoBox}>
                <MaterialCommunityIcons name="check-circle" size={13} color={C.green} />
                <Text style={a.infoText}>Confirmation email resent!</Text>
              </View>
            ) : (
              <TouchableOpacity
                style={[a.secondaryBtn, resending && a.submitBtnDisabled]}
                onPress={handleResend}
                disabled={resending}
                activeOpacity={0.8}
              >
                {resending
                  ? <ActivityIndicator color={C.green} size="small" />
                  : <>
                      <MaterialCommunityIcons name="refresh" size={14} color={C.green} />
                      <Text style={a.secondaryBtnTxt}>Resend confirmation email</Text>
                    </>
                }
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => { setMode('login'); setError(''); setResentOk(false); }}
              style={{ marginTop: 4 }}
            >
              <Text style={a.skipTxt}>Back to Sign In</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Forgot password UI ────────────────────────────────────────────────────

  if (mode === 'forgot') {
    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <View style={a.logoWrap}>
            <View style={a.logoIcon}><MaterialCommunityIcons name="lightning-bolt" size={32} color={C.green} /></View>
            <Text style={a.logoTitle}>EV Navigator</Text>
            <Text style={a.logoSub}>Malaysia's EV companion</Text>
          </View>

          <View style={a.card}>
            {resetSent ? (
              <>
                <View style={a.successIcon}>
                  <MaterialCommunityIcons name="email" size={28} color={C.green} />
                </View>
                <Text style={a.cardTitle}>Check your email</Text>
                <Text style={a.cardSub}>
                  We sent a password reset link to {email}. Open it to set a new password.
                </Text>
                <TouchableOpacity
                  style={a.submitBtn}
                  onPress={() => { setMode('login'); setResetSent(false); setError(''); }}
                  activeOpacity={0.85}
                >
                  <MaterialCommunityIcons name="arrow-left" size={16} color={C.onAccent} />
                  <Text style={a.submitBtnText}>Back to Sign In</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={a.cardTitle}>Reset password</Text>
                <Text style={a.cardSub}>Enter your email and we'll send you a reset link.</Text>

                <Field
                  icon="mail"
                  placeholder="Email address"
                  value={email}
                  onChange={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoFocus
                />

                {error ? (
                  <View style={a.errorBox}>
                    <MaterialCommunityIcons name="alert-circle" size={13} color={C.red} />
                    <Text style={a.errorText}>{error}</Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[a.submitBtn, loading && a.submitBtnDisabled]}
                  onPress={handleForgotPassword}
                  activeOpacity={0.85}
                  disabled={loading}
                >
                  {loading
                    ? <ActivityIndicator color={C.onAccent} size="small" />
                    : <>
                        <MaterialCommunityIcons name="send" size={16} color={C.onAccent} />
                        <Text style={a.submitBtnText}>Send Reset Link</Text>
                      </>
                  }
                </TouchableOpacity>

                <TouchableOpacity onPress={() => { setMode('login'); setError(''); }} style={{ marginTop: 4 }}>
                  <Text style={a.skipTxt}>Back to Sign In</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Step 1 UI ─────────────────────────────────────────────────────────────

  return (
    <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">

        <View style={a.logoWrap}>
          <View style={a.logoIcon}>
            <MaterialCommunityIcons name="lightning-bolt" size={32} color={C.green} />
          </View>
          <Text style={a.logoTitle}>EV Navigator</Text>
          <Text style={a.logoSub}>Malaysia's EV companion</Text>
        </View>

        <View style={a.card}>
          <Text style={a.cardTitle}>
            {mode === 'login' ? 'Welcome back' : 'Create account'}
          </Text>
          <Text style={a.cardSub}>
            {mode === 'login'
              ? 'Sign in to sync your data across devices'
              : 'Join the Malaysian EV community'}
          </Text>

          <View style={a.modeRow}>
            <TouchableOpacity
              style={[a.modeBtn, mode === 'login' && a.modeBtnActive]}
              onPress={() => { setMode('login'); setError(''); }}
            >
              <Text style={[a.modeBtnText, mode === 'login' && a.modeBtnTextActive]}>Sign In</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[a.modeBtn, mode === 'signup' && a.modeBtnActive]}
              onPress={() => { setMode('signup'); setError(''); }}
            >
              <Text style={[a.modeBtnText, mode === 'signup' && a.modeBtnTextActive]}>Sign Up</Text>
            </TouchableOpacity>
          </View>

          {mode === 'signup' && (
            <Field icon="account" placeholder="Full name" value={name} onChange={setName} autoCapitalize="words" />
          )}

          <Field icon="mail" placeholder="Email address" value={email} onChange={setEmail} keyboardType="email-address" autoCapitalize="none" autoFocus />

          {/* Password row — manual to handle show/hide */}
          <View style={a.inputWrap}>
            <MaterialCommunityIcons name="lock" size={16} color={C.textMuted} style={{ marginRight: 10 }} />
            <TextInput
              style={[a.input, { flex: 1 }]}
              placeholder="Password"
              placeholderTextColor={C.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPass}
              autoCapitalize="none"
              returnKeyType="go"
              onSubmitEditing={handleSubmit}
            />
            <TouchableOpacity onPress={() => setShowPass(v => !v)} style={{ padding: 4 }}>
              <MaterialCommunityIcons name={showPass ? 'eye-off' : 'eye'} size={16} color={C.textMuted} />
            </TouchableOpacity>
          </View>

          {mode === 'login' && (
            <TouchableOpacity
              onPress={() => { setMode('forgot'); setError(''); setResetSent(false); }}
              style={a.forgotLink}
            >
              <Text style={a.forgotTxt}>Forgot password?</Text>
            </TouchableOpacity>
          )}

          {error ? (
            <View style={a.errorBox}>
              <MaterialCommunityIcons name="alert-circle" size={13} color={C.red} />
              <Text style={a.errorText}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[a.submitBtn, loading && a.submitBtnDisabled]}
            onPress={handleSubmit}
            activeOpacity={0.85}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color={C.onAccent} size="small" />
              : <>
                  <MaterialCommunityIcons name={mode === 'login' ? 'login' : 'account-plus'} size={16} color={C.onAccent} />
                  <Text style={a.submitBtnText}>{mode === 'login' ? 'Sign In' : 'Create Account'}</Text>
                </>
            }
          </TouchableOpacity>
        </View>

        <Text style={a.footer}>Your data is stored securely and synced across all your devices.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    root:   { flex: 1, backgroundColor: C.bg },
    scroll: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 24 },

    logoWrap:  { alignItems: 'center', gap: 8 },
    logoIcon:  { width: 72, height: 72, borderRadius: 22, backgroundColor: C.greenDim, borderWidth: 1, borderColor: C.greenMuted, alignItems: 'center', justifyContent: 'center' },
    logoTitle: { fontSize: 26, fontWeight: '800', color: C.text },
    logoSub:   { fontSize: 14, color: C.textMuted, textAlign: 'center' },

    card:     { backgroundColor: C.card, borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: C.border },
    cardTitle:{ fontSize: 20, fontWeight: '800', color: C.text },
    cardSub:  { fontSize: 13, color: C.textMuted, marginTop: -6 },

    modeRow:          { flexDirection: 'row', backgroundColor: C.surface, borderRadius: 12, padding: 3 },
    modeBtn:          { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10 },
    modeBtnActive:    { backgroundColor: C.green },
    modeBtnText:      { fontSize: 14, fontWeight: '600', color: C.textMuted },
    modeBtnTextActive:{ color: C.onAccent },

    inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, height: 48 },
    input:     { flex: 1, fontSize: 14, color: C.text },

    errorBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.red + '18', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: C.red + '30' },
    errorText:{ fontSize: 12, color: C.red, flex: 1 },

    submitBtn:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.green, borderRadius: 12, height: 50, marginTop: 4 },
    submitBtnDisabled: { opacity: 0.6 },
    submitBtnText:     { fontSize: 15, fontWeight: '700', color: C.onAccent },

    footer: { fontSize: 11, color: C.textMuted, textAlign: 'center' },

    forgotLink: { alignSelf: 'flex-end', marginTop: -4 },
    forgotTxt:  { fontSize: 12, color: C.green, fontWeight: '600' },

    successIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: C.greenDim, borderWidth: 1, borderColor: C.greenMuted, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 4 },

    infoBox:  { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.green + '18', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: C.green + '30' },
    infoText: { fontSize: 12, color: C.green, flex: 1, fontWeight: '600' },

    secondaryBtn:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, height: 48, borderWidth: 1, borderColor: C.green, marginTop: 4 },
    secondaryBtnTxt: { fontSize: 14, fontWeight: '600', color: C.green },

    // Step 2 — shared
    row:       { flexDirection: 'row', gap: 10 },
    fieldLabel:{ fontSize: 12, fontWeight: '600', color: C.textSub, marginBottom: -6 },
    chips:     { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    chip:      { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    chipActive:{ backgroundColor: C.green, borderColor: C.green },
    chipTxt:   { fontSize: 13, fontWeight: '600', color: C.textSub },
    chipTxtActive: { color: C.onAccent },
    skipTxt:   { textAlign: 'center', fontSize: 13, color: C.textMuted, paddingTop: 4 },

    // Step 2 — picker header
    step2Header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    backBtn:     { width: 30, height: 30, borderRadius: 8, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },

    // Step 2 — brand grid
    brandGrid:    { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    brandCard:    { width: '29%', backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 10, alignItems: 'center', gap: 5 },
    brandDot:     { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    brandInitial: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
    brandName:    { fontSize: 10, fontWeight: '700', color: C.text, textAlign: 'center' },

    // Step 2 — model list
    modelRow:  { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 12 },
    modelName: { fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 2 },
    modelMeta: { fontSize: 11, color: C.textMuted },

    // Step 2 — details
    summaryChip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
    summaryDot:  { width: 8, height: 8, borderRadius: 4 },
    summaryTxt:  { flex: 1, fontSize: 13, fontWeight: '700' },
    changeTxt:   { fontSize: 12, color: C.textMuted, fontWeight: '600' },
    specsRow:    { flexDirection: 'row', gap: 8 },
    specBox:     { flex: 1, backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.border, padding: 10, alignItems: 'center' },
    specVal:     { fontSize: 16, fontWeight: '800', color: C.text, marginBottom: 2 },
    specLbl:     { fontSize: 10, color: C.textMuted },
  });
}
