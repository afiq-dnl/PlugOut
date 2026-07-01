import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Alert,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useStore } from '../../core/store';

export function DashboardScreen() {
  const profile  = useStore((s) => s.profile);
  const signOut  = useStore((s) => s.signOut);
  const sessions = useStore((s) => s.chargingSessions);
  const vehicle  = useStore((s) => s.vehicle);
  const batteryPct = useStore((s) => s.batteryPct);

  const totalKwh  = sessions.reduce((s, r) => s + r.kwhAdded, 0);
  const totalCost = sessions.reduce((s, r) => s + (r.cost ?? 0), 0);
  const co2Saved  = totalKwh * 0.21;

  function handleSignOut() {
    Alert.alert(
      'Sign out',
      'This will clear your profile from this device. Your vehicle and session data will also be reset.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
      ]
    );
  }

  const initials = profile?.name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() ?? '?';

  const joinedDate = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-MY', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>

      {/* ── Profile card ── */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.profileName}>{profile?.name}</Text>
          <Text style={styles.profileEmail}>{profile?.email}</Text>
          <Text style={styles.profileJoined}>Member since {joinedDate}</Text>
        </View>
        <TouchableOpacity style={styles.editBtn} onPress={handleSignOut}>
          <Feather name="log-out" size={15} color="#ef4444" />
        </TouchableOpacity>
      </View>

      {/* ── Vehicle summary ── */}
      {vehicle ? (
        <View style={styles.vehicleCard}>
          <View style={styles.vehicleIconBox}>
            <Feather name="battery-charging" size={18} color="#3b82f6" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.vehicleLabel}>{vehicle.make} {vehicle.model}</Text>
            <Text style={styles.vehicleSub}>{batteryPct}% battery · ~{Math.round(vehicle.rangeKm * batteryPct / 100 * 0.85)} km range</Text>
          </View>
          <View style={[styles.batteryBar]}>
            <View style={[styles.batteryFill, {
              width: `${batteryPct}%` as any,
              backgroundColor: batteryPct > 20 ? '#22c55e' : '#ef4444',
            }]} />
          </View>
        </View>
      ) : (
        <View style={styles.noVehicleCard}>
          <Feather name="battery" size={16} color="#4b4f6a" />
          <Text style={styles.noVehicleText}>No vehicle selected — go to Vehicle tab</Text>
        </View>
      )}

      {/* ── Stats grid ── */}
      <Text style={styles.sectionTitle}>Lifetime Stats</Text>
      <View style={styles.statsGrid}>
        <View style={[styles.statCard, { borderColor: '#3b82f630', backgroundColor: '#3b82f60a' }]}>
          <Feather name="zap" size={16} color="#3b82f6" style={{ marginBottom: 8 }} />
          <Text style={styles.statValue}>{sessions.length > 0 ? totalKwh.toFixed(1) : '—'}</Text>
          <Text style={styles.statUnit}>kWh charged</Text>
        </View>
        <View style={[styles.statCard, { borderColor: '#22c55e30', backgroundColor: '#22c55e0a' }]}>
          <Feather name="dollar-sign" size={16} color="#22c55e" style={{ marginBottom: 8 }} />
          <Text style={styles.statValue}>{sessions.length > 0 ? `RM ${totalCost.toFixed(2)}` : '—'}</Text>
          <Text style={styles.statUnit}>total spent</Text>
        </View>
        <View style={[styles.statCard, { borderColor: '#f59e0b30', backgroundColor: '#f59e0b0a' }]}>
          <Feather name="clock" size={16} color="#f59e0b" style={{ marginBottom: 8 }} />
          <Text style={styles.statValue}>{sessions.length > 0 ? sessions.length : '—'}</Text>
          <Text style={styles.statUnit}>sessions</Text>
        </View>
        <View style={[styles.statCard, { borderColor: '#14b8a630', backgroundColor: '#14b8a60a' }]}>
          <Feather name="wind" size={16} color="#14b8a6" style={{ marginBottom: 8 }} />
          <Text style={styles.statValue}>{sessions.length > 0 ? `${co2Saved.toFixed(1)} kg` : '—'}</Text>
          <Text style={styles.statUnit}>CO₂ saved</Text>
        </View>
      </View>

      {/* ── Charging history ── */}
      <Text style={styles.sectionTitle}>Charging History</Text>

      {sessions.length === 0 ? (
        <View style={styles.emptyBox}>
          <Feather name="zap-off" size={32} color="#252840" style={{ marginBottom: 12 }} />
          <Text style={styles.emptyText}>No sessions yet</Text>
          <Text style={styles.emptySubText}>Navigate to a charger and check in to log sessions here.</Text>
        </View>
      ) : (
        sessions.map((s) => (
          <View key={s.id} style={styles.sessionCard}>
            <View style={styles.sessionLeft}>
              <View style={styles.sessionIcon}>
                <Feather name="zap" size={14} color="#3b82f6" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.sessionName} numberOfLines={1}>{s.chargerName}</Text>
                <Text style={styles.sessionDetail}>
                  {s.kwhAdded.toFixed(1)} kWh · {s.connectorType} · {new Date(s.startTime).toLocaleDateString('en-MY', { day: '2-digit', month: 'short' })}
                </Text>
              </View>
            </View>
            <Text style={styles.sessionCost}>{s.cost ? `RM ${s.cost.toFixed(2)}` : '—'}</Text>
          </View>
        ))
      )}

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#0f1117' },
  content: { padding: 16, paddingBottom: 48 },

  profileCard: {
    backgroundColor: '#1a1d2e', borderRadius: 16, padding: 18,
    flexDirection: 'row', alignItems: 'center', gap: 14,
    marginBottom: 12, borderWidth: 1, borderColor: '#1e2235',
  },
  avatar: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '800', color: '#fff' },
  profileName: { fontSize: 16, fontWeight: '700', color: '#e8eaf0', marginBottom: 2 },
  profileEmail: { fontSize: 12, color: '#8b8fa8', marginBottom: 2 },
  profileJoined: { fontSize: 11, color: '#4b4f6a' },
  editBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: '#ef444415', borderWidth: 1, borderColor: '#ef444425',
    alignItems: 'center', justifyContent: 'center',
  },

  vehicleCard: {
    backgroundColor: '#1a1d2e', borderRadius: 14, padding: 14,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginBottom: 24, borderWidth: 1, borderColor: '#1e2235',
  },
  vehicleIconBox: {
    width: 38, height: 38, borderRadius: 10,
    backgroundColor: '#3b82f618', alignItems: 'center', justifyContent: 'center',
  },
  vehicleLabel: { fontSize: 14, fontWeight: '600', color: '#e8eaf0', marginBottom: 2 },
  vehicleSub: { fontSize: 11, color: '#8b8fa8' },
  batteryBar: {
    width: 60, height: 8, borderRadius: 4,
    backgroundColor: '#252840', overflow: 'hidden',
  },
  batteryFill: { height: '100%', borderRadius: 4 },
  noVehicleCard: {
    backgroundColor: '#1a1d2e', borderRadius: 14, padding: 14,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginBottom: 24, borderWidth: 1, borderColor: '#1e2235',
  },
  noVehicleText: { fontSize: 13, color: '#4b4f6a' },

  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: '#4b4f6a',
    textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 12,
  },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 28 },
  statCard: {
    width: '47%', borderRadius: 14, padding: 16, borderWidth: 1,
  },
  statValue: { fontSize: 20, fontWeight: '800', color: '#e8eaf0', marginBottom: 3 },
  statUnit: { fontSize: 11, color: '#8b8fa8' },

  emptyBox: {
    alignItems: 'center', paddingVertical: 48,
    backgroundColor: '#1a1d2e', borderRadius: 16,
    borderWidth: 1, borderColor: '#1e2235',
  },
  emptyText: { fontSize: 15, fontWeight: '700', color: '#4b4f6a', marginBottom: 6 },
  emptySubText: { fontSize: 12, color: '#4b4f6a', textAlign: 'center', paddingHorizontal: 24, lineHeight: 18 },

  sessionCard: {
    backgroundColor: '#1a1d2e', borderRadius: 12, padding: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 8, borderWidth: 1, borderColor: '#1e2235',
  },
  sessionLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, marginRight: 8 },
  sessionIcon: {
    width: 34, height: 34, borderRadius: 9,
    backgroundColor: '#3b82f618', alignItems: 'center', justifyContent: 'center',
  },
  sessionName: { fontSize: 13, fontWeight: '600', color: '#e8eaf0', marginBottom: 2 },
  sessionDetail: { fontSize: 11, color: '#8b8fa8' },
  sessionCost: { fontSize: 14, fontWeight: '700', color: '#22c55e' },
});
