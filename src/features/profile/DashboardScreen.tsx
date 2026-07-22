import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Alert, Modal, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import { C } from '../../theme/colors';
import { ConnectorType, EVVehicle } from '../../core/types';
import { uuidv4 } from '../../core/utils';

// ─── Vehicle setup modal ──────────────────────────────────────────────────────

const CONNECTOR_OPTIONS: ConnectorType[] = ['CCS', 'Type2', 'CHAdeMO'];

function VehicleModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const setVehicle    = useStore(s => s.setVehicle);
  const setBatteryPct = useStore(s => s.setBatteryPct);
  const profile       = useStore(s => s.profile);

  const [make,       setMake]       = useState('');
  const [model,      setModel]      = useState('');
  const [year,       setYear]       = useState(String(new Date().getFullYear()));
  const [color,      setColor]      = useState('');
  const [batteryKwh, setBatteryKwh] = useState('');
  const [batteryPct, setBatteryPctLocal] = useState('80');
  const [connectors, setConnectors] = useState<ConnectorType[]>(['CCS']);
  const [saving,     setSaving]     = useState(false);

  function toggleConnector(c: ConnectorType) {
    setConnectors(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]);
  }

  async function handleSave() {
    if (!make.trim() || !model.trim()) {
      Alert.alert('Required', 'Please enter vehicle make and model.');
      return;
    }
    setSaving(true);
    try {
      const id  = uuidv4();
      const kwh = parseFloat(batteryKwh) || 60;
      const pct = Math.min(100, Math.max(0, parseFloat(batteryPct) || 80));
      const vehicle: EVVehicle = {
        id,
        make:                   make.trim(),
        model:                  model.trim(),
        year:                   parseInt(year, 10) || new Date().getFullYear(),
        color:                  color.trim() || undefined,
        batteryCapacityKwh:     kwh,
        rangeKm:                Math.round(kwh * 6),
        efficiencyKwhPer100km:  Math.round(10000 / 6) / 100,
        maxChargeRateKw:        50,
        connectorTypes:         connectors.length > 0 ? connectors : ['CCS'],
        lastChargedAt:          new Date().toISOString(),
      };
      setVehicle(vehicle);
      setBatteryPct(pct);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={m.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          {/* Header */}
          <View style={m.header}>
            <Text style={m.title}>Add Vehicle</Text>
            <TouchableOpacity onPress={onClose} style={m.closeBtn}>
              <Feather name="x" size={20} color={C.text} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={m.content} keyboardShouldPersistTaps="handled">
            <Field icon="truck"           placeholder="Make (e.g. BYD)"        value={make}       onChange={setMake} autoFocus />
            <Field icon="truck"           placeholder="Model (e.g. Atto 3)"     value={model}      onChange={setModel} />

            <View style={m.row}>
              <View style={{ flex: 1 }}>
                <Field icon="calendar"    placeholder="Year"                    value={year}       onChange={setYear} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Field icon="droplet"     placeholder="Color (optional)"        value={color}      onChange={setColor} />
              </View>
            </View>

            <Field icon="battery-charging" placeholder="Battery capacity (kWh, e.g. 60)" value={batteryKwh} onChange={setBatteryKwh} keyboardType="number-pad" />
            <Field icon="percent"          placeholder="Current battery % (e.g. 80)"      value={batteryPct} onChange={setBatteryPctLocal} keyboardType="number-pad" />

            <Text style={m.fieldLabel}>Connector Type(s)</Text>
            <View style={m.chips}>
              {CONNECTOR_OPTIONS.map(c => (
                <TouchableOpacity
                  key={c}
                  style={[m.chip, connectors.includes(c) && m.chipActive]}
                  onPress={() => toggleConnector(c)}
                >
                  <Text style={[m.chipTxt, connectors.includes(c) && m.chipTxtActive]}>{c}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity style={m.saveBtn} onPress={handleSave} disabled={saving} activeOpacity={0.85}>
              {saving
                ? <ActivityIndicator color="#fff" size="small" />
                : <>
                    <Feather name="check-circle" size={16} color="#fff" />
                    <Text style={m.saveBtnTxt}>Save Vehicle</Text>
                  </>
              }
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({
  icon, placeholder, value, onChange, keyboardType, autoFocus,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  keyboardType?: 'default' | 'number-pad';
  autoFocus?: boolean;
}) {
  return (
    <View style={m.inputWrap}>
      <Feather name={icon} size={15} color={C.textMuted} style={{ marginRight: 9 }} />
      <TextInput
        style={m.input}
        placeholder={placeholder}
        placeholderTextColor={C.textMuted}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType ?? 'default'}
        autoCapitalize="none"
        autoFocus={autoFocus}
      />
    </View>
  );
}

const m = StyleSheet.create({
  root:       { flex: 1, backgroundColor: C.bg },
  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: C.border },
  title:      { fontSize: 18, fontWeight: '800', color: C.text },
  closeBtn:   { width: 34, height: 34, borderRadius: 10, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  content:    { padding: 20, gap: 12 },
  row:        { flexDirection: 'row', gap: 10 },
  inputWrap:  { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, height: 48 },
  input:      { flex: 1, fontSize: 14, color: C.text },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: C.textSub },
  chips:      { flexDirection: 'row', gap: 8 },
  chip:       { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  chipActive: { backgroundColor: C.green, borderColor: C.green },
  chipTxt:    { fontSize: 13, fontWeight: '600', color: C.textSub },
  chipTxtActive: { color: '#fff' },
  saveBtn:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.green, borderRadius: 12, height: 50, marginTop: 8 },
  saveBtnTxt: { fontSize: 15, fontWeight: '700', color: '#fff' },
});

// ─── Main screen ──────────────────────────────────────────────────────────────

export function DashboardScreen() {
  const profile    = useStore(s => s.profile);
  const signOut    = useStore(s => s.signOut);
  const sessions   = useStore(s => s.chargingSessions);
  const vehicle    = useStore(s => s.vehicle);
  const batteryPct = useStore(s => s.batteryPct);

  const [vehicleModalVisible, setVehicleModalVisible] = useState(false);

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
            <TouchableOpacity style={s.editVehicleBtn} onPress={() => setVehicleModalVisible(true)}>
              <Feather name="edit-2" size={14} color={C.textMuted} />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={s.noVehicleCard} onPress={() => setVehicleModalVisible(true)} activeOpacity={0.75}>
            <Feather name="plus-circle" size={18} color={C.green} />
            <Text style={s.noVehicleText}>Add your vehicle</Text>
            <Feather name="chevron-right" size={16} color={C.textMuted} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>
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

      <VehicleModal visible={vehicleModalVisible} onClose={() => setVehicleModalVisible(false)} />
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

  vehicleCard:    { backgroundColor: C.card, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24, borderWidth: 1, borderColor: C.border },
  vehicleIconBox: { width: 38, height: 38, borderRadius: 10, backgroundColor: C.greenDim, alignItems: 'center', justifyContent: 'center' },
  vehicleLabel:   { fontSize: 14, fontWeight: '600', color: C.text, marginBottom: 2 },
  vehicleSub:     { fontSize: 11, color: C.textMuted },
  batteryBar:     { width: 60, height: 8, borderRadius: 4, backgroundColor: C.surface, overflow: 'hidden' },
  batteryFill:    { height: '100%', borderRadius: 4 },
  editVehicleBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },

  noVehicleCard: { backgroundColor: C.card, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 24, borderWidth: 1, borderColor: C.greenMuted },
  noVehicleText: { fontSize: 14, fontWeight: '600', color: C.text },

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
