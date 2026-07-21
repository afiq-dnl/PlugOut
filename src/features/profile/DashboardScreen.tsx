import React from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Alert,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import { C } from '../../theme/colors';

export function DashboardScreen() {
  const profile    = useStore(s => s.profile);
  const signOut    = useStore(s => s.signOut);
  const sessions   = useStore(s => s.chargingSessions);
  const vehicle    = useStore(s => s.vehicle);
  const batteryPct = useStore(s => s.batteryPct);

  const totalKwh  = sessions.reduce((acc, r) => acc + r.kwhAdded, 0);
  const totalCost = sessions.reduce((acc, r) => acc + (r.cost ?? 0), 0);
  const co2Saved  = totalKwh * 0.21;

  const initials = profile?.name
    .split(' ')
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() ?? '?';

  const joinedDate = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-MY', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  function handleSignOut() {
    Alert.alert(
      'Sign out',
      'This will clear your profile from this device. Your data is safely stored in the cloud.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
      ],
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Profile card */}
        <View style={s.profileCard}>
          <View style={s.avatar}>
            <Text style={s.avatarText}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.profileName}>{profile?.name}</Text>
            <Text style={s.profileEmail}>{profile?.email}</Text>
            <Text style={s.profileJoined}>Member since {joinedDate}</Text>
          </View>
          <TouchableOpacity style={s.signOutBtn} onPress={handleSignOut}>
            <Feather name="log-out" size={15} color={C.red} />
          </TouchableOpacity>
        </View>

        {/* Vehicle card */}
        {vehicle ? (
          <View style={s.vehicleCard}>
            <View style={s.vehicleIconBox}>
              <Feather name="battery-charging" size={18} color={C.green} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.vehicleLabel}>{vehicle.make} {vehicle.model}</Text>
              <Text style={s.vehicleSub}>{batteryPct}% · ~{Math.round(vehicle.rangeKm * batteryPct / 100)} km range</Text>
            </View>
            <View style={s.batteryBar}>
              <View style={[s.batteryFill, {
                width: `${batteryPct}%` as any,
                backgroundColor: batteryPct > 20 ? C.green : C.red,
              }]} />
            </View>
          </View>
        ) : (
          <View style={s.noVehicleCard}>
            <Feather name="battery" size={16} color={C.textMuted} />
            <Text style={s.noVehicleText}>No vehicle registered — add one via Settings</Text>
          </View>
        )}

        {/* Stats */}
        <Text style={s.sectionTitle}>Lifetime Stats</Text>
        <View style={s.statsGrid}>
          <View style={[s.statCard, { borderColor: C.green + '30', backgroundColor: C.green + '0a' }]}>
            <Feather name="zap" size={16} color={C.green} style={{ marginBottom: 8 }} />
            <Text style={s.statValue}>{sessions.length > 0 ? totalKwh.toFixed(1) : '—'}</Text>
            <Text style={s.statUnit}>kWh charged</Text>
          </View>
          <View style={[s.statCard, { borderColor: C.blue + '30', backgroundColor: C.blue + '0a' }]}>
            <Feather name="dollar-sign" size={16} color={C.blue} style={{ marginBottom: 8 }} />
            <Text style={s.statValue}>{sessions.length > 0 ? `RM ${totalCost.toFixed(2)}` : '—'}</Text>
            <Text style={s.statUnit}>total spent</Text>
          </View>
          <View style={[s.statCard, { borderColor: C.yellow + '30', backgroundColor: C.yellow + '0a' }]}>
            <Feather name="clock" size={16} color={C.yellow} style={{ marginBottom: 8 }} />
            <Text style={s.statValue}>{sessions.length > 0 ? sessions.length : '—'}</Text>
            <Text style={s.statUnit}>sessions</Text>
          </View>
          <View style={[s.statCard, { borderColor: C.textSub + '30', backgroundColor: C.textSub + '0a' }]}>
            <Feather name="wind" size={16} color={C.textSub} style={{ marginBottom: 8 }} />
            <Text style={s.statValue}>{sessions.length > 0 ? `${co2Saved.toFixed(1)} kg` : '—'}</Text>
            <Text style={s.statUnit}>CO₂ saved</Text>
          </View>
        </View>

        {/* Charging history */}
        <Text style={s.sectionTitle}>Charging History</Text>

        {sessions.length === 0 ? (
          <View style={s.emptyBox}>
            <Feather name="zap-off" size={32} color={C.textMuted} style={{ marginBottom: 12 }} />
            <Text style={s.emptyText}>No sessions yet</Text>
            <Text style={s.emptySub}>Navigate to a charger and check in to log sessions here.</Text>
          </View>
        ) : (
          sessions.map(sess => (
            <View key={sess.id} style={s.sessionCard}>
              <View style={s.sessionLeft}>
                <View style={s.sessionIcon}>
                  <Feather name="zap" size={14} color={C.green} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.sessionName} numberOfLines={1}>{sess.chargerName}</Text>
                  <Text style={s.sessionDetail}>
                    {sess.kwhAdded.toFixed(1)} kWh · {sess.connectorType} · {new Date(sess.startTime).toLocaleDateString('en-MY', { day: '2-digit', month: 'short' })}
                  </Text>
                </View>
              </View>
              <Text style={s.sessionCost}>{sess.cost ? `RM ${sess.cost.toFixed(2)}` : '—'}</Text>
            </View>
          ))
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: C.bg },
  scroll:  { flex: 1 },
  content: { padding: 16, paddingBottom: 48 },

  profileCard:  { backgroundColor: C.card, borderRadius: 16, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12, borderWidth: 1, borderColor: C.border },
  avatar:       { width: 52, height: 52, borderRadius: 26, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  avatarText:   { fontSize: 18, fontWeight: '800', color: '#fff' },
  profileName:  { fontSize: 16, fontWeight: '700', color: C.text, marginBottom: 2 },
  profileEmail: { fontSize: 12, color: C.textMuted, marginBottom: 2 },
  profileJoined:{ fontSize: 11, color: C.textMuted },
  signOutBtn:   { width: 36, height: 36, borderRadius: 10, backgroundColor: C.red + '15', borderWidth: 1, borderColor: C.red + '25', alignItems: 'center', justifyContent: 'center' },

  vehicleCard:   { backgroundColor: C.card, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24, borderWidth: 1, borderColor: C.border },
  vehicleIconBox:{ width: 38, height: 38, borderRadius: 10, backgroundColor: C.greenDim, alignItems: 'center', justifyContent: 'center' },
  vehicleLabel:  { fontSize: 14, fontWeight: '600', color: C.text, marginBottom: 2 },
  vehicleSub:    { fontSize: 11, color: C.textMuted },
  batteryBar:    { width: 60, height: 8, borderRadius: 4, backgroundColor: C.surface, overflow: 'hidden' },
  batteryFill:   { height: '100%', borderRadius: 4 },
  noVehicleCard: { backgroundColor: C.card, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 24, borderWidth: 1, borderColor: C.border },
  noVehicleText: { fontSize: 13, color: C.textMuted },

  sectionTitle: { fontSize: 11, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 12 },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 28 },
  statCard:  { width: '47%', borderRadius: 14, padding: 16, borderWidth: 1 },
  statValue: { fontSize: 20, fontWeight: '800', color: C.text, marginBottom: 3 },
  statUnit:  { fontSize: 11, color: C.textMuted },

  emptyBox:  { alignItems: 'center', paddingVertical: 48, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border },
  emptyText: { fontSize: 15, fontWeight: '700', color: C.textMuted, marginBottom: 6 },
  emptySub:  { fontSize: 12, color: C.textMuted, textAlign: 'center', paddingHorizontal: 24, lineHeight: 18 },

  sessionCard:  { backgroundColor: C.card, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, borderWidth: 1, borderColor: C.border },
  sessionLeft:  { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, marginRight: 8 },
  sessionIcon:  { width: 34, height: 34, borderRadius: 9, backgroundColor: C.greenDim, alignItems: 'center', justifyContent: 'center' },
  sessionName:  { fontSize: 13, fontWeight: '600', color: C.text, marginBottom: 2 },
  sessionDetail:{ fontSize: 11, color: C.textMuted },
  sessionCost:  { fontSize: 14, fontWeight: '700', color: C.green },
});
