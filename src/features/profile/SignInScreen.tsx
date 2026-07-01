import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput,
  TouchableOpacity, KeyboardAvoidingView,
  Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useStore } from '../../core/store';

export function SignInScreen() {
  const setProfile = useStore((s) => s.setProfile);

  const [name, setName]   = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});

  function validate() {
    const e: typeof errors = {};
    if (!name.trim())  e.name  = 'Name is required';
    if (!email.trim()) e.email = 'Email is required';
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = 'Enter a valid email';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleCreate() {
    if (!validate()) return;
    setSaving(true);
    await setProfile({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      createdAt: new Date().toISOString(),
    });
    setSaving(false);
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Logo / header */}
        <View style={styles.hero}>
          <View style={styles.logoBox}>
            <Feather name="zap" size={32} color="#3b82f6" />
          </View>
          <Text style={styles.appName}>EV Navigator</Text>
          <Text style={styles.tagline}>Malaysia's smart EV companion</Text>
        </View>

        {/* Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Create your profile</Text>
          <Text style={styles.cardSubtitle}>Your data is stored locally on this device only.</Text>

          <View style={styles.field}>
            <Text style={styles.label}>Full name</Text>
            <View style={[styles.inputRow, errors.name && styles.inputError]}>
              <Feather name="user" size={15} color="#8b8fa8" />
              <TextInput
                style={styles.input}
                placeholder="e.g. Ahmad Afiq"
                placeholderTextColor="#4b4f6a"
                value={name}
                onChangeText={(t) => { setName(t); setErrors((e) => ({ ...e, name: undefined })); }}
                autoCapitalize="words"
                returnKeyType="next"
              />
            </View>
            {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Email address</Text>
            <View style={[styles.inputRow, errors.email && styles.inputError]}>
              <Feather name="mail" size={15} color="#8b8fa8" />
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor="#4b4f6a"
                value={email}
                onChangeText={(t) => { setEmail(t); setErrors((e) => ({ ...e, email: undefined })); }}
                keyboardType="email-address"
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={handleCreate}
              />
            </View>
            {errors.email && <Text style={styles.errorText}>{errors.email}</Text>}
          </View>

          <TouchableOpacity style={styles.btn} onPress={handleCreate} disabled={saving}>
            {saving
              ? <ActivityIndicator color="#fff" />
              : <>
                  <Feather name="arrow-right" size={16} color="#fff" />
                  <Text style={styles.btnText}>Get Started</Text>
                </>
            }
          </TouchableOpacity>

          <Text style={styles.disclaimer}>
            No account or internet connection required. Your profile is saved on-device.
          </Text>
        </View>

        {/* Features preview */}
        {[
          { icon: 'map-pin',         text: '293+ EV chargers across Malaysia' },
          { icon: 'battery-charging',text: 'Smart battery & range analysis' },
          { icon: 'navigation',      text: 'Route planning with charging stops' },
        ].map((f) => (
          <View key={f.icon} style={styles.featureRow}>
            <View style={styles.featureIcon}>
              <Feather name={f.icon as any} size={15} color="#3b82f6" />
            </View>
            <Text style={styles.featureText}>{f.text}</Text>
          </View>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f1117' },
  scroll: { padding: 24, paddingTop: 80, paddingBottom: 48 },

  hero: { alignItems: 'center', marginBottom: 36 },
  logoBox: {
    width: 72, height: 72, borderRadius: 20,
    backgroundColor: '#3b82f618', borderWidth: 1, borderColor: '#3b82f630',
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  appName: { fontSize: 26, fontWeight: '800', color: '#e8eaf0', marginBottom: 6 },
  tagline: { fontSize: 14, color: '#8b8fa8' },

  card: {
    backgroundColor: '#1a1d2e', borderRadius: 20,
    padding: 24, marginBottom: 32,
    borderWidth: 1, borderColor: '#1e2235',
  },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#e8eaf0', marginBottom: 6 },
  cardSubtitle: { fontSize: 12, color: '#8b8fa8', marginBottom: 24 },

  field: { marginBottom: 18 },
  label: { fontSize: 12, fontWeight: '600', color: '#8b8fa8', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.6 },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#252840', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 13,
    borderWidth: 1, borderColor: '#252840',
  },
  inputError: { borderColor: '#ef4444' },
  input: { flex: 1, color: '#e8eaf0', fontSize: 15 },
  errorText: { fontSize: 11, color: '#ef4444', marginTop: 5 },

  btn: {
    backgroundColor: '#3b82f6', borderRadius: 14,
    paddingVertical: 16, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4,
  },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  disclaimer: { fontSize: 11, color: '#4b4f6a', textAlign: 'center', marginTop: 14, lineHeight: 16 },

  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  featureIcon: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: '#3b82f618', alignItems: 'center', justifyContent: 'center',
  },
  featureText: { fontSize: 14, color: '#8b8fa8', flex: 1 },
});
