import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { signIn, signUp } from '../../core/services/authService';
import { useStore } from '../../core/store';

export function AuthScreen() {
  const setProfile = useStore((s) => s.setProfile);
  const [mode,     setMode]     = useState<'login' | 'signup'>('login');
  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [showPass, setShowPass] = useState(false);

  async function handleSubmit() {
    setError('');
    if (!email.trim() || !password.trim()) { setError('Please fill in all fields'); return; }
    if (mode === 'signup' && !name.trim()) { setError('Please enter your name'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return; }

    setLoading(true);
    try {
      const user = mode === 'login'
        ? await signIn(email.trim(), password)
        : await signUp(email.trim(), password, name.trim());

      // Set profile directly so navigation happens immediately.
      // onAuthStateChange will also fire and overwrite this — that's fine.
      setProfile({ id: user.id, name: user.name, email: user.email, createdAt: new Date().toISOString() });
    } catch (e: any) {
      setError(e?.message ?? 'Something went wrong. Please try again.');
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Logo */}
        <View style={styles.logoWrap}>
          <View style={styles.logoIcon}>
            <Feather name="zap" size={32} color="#3b82f6" />
          </View>
          <Text style={styles.logoTitle}>EV Navigator</Text>
          <Text style={styles.logoSub}>Malaysia's EV companion</Text>
        </View>

        {/* Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {mode === 'login' ? 'Welcome back' : 'Create account'}
          </Text>
          <Text style={styles.cardSub}>
            {mode === 'login'
              ? 'Sign in to sync your data across devices'
              : 'Join the Malaysian EV community'}
          </Text>

          {/* Mode toggle */}
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeBtn, mode === 'login' && styles.modeBtnActive]}
              onPress={() => { setMode('login'); setError(''); }}
            >
              <Text style={[styles.modeBtnText, mode === 'login' && styles.modeBtnTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeBtn, mode === 'signup' && styles.modeBtnActive]}
              onPress={() => { setMode('signup'); setError(''); }}
            >
              <Text style={[styles.modeBtnText, mode === 'signup' && styles.modeBtnTextActive]}>
                Sign Up
              </Text>
            </TouchableOpacity>
          </View>

          {/* Name (signup only) */}
          {mode === 'signup' && (
            <View style={styles.inputWrap}>
              <Feather name="user" size={16} color="#4b4f6a" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Full name"
                placeholderTextColor="#3a3d52"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>
          )}

          {/* Email */}
          <View style={styles.inputWrap}>
            <Feather name="mail" size={16} color="#4b4f6a" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Email address"
              placeholderTextColor="#3a3d52"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Password */}
          <View style={styles.inputWrap}>
            <Feather name="lock" size={16} color="#4b4f6a" style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Password"
              placeholderTextColor="#3a3d52"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPass}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowPass((v) => !v)} style={styles.eyeBtn}>
              <Feather name={showPass ? 'eye-off' : 'eye'} size={16} color="#4b4f6a" />
            </TouchableOpacity>
          </View>

          {/* Error */}
          {error ? (
            <View style={styles.errorBox}>
              <Feather name="alert-circle" size={13} color="#ef4444" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* Submit */}
          <TouchableOpacity
            style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            activeOpacity={0.85}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color="#fff" size="small" />
              : <>
                  <Feather name={mode === 'login' ? 'log-in' : 'user-plus'} size={16} color="#fff" />
                  <Text style={styles.submitBtnText}>
                    {mode === 'login' ? 'Sign In' : 'Create Account'}
                  </Text>
                </>
            }
          </TouchableOpacity>
        </View>

        <Text style={styles.footer}>
          Your data is stored securely and synced across all your devices.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#0a0c14' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 24 },

  logoWrap:  { alignItems: 'center', gap: 8 },
  logoIcon:  { width: 72, height: 72, borderRadius: 22, backgroundColor: '#3b82f618', borderWidth: 1, borderColor: '#3b82f640', alignItems: 'center', justifyContent: 'center' },
  logoTitle: { fontSize: 26, fontWeight: '800', color: '#e8eaf0' },
  logoSub:   { fontSize: 14, color: '#4b4f6a' },

  card:     { backgroundColor: '#111827', borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: '#1e2235' },
  cardTitle:{ fontSize: 20, fontWeight: '800', color: '#e8eaf0' },
  cardSub:  { fontSize: 13, color: '#4b4f6a', marginTop: -6 },

  modeRow:          { flexDirection: 'row', backgroundColor: '#1a1d2e', borderRadius: 12, padding: 3 },
  modeBtn:          { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10 },
  modeBtnActive:    { backgroundColor: '#3b82f6' },
  modeBtnText:      { fontSize: 14, fontWeight: '600', color: '#4b4f6a' },
  modeBtnTextActive:{ color: '#fff' },

  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1d2e', borderRadius: 12, borderWidth: 1, borderColor: '#252840', paddingHorizontal: 12, height: 48 },
  inputIcon: { marginRight: 10 },
  input:     { flex: 1, fontSize: 14, color: '#e8eaf0' },
  eyeBtn:    { padding: 4 },

  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#ef444418', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: '#ef444430' },
  errorText:{ fontSize: 12, color: '#ef4444', flex: 1 },

  submitBtn:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#3b82f6', borderRadius: 12, height: 50, marginTop: 4 },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText:     { fontSize: 15, fontWeight: '700', color: '#fff' },

  footer: { fontSize: 11, color: '#3a3d52', textAlign: 'center' },
});
