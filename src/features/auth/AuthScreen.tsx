import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView, Image, ImageBackground,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  signIn, requestPasswordReset,
  sendEmailOtp, verifyEmailOtp, completeSignUp, saveVehicles, updateProfileName,
} from '../../core/services/authService';
import { saveVehicle } from '../../core/services/userService';
import { useStore, setOnboardingActive } from '../../core/store';
import { uuidv4 } from '../../core/utils';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { MALAYSIAN_EVS, EVBrand, EVModelSpec } from '../../core/data/malaysianEVs';
import { BrandLogo } from '../../components/BrandLogo';
import type { ColorSet } from '../../theme/themes';

type EvStep    = 'count' | 'pick_brand' | 'pick_model' | 'summary';
type SignupStep = 'email' | 'otp' | 'profile';
type Mode      = 'choice' | 'login' | 'signup' | 'forgot';

interface EvSelection {
  make: string; model: string; brandColor: string; spec: EVModelSpec;
}

// ─── Shared field ─────────────────────────────────────────────────────────────

function Field({
  icon, placeholder, value, onChange, keyboardType, autoCapitalize,
  autoFocus, secureEntry, onSubmit,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  keyboardType?: 'default' | 'email-address' | 'number-pad';
  autoCapitalize?: 'none' | 'words' | 'sentences';
  autoFocus?: boolean;
  secureEntry?: boolean;
  onSubmit?: () => void;
}) {
  const C = useThemeColors();
  const a = React.useMemo(() => makeStyles(C), [C]);
  const [show, setShow] = useState(false);
  return (
    <View style={a.inputWrap}>
      <MaterialCommunityIcons name={icon} size={16} color={C.textMuted} style={{ marginRight: 10 }} />
      <TextInput
        style={[a.input, { flex: 1 }]}
        placeholder={placeholder}
        placeholderTextColor={C.textMuted}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType ?? 'default'}
        autoCapitalize={autoCapitalize ?? 'sentences'}
        autoFocus={autoFocus}
        secureTextEntry={secureEntry && !show}
        returnKeyType={onSubmit ? 'go' : 'default'}
        onSubmitEditing={onSubmit}
      />
      {secureEntry && (
        <TouchableOpacity onPress={() => setShow(v => !v)} style={{ padding: 4 }}>
          <MaterialCommunityIcons name={show ? 'eye-off' : 'eye'} size={16} color={C.textMuted} />
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── 6-box OTP input ──────────────────────────────────────────────────────────

function OtpBoxes({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const C = useThemeColors();
  const a = React.useMemo(() => makeStyles(C), [C]);
  const ref = useRef<TextInput>(null);
  return (
    <TouchableOpacity style={a.otpRow} onPress={() => ref.current?.focus()} activeOpacity={1}>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={t => onChange(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        maxLength={6}
        style={a.otpHidden}
        autoFocus
      />
      {Array.from({ length: 6 }).map((_, i) => (
        <View
          key={i}
          style={[
            a.otpBox,
            value.length === i && a.otpBoxCursor,
            value.length > i  && a.otpBoxFilled,
          ]}
        >
          <Text style={a.otpChar}>{value[i] ?? ''}</Text>
        </View>
      ))}
    </TouchableOpacity>
  );
}

// ─── Back button row ──────────────────────────────────────────────────────────

function BackRow({ onPress, label = 'Back' }: { onPress: () => void; label?: string }) {
  const C = useThemeColors();
  const a = React.useMemo(() => makeStyles(C), [C]);
  return (
    <TouchableOpacity onPress={onPress} style={a.backRow} activeOpacity={0.7}>
      <MaterialCommunityIcons name="arrow-left" size={18} color={C.textMuted} />
      <Text style={a.backTxt}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export function AuthScreen() {
  const C = useThemeColors();
  const a = React.useMemo(() => makeStyles(C), [C]);

  const setProfile        = useStore(s => s.setProfile);
  const setVehicle        = useStore(s => s.setVehicle);
  const setBatteryPct     = useStore(s => s.setBatteryPct);
  const setVehicleBattery = useStore(s => s.setVehicleBattery);

  const [mode,       setMode]       = useState<Mode>('choice');
  const [step,       setStep]       = useState<1 | 2>(1);
  const [signupStep, setSignupStep] = useState<SignupStep>('email');

  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [name,     setName]     = useState('');
  const [otp,      setOtp]      = useState('');

  const [resendTimer, setResendTimer] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Step 2 — EV fleet questionnaire
  const [evStep,           setEvStep]           = useState<EvStep>('count');
  const [evCount,          setEvCount]          = useState(0);
  const [evCurrentIdx,     setEvCurrentIdx]     = useState(0);
  const [evSelections,     setEvSelections]     = useState<EvSelection[]>([]);
  const [evActiveBrand,    setEvActiveBrand]    = useState<EVBrand | null>(null);
  const [onboardingBatteries, setOnboardingBatteries] = useState<Record<number, number>>({});

  const [pendingProfile, setPendingProfile] = useState<{
    id: string; name: string; email: string;
  } | null>(null);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  function startResendTimer() {
    setResendTimer(30);
    timerRef.current = setInterval(() => {
      setResendTimer(prev => {
        if (prev <= 1) { clearInterval(timerRef.current!); timerRef.current = null; return 0; }
        return prev - 1;
      });
    }, 1000);
  }

  function goToChoice() { setMode('choice'); setError(''); }

  function pickEvBrand(b: EVBrand) { setEvActiveBrand(b); setEvStep('pick_model'); }

  function pickEvModel(m: EVModelSpec) {
    if (!evActiveBrand) return;
    const sel: EvSelection = { make: evActiveBrand.make, model: m.model, brandColor: evActiveBrand.color, spec: m };
    const updated = [...evSelections, sel];
    setEvSelections(updated);
    setEvActiveBrand(null);
    if (evCurrentIdx + 1 < evCount) {
      setEvCurrentIdx(i => i + 1);
      setEvStep('pick_brand');
    } else {
      setEvStep('summary');
    }
  }

  function goBackInEv() {
    if (evStep === 'pick_model') {
      setEvActiveBrand(null); setEvStep('pick_brand');
    } else if (evStep === 'pick_brand') {
      if (evCurrentIdx === 0) { setEvStep('count'); }
      else { setEvSelections(p => p.slice(0, -1)); setEvCurrentIdx(i => i - 1); }
    } else if (evStep === 'summary') {
      setEvSelections(p => p.slice(0, -1));
      setEvCurrentIdx(evCount - 1);
      setEvStep('pick_brand');
    }
  }

  // ── Login ─────────────────────────────────────────────────────────────────

  async function handleLogin() {
    setError('');
    if (!email.trim() || !password.trim()) { setError('Please fill in all fields'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return; }
    setLoading(true);
    try {
      const user = await signIn(email.trim(), password);
      setProfile({ id: user.id, name: user.name, email: user.email, createdAt: new Date().toISOString() });
    } catch (e: any) {
      setError(e?.message ?? 'Something went wrong. Please try again.');
    } finally { setLoading(false); }
  }

  async function handleForgotPassword() {
    setError('');
    if (!email.trim()) { setError('Please enter your email address'); return; }
    setLoading(true);
    try { await requestPasswordReset(email.trim()); setResetSent(true); }
    catch (e: any) { setError(e?.message ?? 'Could not send reset email. Please try again.'); }
    finally { setLoading(false); }
  }

  // ── Sign-up ───────────────────────────────────────────────────────────────

  async function handleSendOtp() {
    setError('');
    if (!email.trim() || !email.includes('@')) { setError('Enter a valid email address'); return; }
    setLoading(true);
    try {
      await sendEmailOtp(email.trim());
      setSignupStep('otp');
      startResendTimer();
    } catch (e: any) {
      setError(e?.message ?? 'Could not send code. Please try again.');
    } finally { setLoading(false); }
  }

  async function handleVerifyOtp() {
    setError('');
    if (otp.length !== 6) { setError('Enter the 6-digit code'); return; }
    setLoading(true);
    try {
      await verifyEmailOtp(email.trim(), otp.trim());
      setSignupStep('profile');
    } catch (e: any) {
      setError(e?.message ?? 'Invalid code. Please try again.');
    } finally { setLoading(false); }
  }

  async function handleResendOtp() {
    if (resendTimer > 0) return;
    try { await sendEmailOtp(email.trim()); startResendTimer(); }
    catch (e: any) { setError(e?.message ?? 'Could not resend code.'); }
  }

  async function handleCompleteProfile() {
    setError('');
    if (!name.trim())        { setError('Please enter your name'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return; }
    setLoading(true);
    // Guard BEFORE updateUser so the auth listener can't auto-login mid-onboarding
    setOnboardingActive(true);
    try {
      const user = await completeSignUp(password, name.trim());
      setPendingProfile({ id: user.id, name: user.name, email: user.email });
      setEvStep('count'); setEvCount(1); setEvCurrentIdx(0); setEvSelections([]); setEvActiveBrand(null);
      setStep(2);
    } catch (e: any) {
      setOnboardingActive(false);
      setError(e?.message ?? 'Something went wrong. Please try again.');
    } finally { setLoading(false); }
  }

  async function handleSaveVehicles() {
    if (!pendingProfile) return;
    setLoading(true); setError('');
    try {
      if (evSelections.length > 0) {
        await saveVehicles(pendingProfile.id, evSelections.map(ev => ({
          make: ev.make, model: ev.model, year: ev.spec.year,
          batteryCapacityKwh: ev.spec.batteryKwh, rangeKm: ev.spec.rangeKm,
          maxChargeRateKw: ev.spec.maxChargeKw, connectorTypes: ev.spec.connectors,
          efficiencyKwhPer100km: Math.round((ev.spec.batteryKwh / ev.spec.rangeKm) * 100 * 10) / 10,
        })));
        const first = evSelections[0];
        const primaryVehicle = {
          id: uuidv4(), make: first.make, model: first.model, year: first.spec.year,
          batteryCapacityKwh: first.spec.batteryKwh, rangeKm: first.spec.rangeKm,
          connectorTypes: first.spec.connectors,
          efficiencyKwhPer100km: Math.round((first.spec.batteryKwh / first.spec.rangeKm) * 100 * 10) / 10,
          maxChargeRateKw: first.spec.maxChargeKw, lastChargedAt: new Date().toISOString(),
        };
        // Persist directly with pendingProfile.id — setVehicle's internal save
        // uses the store profile which isn't set yet at this point in the flow.
        await saveVehicle(pendingProfile.id, primaryVehicle);
        setVehicle(primaryVehicle);
        setBatteryPct(onboardingBatteries[0] ?? 80);
        evSelections.forEach((ev, i) => {
          setVehicleBattery(`${ev.make}:${ev.model}`, onboardingBatteries[i] ?? 80);
        });
      }
      // Persist name to profiles table so the auth listener recognises
      // this user as fully onboarded on future sessions / token refreshes.
      await updateProfileName(pendingProfile.id, pendingProfile.name);
      setOnboardingActive(false);
      setProfile({ id: pendingProfile.id, name: pendingProfile.name, email: pendingProfile.email, createdAt: new Date().toISOString() });
    } catch (e: any) {
      setError(e?.message ?? 'Could not save vehicles. Please try again.');
    } finally { setLoading(false); }
  }

  async function handleSkipVehicles() {
    if (!pendingProfile) return;
    try {
      await updateProfileName(pendingProfile.id, pendingProfile.name);
    } catch {
      // non-fatal — proceed with login regardless
    }
    setOnboardingActive(false);
    setProfile({ id: pendingProfile.id, name: pendingProfile.name, email: pendingProfile.email, createdAt: new Date().toISOString() });
  }

  // ── Step 2: EV fleet questionnaire ──────────────────────────────────────────

  if (step === 2) {

    // ── Count screen ────────────────────────────────────────────────────────
    if (evStep === 'count') return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <View style={a.logoWrap}>
            <View style={a.logoIcon}><MaterialCommunityIcons name="car-electric" size={32} color={C.accent} /></View>
            <Text style={a.logoTitle}>Your EV Fleet</Text>
            <Text style={a.logoSub}>Let's set up your electric vehicle profile</Text>
          </View>
          <View style={a.card}>
            <Text style={a.cardTitle}>How many EVs do you own?</Text>
            <Text style={a.cardSub}>We'll add a profile for each one</Text>
            <View style={a.stepper}>
              <TouchableOpacity
                style={[a.stepperBtn, evCount <= 0 && a.stepperBtnDisabled]}
                onPress={() => setEvCount(c => Math.max(0, c - 1))}
                disabled={evCount <= 0} activeOpacity={0.75}
              >
                <MaterialCommunityIcons name="minus" size={22} color={evCount <= 0 ? C.textMuted : C.text} />
              </TouchableOpacity>
              <Text style={a.stepperVal}>{evCount}</Text>
              <TouchableOpacity
                style={[a.stepperBtn, evCount >= 10 && a.stepperBtnDisabled]}
                onPress={() => setEvCount(c => Math.min(10, c + 1))}
                disabled={evCount >= 10} activeOpacity={0.75}
              >
                <MaterialCommunityIcons name="plus" size={22} color={evCount >= 10 ? C.textMuted : C.text} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={a.primaryBtn}
              onPress={() => {
                if (evCount === 0) { handleSaveVehicles(); }
                else { setEvCurrentIdx(0); setEvStep('pick_brand'); }
              }}
              activeOpacity={0.85}
            >
              <MaterialCommunityIcons name="arrow-right" size={16} color={C.onAccent} />
              <Text style={a.primaryBtnTxt}>Next</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );

    // ── Brand picker ─────────────────────────────────────────────────────────
    if (evStep === 'pick_brand') return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <BackRow onPress={goBackInEv} label={evCurrentIdx === 0 ? 'Back' : `Vehicle ${evCurrentIdx} of ${evCount}`} />
          <View style={a.logoWrap}>
            <View style={a.logoIcon}><MaterialCommunityIcons name="car-electric" size={32} color={C.accent} /></View>
            <Text style={a.logoTitle}>Select EV Brand</Text>
            <Text style={a.logoSub}>Vehicle {evCurrentIdx + 1} of {evCount}</Text>
          </View>
          <View style={a.card}>
            <View style={a.brandGrid}>
              {MALAYSIAN_EVS.map(b => (
                <TouchableOpacity key={b.make} style={a.brandCard} onPress={() => pickEvBrand(b)} activeOpacity={0.75}>
                  <BrandLogo make={b.make} color={b.color} logoUrl={b.logoUrl} size={48} />
                  <Text style={a.brandName}>{b.make}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );

    // ── Model picker ─────────────────────────────────────────────────────────
    if (evStep === 'pick_model' && evActiveBrand) return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <BackRow onPress={goBackInEv} label={evActiveBrand.make} />
          <View style={a.logoWrap}>
            <View style={[a.logoIcon, { backgroundColor: evActiveBrand.color + '22', borderColor: evActiveBrand.color + '44' }]}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: evActiveBrand.color }}>
                {evActiveBrand.make.slice(0, 3).toUpperCase()}
              </Text>
            </View>
            <Text style={a.logoTitle}>{evActiveBrand.make}</Text>
            <Text style={a.logoSub}>Vehicle {evCurrentIdx + 1} of {evCount} · Select a model</Text>
          </View>
          <View style={a.card}>
            {evActiveBrand.models.map(mdl => (
              <TouchableOpacity key={mdl.model} style={a.modelRow} onPress={() => pickEvModel(mdl)} activeOpacity={0.75}>
                <View style={{ flex: 1 }}>
                  <Text style={a.modelName}>{mdl.model}</Text>
                  <Text style={a.modelMeta}>{mdl.batteryKwh} kWh · {mdl.rangeKm} km range · {mdl.maxChargeKw} kW max</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={16} color={C.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );

    // ── Summary ──────────────────────────────────────────────────────────────
    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <BackRow onPress={goBackInEv} />
          <View style={a.logoWrap}>
            <View style={a.logoIcon}><MaterialCommunityIcons name="car-electric" size={32} color={C.accent} /></View>
            <Text style={a.logoTitle}>Your EV Fleet</Text>
            <Text style={a.logoSub}>{evSelections.length} vehicle{evSelections.length !== 1 ? 's' : ''} selected</Text>
          </View>
          <View style={a.card}>
            <Text style={a.cardTitle}>Confirm your vehicles</Text>
            <Text style={a.cardSub}>These will be saved to your profile</Text>
            {evSelections.map((ev, i) => {
              const batt = onboardingBatteries[i] ?? 80;
              const battColor = batt > 20 ? C.accent : C.red;
              return (
                <View key={i} style={a.evCarCard}>
                  <View style={a.evCarTop}>
                    <View style={[a.brandDot, { backgroundColor: ev.brandColor + '33', borderColor: ev.brandColor + '55', width: 44, height: 44, borderRadius: 12 }]}>
                      <Text style={[a.brandInitial, { color: ev.brandColor }]}>{ev.make.slice(0, 3).toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={a.evCarName}>{ev.make} {ev.model}</Text>
                      <Text style={a.evCarMeta}>{ev.spec.batteryKwh} kWh · {ev.spec.rangeKm} km range · {ev.spec.maxChargeKw} kW</Text>
                    </View>
                    <MaterialCommunityIcons name="check-circle" size={16} color={C.accent} />
                  </View>
                  <View style={a.evBattRow}>
                    <MaterialCommunityIcons name="battery-charging" size={14} color={battColor} />
                    <Text style={a.evBattLabel}>Battery now</Text>
                    <Text style={[a.evBattPct, { color: battColor }]}>{batt}%</Text>
                  </View>
                  <Slider
                    style={{ width: '100%', height: 32 }}
                    minimumValue={1}
                    maximumValue={100}
                    step={1}
                    value={batt}
                    onValueChange={v => setOnboardingBatteries(prev => ({ ...prev, [i]: Math.round(v) }))}
                    minimumTrackTintColor={battColor}
                    maximumTrackTintColor={C.border}
                    thumbTintColor={battColor}
                  />
                </View>
              );
            })}
            {error ? <ErrorBox message={error} /> : null}
            <TouchableOpacity style={[a.primaryBtn, loading && a.btnDisabled]} onPress={handleSaveVehicles} activeOpacity={0.85} disabled={loading}>
              {loading
                ? <ActivityIndicator color={C.onAccent} size="small" />
                : <><MaterialCommunityIcons name="check-circle" size={16} color={C.onAccent} /><Text style={a.primaryBtnTxt}>Save & Enter App</Text></>
              }
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Forgot password ───────────────────────────────────────────────────────

  if (mode === 'forgot') {
    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <BackRow onPress={() => { setMode('login'); setError(''); setResetSent(false); }} label="Back to Sign In" />
          <View style={a.logoWrap}>
            <Image source={require('../../../assets/plugout-logo.png')} style={a.logoIcon} resizeMode="cover" />
            <Text style={a.logoTitle}>PlugOut</Text>
          </View>
          <View style={a.card}>
            {resetSent ? (
              <>
                <View style={a.iconCircle}>
                  <MaterialCommunityIcons name="email-check" size={28} color={C.accent} />
                </View>
                <Text style={a.cardTitle}>Check your email</Text>
                <Text style={a.cardSub}>
                  We sent a password reset link to{' '}
                  <Text style={{ color: C.text, fontWeight: '700' }}>{email}</Text>.
                </Text>
                <TouchableOpacity style={a.primaryBtn} onPress={() => { setMode('login'); setResetSent(false); setError(''); }} activeOpacity={0.85}>
                  <MaterialCommunityIcons name="arrow-left" size={16} color={C.onAccent} />
                  <Text style={a.primaryBtnTxt}>Back to Sign In</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={a.cardTitle}>Reset password</Text>
                <Text style={a.cardSub}>Enter your email and we'll send a reset link.</Text>
                <Field icon="mail" placeholder="Email address" value={email} onChange={setEmail} keyboardType="email-address" autoCapitalize="none" autoFocus onSubmit={handleForgotPassword} />
                {error ? <ErrorBox message={error} /> : null}
                <TouchableOpacity style={[a.primaryBtn, loading && a.btnDisabled]} onPress={handleForgotPassword} activeOpacity={0.85} disabled={loading}>
                  {loading
                    ? <ActivityIndicator color={C.onAccent} size="small" />
                    : <><MaterialCommunityIcons name="send" size={16} color={C.onAccent} /><Text style={a.primaryBtnTxt}>Send Reset Link</Text></>
                  }
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Login screen ──────────────────────────────────────────────────────────

  if (mode === 'login') {
    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <BackRow onPress={goToChoice} />
          <View style={a.logoWrap}>
            <Image source={require('../../../assets/plugout-logo.png')} style={a.logoIcon} resizeMode="cover" />
            <Text style={a.logoTitle}>Welcome back</Text>
            <Text style={a.logoSub}>Sign in to your account</Text>
          </View>
          <View style={a.card}>
            <Field icon="mail" placeholder="Email address" value={email} onChange={setEmail} keyboardType="email-address" autoCapitalize="none" autoFocus />
            <Field icon="lock" placeholder="Password" value={password} onChange={setPassword} secureEntry autoCapitalize="none" onSubmit={handleLogin} />
            <TouchableOpacity onPress={() => { setMode('forgot'); setError(''); setResetSent(false); }} style={a.forgotLink}>
              <Text style={a.forgotTxt}>Forgot password?</Text>
            </TouchableOpacity>
            {error ? <ErrorBox message={error} /> : null}
            <TouchableOpacity style={[a.primaryBtn, loading && a.btnDisabled]} onPress={handleLogin} activeOpacity={0.85} disabled={loading}>
              {loading
                ? <ActivityIndicator color={C.onAccent} size="small" />
                : <><MaterialCommunityIcons name="login" size={16} color={C.onAccent} /><Text style={a.primaryBtnTxt}>Sign In</Text></>
              }
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Sign-up: Email step ───────────────────────────────────────────────────

  if (mode === 'signup' && signupStep === 'email') {
    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <BackRow onPress={goToChoice} />
          <View style={a.logoWrap}>
            <Image source={require('../../../assets/plugout-logo.png')} style={a.logoIcon} resizeMode="cover" />
            <Text style={a.logoTitle}>Create account</Text>
            <Text style={a.logoSub}>Step 1 of 3 · Verify your email</Text>
          </View>
          <View style={a.card}>
            <Field icon="mail" placeholder="Email address" value={email} onChange={setEmail} keyboardType="email-address" autoCapitalize="none" autoFocus onSubmit={handleSendOtp} />
            {error ? <ErrorBox message={error} /> : null}
            <TouchableOpacity style={[a.primaryBtn, loading && a.btnDisabled]} onPress={handleSendOtp} activeOpacity={0.85} disabled={loading}>
              {loading
                ? <ActivityIndicator color={C.onAccent} size="small" />
                : <><MaterialCommunityIcons name="send" size={16} color={C.onAccent} /><Text style={a.primaryBtnTxt}>Send Code</Text></>
              }
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Sign-up: OTP step ─────────────────────────────────────────────────────

  if (mode === 'signup' && signupStep === 'otp') {
    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <BackRow onPress={() => { setSignupStep('email'); setOtp(''); setError(''); }} label="Change email" />
          <View style={a.logoWrap}>
            <Image source={require('../../../assets/plugout-logo.png')} style={a.logoIcon} resizeMode="cover" />
            <Text style={a.logoTitle}>Check your email</Text>
            <Text style={a.logoSub}>Step 2 of 3 · Enter the code we sent</Text>
          </View>
          <View style={a.card}>
            <Text style={a.sentTo}>
              Code sent to{' '}
              <Text style={{ color: C.text, fontWeight: '700' }}>{email}</Text>
            </Text>
            <OtpBoxes value={otp} onChange={setOtp} />
            {error ? <ErrorBox message={error} /> : null}
            <TouchableOpacity
              style={[a.primaryBtn, (loading || otp.length !== 6) && a.btnDisabled]}
              onPress={handleVerifyOtp}
              activeOpacity={0.85}
              disabled={loading || otp.length !== 6}
            >
              {loading
                ? <ActivityIndicator color={C.onAccent} size="small" />
                : <><MaterialCommunityIcons name="check-circle" size={16} color={C.onAccent} /><Text style={a.primaryBtnTxt}>Verify</Text></>
              }
            </TouchableOpacity>
            <TouchableOpacity onPress={handleResendOtp} disabled={resendTimer > 0} style={{ marginTop: 4 }}>
              <Text style={[a.linkTxt, resendTimer > 0 && { color: C.textMuted }]}>
                {resendTimer > 0 ? `Resend code in ${resendTimer}s` : 'Resend code'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Sign-up: Profile step ─────────────────────────────────────────────────

  if (mode === 'signup' && signupStep === 'profile') {
    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <View style={a.logoWrap}>
            <Image source={require('../../../assets/plugout-logo.png')} style={a.logoIcon} resizeMode="cover" />
            <Text style={a.logoTitle}>Almost there</Text>
            <Text style={a.logoSub}>Step 3 of 3 · Set your name and password</Text>
          </View>
          <View style={a.card}>
            <Field icon="account" placeholder="Full name" value={name} onChange={setName} autoCapitalize="words" autoFocus />
            <Field icon="lock" placeholder="Password (min. 6 characters)" value={password} onChange={setPassword} secureEntry autoCapitalize="none" onSubmit={handleCompleteProfile} />
            {error ? <ErrorBox message={error} /> : null}
            <TouchableOpacity style={[a.primaryBtn, loading && a.btnDisabled]} onPress={handleCompleteProfile} activeOpacity={0.85} disabled={loading}>
              {loading
                ? <ActivityIndicator color={C.onAccent} size="small" />
                : <><MaterialCommunityIcons name="account-check" size={16} color={C.onAccent} /><Text style={a.primaryBtnTxt}>Complete Sign Up</Text></>
              }
            </TouchableOpacity>
          </View>
          <Text style={a.footer}>Your data is stored securely and synced across all your devices.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Choice (landing) ──────────────────────────────────────────────────────

  const FEATURES = [
    { icon: 'map-marker-radius' as const,    title: 'Find Chargers',     body: 'Discover EV charging stations across Malaysia in real time.' },
    { icon: 'car-electric'     as const,    title: 'Manage Your Fleet', body: 'Track battery, range and charging sessions for all your EVs.' },
    { icon: 'account-group'    as const,    title: 'Community Forum',   body: 'Connect with Malaysian EV owners and share experiences.' },
  ];

  return (
    <View style={a.root}>
      {/* Hero section */}
      <View style={a.heroSection}>
        {/* Decorative bolt grid */}
        <View style={a.boltGrid} pointerEvents="none">
          {Array.from({ length: 12 }).map((_, i) => (
            <MaterialCommunityIcons
              key={i}
              name="lightning-bolt"
              size={i % 3 === 0 ? 48 : i % 3 === 1 ? 32 : 22}
              color={C.accent}
              style={{ opacity: 0.04 + (i % 4) * 0.02, transform: [{ rotate: `${(i * 17) % 30 - 15}deg` }] }}
            />
          ))}
        </View>

        <View style={a.heroContent}>
          <Image source={require('../../../assets/plugout-logo.png')} style={a.choiceLogoIcon} resizeMode="cover" />
          <Text style={a.choiceTitle}>PlugOut</Text>
          <Text style={a.choiceSub}>Malaysia's EV charging companion</Text>
        </View>
      </View>

      {/* Feature highlights */}
      <View style={a.featureList}>
        {FEATURES.map((f, i) => (
          <View key={i} style={a.featureRow}>
            <View style={a.featureIconWrap}>
              <MaterialCommunityIcons name={f.icon} size={20} color={C.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={a.featureTitle}>{f.title}</Text>
              <Text style={a.featureBody}>{f.body}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* CTA buttons */}
      <View style={a.choiceActions}>
        <TouchableOpacity
          style={a.primaryBtn}
          onPress={() => { setMode('signup'); setSignupStep('email'); setOtp(''); setEmail(''); setError(''); }}
          activeOpacity={0.85}
        >
          <MaterialCommunityIcons name="account-plus" size={18} color={C.onAccent} />
          <Text style={a.primaryBtnTxt}>Get Started</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={a.outlineBtn}
          onPress={() => { setMode('login'); setError(''); }}
          activeOpacity={0.85}
        >
          <MaterialCommunityIcons name="login" size={18} color={C.accent} />
          <Text style={a.outlineBtnTxt}>Sign In</Text>
        </TouchableOpacity>

        <Text style={a.footer}>Your data is stored securely and synced across all your devices.</Text>
      </View>
    </View>
  );
}

// ─── Inline error box ─────────────────────────────────────────────────────────

function ErrorBox({ message }: { message: string }) {
  const C = useThemeColors();
  const a = React.useMemo(() => makeStyles(C), [C]);
  return (
    <View style={a.errorBox}>
      <MaterialCommunityIcons name="alert-circle" size={13} color={C.red} />
      <Text style={a.errorText}>{message}</Text>
    </View>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },

    // ── Choice / landing ──────────────────────────────────────────────────
    heroSection: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      paddingTop: 60,
      paddingBottom: 24,
    },
    boltGrid: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-around',
      padding: 16,
      gap: 8,
    },
    heroContent:    { alignItems: 'center', gap: 10, zIndex: 1 },
    choiceLogoIcon: { width: 96, height: 96, borderRadius: 28, overflow: 'hidden' },
    choiceTitle:    { fontSize: 34, fontWeight: '900', color: C.text, letterSpacing: -1 },
    choiceSub:      { fontSize: 14, color: C.textMuted, textAlign: 'center' },

    featureList: {
      paddingHorizontal: 28,
      gap: 16,
      marginBottom: 24,
    },
    featureRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 14,
    },
    featureIconWrap: {
      width: 40, height: 40, borderRadius: 12,
      backgroundColor: C.accent + '18',
      borderWidth: 1, borderColor: C.accent + '30',
      alignItems: 'center', justifyContent: 'center',
    },
    featureTitle: { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 2 },
    featureBody:  { fontSize: 12, color: C.textMuted, lineHeight: 17 },

    choiceActions: { paddingHorizontal: 28, paddingBottom: 40, gap: 12 },

    // ── Shared form screens ───────────────────────────────────────────────
    scroll: { flexGrow: 1, padding: 24, gap: 24, paddingTop: 48 },

    logoWrap:  { alignItems: 'center', gap: 8 },
    logoIcon:  { width: 72, height: 72, borderRadius: 22, overflow: 'hidden' },
    logoTitle: { fontSize: 26, fontWeight: '800', color: C.text },
    logoSub:   { fontSize: 14, color: C.textMuted, textAlign: 'center' },

    card: { backgroundColor: C.card, borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: C.border },
    cardTitle: { fontSize: 20, fontWeight: '800', color: C.text },
    cardSub:   { fontSize: 13, color: C.textMuted, marginTop: -6 },

    // ── Buttons ───────────────────────────────────────────────────────────
    primaryBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      gap: 8, backgroundColor: C.accent, borderRadius: 14, height: 52, marginTop: 4,
    },
    primaryBtnTxt: { fontSize: 15, fontWeight: '700', color: C.onAccent },
    outlineBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      gap: 8, borderRadius: 14, height: 52,
      borderWidth: 1.5, borderColor: C.accent,
    },
    outlineBtnTxt: { fontSize: 15, fontWeight: '700', color: C.accent },
    btnDisabled: { opacity: 0.5 },

    // ── Inputs ────────────────────────────────────────────────────────────
    inputWrap: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: C.surface, borderRadius: 12,
      borderWidth: 1, borderColor: C.border,
      paddingHorizontal: 12, height: 48,
    },
    input: { flex: 1, fontSize: 14, color: C.text },

    // ── OTP boxes ─────────────────────────────────────────────────────────
    otpRow:       { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 4 },
    otpHidden:    { position: 'absolute', opacity: 0, width: 0, height: 0 },
    otpBox:       { flex: 1, height: 56, borderRadius: 12, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
    otpBoxCursor: { borderColor: C.accent, backgroundColor: C.accentDim },
    otpBoxFilled: { borderColor: C.accent + '80' },
    otpChar:      { fontSize: 22, fontWeight: '800', color: C.text },

    sentTo: { fontSize: 13, color: C.textMuted },

    // ── Misc ──────────────────────────────────────────────────────────────
    backRow:    { flexDirection: 'row', alignItems: 'center', gap: 6 },
    backTxt:    { fontSize: 14, color: C.textMuted },
    forgotLink: { alignSelf: 'flex-end', marginTop: -4 },
    forgotTxt:  { fontSize: 12, color: C.accent, fontWeight: '600' },
    linkTxt:    { textAlign: 'center', fontSize: 13, color: C.accent, fontWeight: '600', paddingTop: 4 },
    footer:     { fontSize: 11, color: C.textMuted, textAlign: 'center' },
    iconCircle: {
      width: 56, height: 56, borderRadius: 16,
      backgroundColor: C.accentDim, borderWidth: 1, borderColor: C.accentMuted,
      alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 4,
    },

    errorBox:  { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.red + '18', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: C.red + '30' },
    errorText: { fontSize: 12, color: C.red, flex: 1 },

    // ── Step 2 EV fleet questionnaire ─────────────────────────────────────────
    stepper:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28, paddingVertical: 12 },
    stepperBtn:        { width: 48, height: 48, borderRadius: 24, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
    stepperBtnDisabled:{ opacity: 0.35 },
    stepperVal:        { fontSize: 44, fontWeight: '900', color: C.text, minWidth: 60, textAlign: 'center' },
    brandGrid:         { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    brandCard:         { width: '29%', backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 10, alignItems: 'center', gap: 5 },
    brandDot:          { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    brandInitial:      { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
    brandName:         { fontSize: 10, fontWeight: '700', color: C.text, textAlign: 'center' },
    modelRow:          { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 12 },
    modelName:         { fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 2 },
    modelMeta:         { fontSize: 11, color: C.textMuted },
    evCarCard:  { flexDirection: 'column', gap: 4, backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 12 },
    evCarTop:   { flexDirection: 'row', alignItems: 'center', gap: 12 },
    evCarName:  { fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 2 },
    evCarMeta:  { fontSize: 11, color: C.textMuted },
    evBattRow:  { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    evBattLabel:{ fontSize: 12, color: C.textSub, flex: 1 },
    evBattPct:  { fontSize: 13, fontWeight: '700' },
  });
}
