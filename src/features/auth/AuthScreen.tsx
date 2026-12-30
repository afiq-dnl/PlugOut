import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Image, ImageBackground } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Slider from '@react-native-community/slider';
import {
  signIn, requestPasswordReset,
  sendEmailOtp, verifyEmailOtp, completeSignUp, saveVehicles, updateProfileName,
} from '../../core/services/authService';
import { saveVehicle } from '../../core/services/userService';
import { useStore, setOnboardingActive } from '../../core/store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { uuidv4 } from '../../core/utils';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { MALAYSIAN_EVS, EVBrand, EVModelSpec } from '../../core/data/malaysianEVs';
import { BrandLogo } from '../../components/BrandLogo';
import { Btn, CircleBtn, Field, H1, H3, List, Note, Page, Row, Sub, TextLink, TopBar, cardBg } from '../../components/ui/kit';
import { DARK } from '../../theme/themes';
import { T, FontFamily } from '../../theme/typography';

type EvStep    = 'count' | 'pick_brand' | 'pick_model' | 'summary';
type SignupStep = 'email' | 'otp' | 'profile';
type Mode      = 'choice' | 'login' | 'signup' | 'forgot';

interface EvSelection {
  make: string; model: string; brandColor: string; logoUrl?: string; spec: EVModelSpec;
}

/** How far through sign-up you are. */
function Steps({ done }: { done: number }) {
  const C = useThemeColors();
  return (
    <View style={s.steps} accessibilityLabel={`Step ${done} of 3`} accessible>
      {[1, 2, 3].map(i => (
        <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= done ? C.accentFg : (C === DARK ? '#2C2E2C' : '#E3E5E1') }} />
      ))}
    </View>
  );
}

function OtpBoxes({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const C = useThemeColors();
  const ref = useRef<TextInput>(null);
  return (
    <TouchableOpacity style={s.otpRow} onPress={() => ref.current?.focus()} activeOpacity={1} accessible={false}>
      {Array.from({ length: 6 }).map((_, i) => (
        <View key={i} style={[s.otpBox, { backgroundColor: cardBg(C), borderColor: Math.min(value.length, 5) === i ? C.accentFg : cardBg(C) }]}>
          <Text style={[T.displaySm, { color: C.text }]}>{value[i] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={t => onChange(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        accessibilityLabel="6-digit code"
        maxLength={6}
        caretHidden
        style={s.otpHidden}
        autoFocus
      />
    </TouchableOpacity>
  );
}

// The brands most often seen on Malaysian roads come first; the full list is right below.
const POPULAR = ['BYD', 'Tesla', 'Proton', 'BMW', 'Hyundai', 'Volvo'];

export function AuthScreen() {
  const C = useThemeColors();

  const setProfile        = useStore(s => s.setProfile);
  const setTermsAccepted  = useStore(s => s.setTermsAccepted);
  const setVehicle        = useStore(s => s.setVehicle);
  const setBatteryPct     = useStore(s => s.setBatteryPct);
  const setVehicleBattery = useStore(s => s.setVehicleBattery);
  const insets            = useSafeAreaInsets();

  const [mode,       setMode]       = useState<Mode>('choice');
  const [step,       setStep]       = useState<1 | 2>(1);
  const [signupStep, setSignupStep] = useState<SignupStep>('email');

  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [name,     setName]     = useState('');
  const [otp,      setOtp]      = useState('');

  const [resendTimer, setResendTimer] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resendingRef = useRef(false);

  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [brandQuery, setBrandQuery] = useState('');
  const passwordRef = useRef<TextInput>(null);

  // Step 2 — EV fleet questionnaire
  const [evStep,           setEvStep]           = useState<EvStep>('count');
  const [evCount,          setEvCount]          = useState(1);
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

  function pickEvBrand(b: EVBrand) { setEvActiveBrand(b); setBrandQuery(''); setEvStep('pick_model'); }

  function pickEvModel(m: EVModelSpec) {
    if (!evActiveBrand) return;
    const sel: EvSelection = { make: evActiveBrand.make, model: m.model, brandColor: evActiveBrand.color, logoUrl: evActiveBrand.logoUrl, spec: m };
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
      if (user.termsAcceptedAt) setTermsAccepted(user.termsAcceptedAt);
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
    if (resendingRef.current) return;
    resendingRef.current = true;
    try { await sendEmailOtp(email.trim()); startResendTimer(); }
    catch (e: any) { setError(e?.message ?? 'Could not resend code.'); }
    finally { resendingRef.current = false; }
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
      setProfile({ id: pendingProfile.id, name: pendingProfile.name, email: pendingProfile.email, createdAt: new Date().toISOString() });
    } catch (e: any) {
      setError(e?.message ?? 'Could not save vehicles. Please try again.');
    } finally {
      setOnboardingActive(false);
      setLoading(false);
    }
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

  // ── Step 2: your cars ───────────────────────────────────────────────────────

  if (step === 2) {
    if (evStep === 'count') return (
      <Page key="count" footer={<>
        <Btn label="Next" loading={loading} onPress={() => { setError(''); setEvCurrentIdx(0); setEvStep('pick_brand'); }} />
        <TextLink label="I don't have one yet" style={{ alignItems: 'center' }} disabled={loading} onPress={() => { setEvSelections([]); handleSkipVehicles(); }} />
      </>}>
        <H1 style={{ marginTop: 54 }}>How many electric cars do you have?</H1>
        <Sub lead style={s.lead}>We'll only show chargers that fit them.</Sub>
        <View style={s.counter}>
          <CircleBtn icon="minus" label="One less" size={60} disabled={evCount <= 1} onPress={() => setEvCount(c => Math.max(1, c - 1))} />
          <Text style={[s.countNum, { color: C.text }]} accessibilityLabel={`${evCount} ${evCount === 1 ? 'car' : 'cars'}`}>{evCount}</Text>
          <CircleBtn icon="plus" label="One more" size={60} disabled={evCount >= 10} onPress={() => setEvCount(c => Math.min(10, c + 1))} />
        </View>
      </Page>
    );

    if (evStep === 'pick_brand') {
      const q = brandQuery.trim().toLowerCase();
      const brands = MALAYSIAN_EVS.filter(b => b.make.toLowerCase().includes(q)).sort((x, y) => x.make.localeCompare(y.make));
      const popular = POPULAR.map(m => MALAYSIAN_EVS.find(b => b.make === m)).filter((b): b is EVBrand => !!b);
      return (
        <Page key={`brand${evCurrentIdx}`} onBack={goBackInEv}>
          <TopBar onBack={goBackInEv} right={evCount > 1 ? <Sub>Car {evCurrentIdx + 1} of {evCount}</Sub> : undefined} />
          <H1>What do you drive?</H1>
          <View style={{ marginTop: 18 }}>
            <Field label="Search brands" value={brandQuery} onChange={setBrandQuery} placeholder="BYD, Tesla, Proton" autoCorrect={false} />
          </View>
          {!q && (
            <View style={s.tiles}>
              {popular.map(b => (
                <TouchableOpacity key={b.make} onPress={() => pickEvBrand(b)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={b.make}
                  style={[s.tile, { backgroundColor: cardBg(C) }]}>
                  <BrandLogo make={b.make} color={b.color} logoUrl={b.logoUrl} size={42} />
                  <H3>{b.make}</H3>
                </TouchableOpacity>
              ))}
            </View>
          )}
          {!q && <H3 style={{ marginTop: 26, marginBottom: 4 }}>All brands</H3>}
          {brands.length === 0
            ? <Sub style={{ marginTop: 20 }}>No brand called "{brandQuery.trim()}". You can add another car later in My car.</Sub>
            : <List>{brands.map(b => <Row key={b.make} title={b.make} sub={`${b.models.length} ${b.models.length === 1 ? 'model' : 'models'}`} chevron onPress={() => pickEvBrand(b)} />)}</List>}
        </Page>
      );
    }

    if (evStep === 'pick_model' && evActiveBrand) return (
      <Page key="model" onBack={goBackInEv}>
        <TopBar onBack={goBackInEv} right={evCount > 1 ? <Sub>Car {evCurrentIdx + 1} of {evCount}</Sub> : undefined} />
        <H1 style={{ marginBottom: 18 }}>Which {evActiveBrand.make}?</H1>
        <View style={{ gap: 10 }}>
          {evActiveBrand.models.map(m => (
            <TouchableOpacity key={m.model} onPress={() => pickEvModel(m)} activeOpacity={0.75} accessibilityRole="button" style={[s.model, { backgroundColor: cardBg(C) }]}>
              <View style={{ flex: 1 }}>
                <H3>{m.model}</H3>
                <Sub>{m.rangeKm} km range, charges at up to {m.maxChargeKw} kW</Sub>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </Page>
    );

    return (
      <Page key="battery" onBack={loading ? undefined : goBackInEv} footer={<>
        {error ? <Note text={error} style={{ marginTop: 0 }} /> : null}
        <Btn label="Start using PlugOut" loading={loading} onPress={handleSaveVehicles} />
      </>}>
        <TopBar onBack={loading ? undefined : goBackInEv} />
        <H1>How much battery {evSelections.length > 1 ? 'do they' : 'does it'} have now?</H1>
        <Sub lead style={s.lead}>A rough number is fine. You can change it any time.</Sub>
        {evSelections.map((ev, i) => {
          const batt = onboardingBatteries[i] ?? 80;
          const color = batt > 20 ? C.accentFg : C.red;
          return (
            <View key={i} style={{ marginTop: 30 }}>
              <H3>{ev.make} {ev.model}</H3>
              <Text style={[evSelections.length > 1 ? T.displayLg : s.battNum, { color: C.text }]}>{batt}%</Text>
              <Sub>About {Math.round(ev.spec.rangeKm * batt / 100)} km of driving</Sub>
              <Slider
                style={{ width: '100%', height: 44, marginTop: 8 }}
                minimumValue={1} maximumValue={100} step={1} value={batt}
                accessibilityLabel={`Battery of ${ev.make} ${ev.model}`}
                onValueChange={v => setOnboardingBatteries(prev => ({ ...prev, [i]: Math.round(v) }))}
                minimumTrackTintColor={color} maximumTrackTintColor={C.border} thumbTintColor={color}
              />
            </View>
          );
        })}
      </Page>
    );
  }

  // ── Forgot password ───────────────────────────────────────────────────────

  if (mode === 'forgot') {
    const back = () => { setMode('login'); setError(''); setResetSent(false); };
    return (
      <Page key="forgot" onBack={back} footer={resetSent
        ? <Btn label="Back to sign in" onPress={back} />
        : <Btn label="Send reset link" loading={loading} onPress={handleForgotPassword} />}>
        <TopBar onBack={back} />
        <H1>{resetSent ? 'Check your email' : 'Forgot your password?'}</H1>
        <Sub lead style={s.lead}>
          {resetSent ? `We sent a link to ${email.trim()}. Open it on this phone to set a new password.` : "Enter your email and we'll send you a link to set a new one."}
        </Sub>
        {!resetSent && <View style={s.fields}>
          <Field label="Email" value={email} onChange={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} autoFocus returnKeyType="send" onSubmitEditing={handleForgotPassword} />
        </View>}
        {error ? <Note text={error} /> : null}
      </Page>
    );
  }

  // ── Sign in ───────────────────────────────────────────────────────────────

  if (mode === 'login') return (
    <Page key="login" onBack={goToChoice} footer={<Btn label="Sign in" loading={loading} onPress={handleLogin} />}>
      <TopBar onBack={goToChoice} />
      <H1>Welcome back</H1>
      <View style={s.fields}>
        <Field label="Email" value={email} onChange={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} autoFocus returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} />
        <Field label="Password" value={password} onChange={setPassword} secure inputRef={passwordRef} autoCapitalize="none" autoComplete="current-password" autoCorrect={false} returnKeyType="go" onSubmitEditing={handleLogin} />
      </View>
      {error ? <Note text={error} /> : null}
      <TextLink label="Forgot your password?" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => { setMode('forgot'); setError(''); setResetSent(false); }} />
    </Page>
  );

  // ── Sign up ───────────────────────────────────────────────────────────────

  if (mode === 'signup' && signupStep === 'email') return (
    <Page key="email" onBack={goToChoice} footer={<Btn label="Send me a code" loading={loading} onPress={handleSendOtp} />}>
      <TopBar onBack={goToChoice} />
      <Steps done={1} />
      <H1>What's your email?</H1>
      <Sub lead style={s.lead}>We'll send a 6-digit code to check it's you.</Sub>
      <View style={s.fields}>
        <Field label="Email" value={email} onChange={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} autoFocus returnKeyType="send" onSubmitEditing={handleSendOtp} />
      </View>
      {error ? <Note text={error} /> : null}
    </Page>
  );

  if (mode === 'signup' && signupStep === 'otp') {
    const back = () => { setSignupStep('email'); setOtp(''); setError(''); };
    return (
      <Page key="otp" onBack={back} footer={<Btn label="Continue" loading={loading} disabled={otp.length !== 6} onPress={handleVerifyOtp} />}>
        <TopBar onBack={back} />
        <Steps done={2} />
        <H1>Enter the code</H1>
        <Sub lead style={s.lead}>Sent to {email.trim()}. Check your spam folder if you can't see it.</Sub>
        <OtpBoxes value={otp} onChange={setOtp} />
        {error ? <Note text={error} /> : null}
        <TextLink label={resendTimer > 0 ? `Send it again in ${resendTimer}s` : 'Send it again'} disabled={resendTimer > 0} style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={handleResendOtp} />
      </Page>
    );
  }

  if (mode === 'signup' && signupStep === 'profile') return (
    <Page key="profile" footer={<Btn label="Create my account" loading={loading} onPress={handleCompleteProfile} />}>
      <View style={{ height: 62 }} />
      <Steps done={3} />
      <H1>Nearly done</H1>
      <Sub lead style={s.lead}>Other drivers see your name and car when you post.</Sub>
      <View style={s.fields}>
        <Field label="Name" value={name} onChange={setName} autoCapitalize="words" autoComplete="name" autoFocus returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} />
        <Field label="Password (6 characters or more)" value={password} onChange={setPassword} secure inputRef={passwordRef} autoCapitalize="none" autoComplete="new-password" autoCorrect={false} returnKeyType="go" onSubmitEditing={handleCompleteProfile} />
      </View>
      {error ? <Note text={error} /> : null}
    </Page>
  );

  // ── Welcome ───────────────────────────────────────────────────────────────
  // Always dark: the text sits on a night photograph in both themes.

  return (
    <ImageBackground source={require('../../../assets/photos/night.jpg')} style={{ flex: 1, backgroundColor: '#0D0E0D' }} resizeMode="cover">
      <StatusBar style="light" />
      <LinearGradient colors={['rgba(13,14,13,0.35)', 'rgba(13,14,13,0.1)', 'rgba(13,14,13,0.9)', '#0D0E0D']} locations={[0, 0.32, 0.68, 1]} style={StyleSheet.absoluteFill} />
      <View style={[s.welcome, { paddingTop: insets.top + 14, paddingBottom: Math.max(insets.bottom, 16) + 6 }]}>
        <View style={s.brand}>
          <Image source={require('../../../assets/plugout-logo.png')} style={s.brandIcon} accessibilityIgnoresInvertColors />
          <Text style={[T.titleLg, { color: '#FFFFFF' }]}>PlugOut</Text>
        </View>
        <View>
          <Text accessibilityRole="header" style={[T.displayLg, { color: '#FFFFFF', fontSize: 36, lineHeight: 43 }]}>Life begins when you PlugOut.</Text>
          <Text style={[T.bodyLg, { color: '#D0D2CE', marginTop: 10, marginBottom: 24 }]}>Find a charger that fits the car you drive.</Text>
          <Btn label="Create an account" onPress={() => { setMode('signup'); setSignupStep('email'); setError(''); setOtp(''); }} />
          <TouchableOpacity style={s.signin} onPress={() => { setMode('login'); setError(''); }} accessibilityRole="button" accessibilityLabel="Sign in">
            <Text style={[T.bodyLg, { color: '#D0D2CE' }]}>Already have one? <Text style={{ color: '#FFFFFF', fontFamily: FontFamily.interSemiBold }}>Sign in</Text></Text>
          </TouchableOpacity>
        </View>
      </View>
    </ImageBackground>
  );
}

const s = StyleSheet.create({
  steps:     { flexDirection: 'row', gap: 6, marginBottom: 24 },
  lead:      { marginTop: 8 },
  fields:    { marginTop: 24, gap: 12 },
  otpRow:    { flexDirection: 'row', gap: 8, marginTop: 26 },
  otpBox:    { flex: 1, height: 64, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  otpHidden: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.02, color: 'transparent' },
  counter:   { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 200 },
  countNum:  { fontFamily: FontFamily.poppinsSemiBold, fontSize: 112, lineHeight: 134, fontVariant: ['tabular-nums'] },
  battNum:   { fontFamily: FontFamily.poppinsSemiBold, fontSize: 84, lineHeight: 104, letterSpacing: -2, fontVariant: ['tabular-nums'] },
  tiles:     { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  tile:      { width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, minHeight: 70 },
  model:     { flexDirection: 'row', alignItems: 'center', borderRadius: 18, padding: 16, minHeight: 78 },
  welcome:   { flex: 1, justifyContent: 'space-between', paddingHorizontal: 20 },
  brand:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandIcon: { width: 38, height: 38, borderRadius: 10 },
  signin:    { minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
});
