import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { signIn, signUp } from '../../core/services/authService';
import { useStore } from '../../core/store';
import { ConnectorType, EVVehicle } from '../../core/types';
import { C } from '../../theme/colors';

// ─── Vehicle step types ───────────────────────────────────────────────────────

const CONNECTOR_OPTIONS: ConnectorType[] = ['CCS', 'Type2', 'CHAdeMO'];

function makeVehicle(userId: string, fields: {
  make: string; model: string; year: string; color: string;
  batteryKwh: string; connectors: ConnectorType[]; batteryPct: string;
}): EVVehicle {
  const id = `vehicle_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const kwh = parseFloat(fields.batteryKwh) || 60;
  const pct = Math.min(100, Math.max(0, parseFloat(fields.batteryPct) || 80));
  const yr  = parseInt(fields.year, 10) || new Date().getFullYear();
  return {
    id,
    make:                    fields.make.trim() || 'Unknown',
    model:                   fields.model.trim() || 'EV',
    year:                    yr,
    color:                   fields.color.trim() || undefined,
    batteryCapacityKwh:      kwh,
    rangeKm:                 Math.round(kwh * 6),         // ~6 km/kWh default
    efficiencyKwhPer100km:   Math.round(10000 / 6) / 100, // ~16.7 kWh/100km
    maxChargeRateKw:         50,
    connectorTypes:          fields.connectors.length > 0 ? fields.connectors : ['CCS'],
    lastChargedAt:           new Date().toISOString(),
  };
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export function AuthScreen() {
  const setProfile    = useStore(s => s.setProfile);
  const setVehicle    = useStore(s => s.setVehicle);
  const setBatteryPct = useStore(s => s.setBatteryPct);

  const [mode,     setMode]     = useState<'login' | 'signup'>('login');
  const [step,     setStep]     = useState<1 | 2>(1);
  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [showPass, setShowPass] = useState(false);

  // Step 2 vehicle fields
  const [vMake,       setVMake]       = useState('');
  const [vModel,      setVModel]      = useState('');
  const [vYear,       setVYear]       = useState(String(new Date().getFullYear()));
  const [vColor,      setVColor]      = useState('');
  const [vBatteryKwh, setVBatteryKwh] = useState('');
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
        // Hold profile — show vehicle setup step first
        setPendingProfile({ id: user.id, name: user.name, email: user.email });
        setStep(2);
      } else {
        // Login: navigate straight to app
        setProfile({ id: user.id, name: user.name, email: user.email, createdAt: new Date().toISOString() });
      }
    } catch (e: any) {
      setError(e?.message ?? 'Something went wrong. Please try again.');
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
    if (!pendingProfile) return;
    const vehicle = makeVehicle(pendingProfile.id, {
      make: vMake, model: vModel, year: vYear, color: vColor,
      batteryKwh: vBatteryKwh, connectors: vConnectors, batteryPct: vBatteryPct,
    });
    const pct = Math.min(100, Math.max(0, parseFloat(vBatteryPct) || 80));
    finishOnboarding({ vehicle, pct });
  }

  function handleSkipVehicle() {
    finishOnboarding();
  }

  // ── Step 2 UI ─────────────────────────────────────────────────────────────

  if (step === 2) {
    return (
      <KeyboardAvoidingView style={a.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
          <View style={a.logoWrap}>
            <View style={a.logoIcon}>
              <Feather name="zap" size={32} color={C.green} />
            </View>
            <Text style={a.logoTitle}>Your EV</Text>
            <Text style={a.logoSub}>Tell us about your vehicle for better route planning</Text>
          </View>

          <View style={a.card}>
            <Text style={a.cardTitle}>Vehicle Setup</Text>
            <Text style={a.cardSub}>Step 2 of 2 — you can update this later in Profile</Text>

            <Field icon="truck"  placeholder="Make (e.g. BYD)" value={vMake} onChange={setVMake} />
            <Field icon="truck" placeholder="Model (e.g. Atto 3)" value={vModel} onChange={setVModel} />

            <View style={a.row}>
              <View style={{ flex: 1 }}>
                <Field icon="calendar" placeholder="Year" value={vYear} onChange={setVYear} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Field icon="droplet" placeholder="Color (optional)" value={vColor} onChange={setVColor} />
              </View>
            </View>

            <Field
              icon="battery-charging"
              placeholder="Battery capacity (kWh, e.g. 60)"
              value={vBatteryKwh}
              onChange={setVBatteryKwh}
              keyboardType="number-pad"
            />

            <Field
              icon="percent"
              placeholder="Current battery level % (e.g. 80)"
              value={vBatteryPct}
              onChange={setVBatteryPct}
              keyboardType="number-pad"
            />

            {/* Connector type chips */}
            <Text style={a.fieldLabel}>Connector Type(s)</Text>
            <View style={a.chips}>
              {CONNECTOR_OPTIONS.map(c => (
                <TouchableOpacity
                  key={c}
                  style={[a.chip, vConnectors.includes(c) && a.chipActive]}
                  onPress={() => toggleConnector(c)}
                >
                  <Text style={[a.chipTxt, vConnectors.includes(c) && a.chipTxtActive]}>{c}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity style={a.submitBtn} onPress={handleVehicleSubmit} activeOpacity={0.85}>
              <Feather name="check-circle" size={16} color="#fff" />
              <Text style={a.submitBtnText}>Save & Continue</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleSkipVehicle}>
              <Text style={a.skipTxt}>Skip for now</Text>
            </TouchableOpacity>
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
            <Feather name="zap" size={32} color={C.green} />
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
            <Field icon="user" placeholder="Full name" value={name} onChange={setName} autoCapitalize="words" />
          )}

          <Field icon="mail" placeholder="Email address" value={email} onChange={setEmail} keyboardType="email-address" autoCapitalize="none" autoFocus />

          {/* Password row — manual to handle show/hide */}
          <View style={a.inputWrap}>
            <Feather name="lock" size={16} color={C.textMuted} style={{ marginRight: 10 }} />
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
              <Feather name={showPass ? 'eye-off' : 'eye'} size={16} color={C.textMuted} />
            </TouchableOpacity>
          </View>

          {error ? (
            <View style={a.errorBox}>
              <Feather name="alert-circle" size={13} color={C.red} />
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
              ? <ActivityIndicator color="#fff" size="small" />
              : <>
                  <Feather name={mode === 'login' ? 'log-in' : 'user-plus'} size={16} color="#fff" />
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

// ─── Small reusable field ─────────────────────────────────────────────────────

function Field({
  icon, placeholder, value, onChange, keyboardType, autoCapitalize, autoFocus,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  keyboardType?: 'default' | 'email-address' | 'number-pad';
  autoCapitalize?: 'none' | 'words' | 'sentences';
  autoFocus?: boolean;
}) {
  return (
    <View style={a.inputWrap}>
      <Feather name={icon} size={16} color={C.textMuted} style={{ marginRight: 10 }} />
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

const a = StyleSheet.create({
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
  modeBtnTextActive:{ color: '#fff' },

  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, height: 48 },
  input:     { flex: 1, fontSize: 14, color: C.text },

  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.red + '18', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: C.red + '30' },
  errorText:{ fontSize: 12, color: C.red, flex: 1 },

  submitBtn:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.green, borderRadius: 12, height: 50, marginTop: 4 },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText:     { fontSize: 15, fontWeight: '700', color: '#fff' },

  footer: { fontSize: 11, color: C.textMuted, textAlign: 'center' },

  // Step 2
  row:       { flexDirection: 'row', gap: 10 },
  fieldLabel:{ fontSize: 12, fontWeight: '600', color: C.textSub, marginBottom: -6 },
  chips:     { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip:      { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  chipActive:{ backgroundColor: C.green, borderColor: C.green },
  chipTxt:   { fontSize: 13, fontWeight: '600', color: C.textSub },
  chipTxtActive: { color: '#fff' },
  skipTxt:   { textAlign: 'center', fontSize: 13, color: C.textMuted, paddingTop: 4 },
});
