import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Alert, Image, Linking,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import { C } from '../../theme/colors';
import { getCarImageUrl, getBrandColor } from '../../core/utils/carImages';

// ─── Tile definitions ─────────────────────────────────────────────────────────

const TILES = [
  { icon: 'circle' as const, label: 'Tyre Services',     sub: 'Find EV-rated tyres',   color: C.blue   },
  { icon: 'tool'   as const, label: 'Workshop',          sub: 'Nearby EV workshops',   color: C.yellow },
  { icon: 'alert-triangle' as const, label: 'SOS',       sub: 'Emergency roadside',    color: C.red    },
  { icon: 'shield' as const, label: 'Insurance',         sub: 'EV-specific plans',     color: C.green  },
  { icon: 'file-text' as const, label: 'Road Tax',       sub: 'Renew online',          color: C.textSub },
  { icon: 'zap'    as const, label: 'Charging History',  sub: 'Your sessions',         color: C.green  },
] as const;

// ─── Health gauge ─────────────────────────────────────────────────────────────

function HealthBar({ label, value, unit, color }: { label: string; value: number; unit: string; color: string }) {
  return (
    <View style={h.wrap}>
      <View style={h.top}>
        <Text style={h.label}>{label}</Text>
        <Text style={[h.val, { color }]}>{value}<Text style={h.unit}> {unit}</Text></Text>
      </View>
      <View style={h.track}>
        <View style={[h.fill, { width: `${Math.min(value, 100)}%` as any, backgroundColor: color }]} />
      </View>
    </View>
  );
}

const h = StyleSheet.create({
  wrap:  { marginBottom: 12 },
  top:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  label: { fontSize: 13, color: C.textSub },
  val:   { fontSize: 13, fontWeight: '700' },
  unit:  { fontSize: 11, fontWeight: '400', color: C.textMuted },
  track: { height: 6, backgroundColor: C.surface, borderRadius: 3, overflow: 'hidden' },
  fill:  { height: '100%', borderRadius: 3 },
});

// ─── Car image with brand-colour fallback ─────────────────────────────────────

function CarHeroImage({ make, model }: { make: string; model: string }) {
  const [failed, setFailed] = useState(false);
  const brandColor = getBrandColor(make);
  const uri = getCarImageUrl(make, model);

  if (!failed) {
    return (
      <Image
        source={{ uri }}
        style={[s.heroImg, { backgroundColor: brandColor + '22' }]}
        resizeMode="cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <View style={[s.heroImg, { backgroundColor: brandColor + '22', alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ fontSize: 13, fontWeight: '800', color: brandColor, letterSpacing: 1 }}>
        {make.slice(0, 3).toUpperCase()}
      </Text>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

interface Props { onNavigateToProfile: () => void }

export function ServiceScreen({ onNavigateToProfile }: Props) {
  const vehicle    = useStore(s => s.vehicle);
  const batteryPct = useStore(s => s.batteryPct);

  function handleTile(label: string) {
    switch (label) {
      case 'Charging History':
        onNavigateToProfile();
        break;
      case 'SOS':
        Alert.alert(
          '🚨 Emergency Roadside',
          'Choose who to contact:',
          [
            { text: 'PLUS Ronda (Highway)', onPress: () => Linking.openURL('tel:1800880000') },
            { text: 'Police / Ambulance (999)', onPress: () => Linking.openURL('tel:999') },
            { text: 'AAM Breakdown (1300228040)', onPress: () => Linking.openURL('tel:1300228040') },
            { text: 'Cancel', style: 'cancel' },
          ],
        );
        break;
      case 'Workshop':
        Linking.openURL('https://maps.google.com/?q=EV+service+centre+near+me');
        break;
      case 'Tyre Services':
        Linking.openURL('https://maps.google.com/?q=tyre+shop+near+me');
        break;
      case 'Road Tax':
        Linking.openURL('https://www.myeg.com.my/roadtax');
        break;
      case 'Insurance':
        Linking.openURL('https://www.policysteet.com.my');
        break;
      default:
        Alert.alert(label, 'Coming soon.');
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <Text style={s.header}>Service Centre</Text>
        <Text style={s.sub}>Keep your EV in top condition</Text>

        {/* Vehicle hero */}
        {vehicle ? (
          <View style={s.heroCard}>
            <View style={s.heroTop}>
              <CarHeroImage make={vehicle.make} model={vehicle.model} />
              <View style={{ flex: 1 }}>
                <Text style={s.heroMake}>{vehicle.make} {vehicle.model}</Text>
                <Text style={s.heroYear}>{vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ''}</Text>
              </View>
              <View style={s.statusPill}>
                <View style={s.statusDot} />
                <Text style={s.statusTxt}>Good</Text>
              </View>
            </View>

            <View style={s.heroDivider} />

            <View style={s.heroStats}>
              <View style={s.heroStat}>
                <Text style={s.heroStatVal}>{Math.round(batteryPct)}%</Text>
                <Text style={s.heroStatLabel}>Battery</Text>
              </View>
              <View style={s.heroStatDiv} />
              <View style={s.heroStat}>
                <Text style={s.heroStatVal}>{vehicle.batteryCapacityKwh} kWh</Text>
                <Text style={s.heroStatLabel}>Capacity</Text>
              </View>
              <View style={s.heroStatDiv} />
              <View style={s.heroStat}>
                <Text style={s.heroStatVal}>{Math.round(vehicle.rangeKm * batteryPct / 100)} km</Text>
                <Text style={s.heroStatLabel}>Est. Range</Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={s.noVehicleCard}>
            <Feather name="alert-circle" size={28} color={C.yellow} />
            <Text style={s.noVehicleTxt}>No vehicle registered. Add one in your Profile.</Text>
          </View>
        )}

        {/* Vehicle Health — only shown when a vehicle is registered */}
        {vehicle && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Vehicle Health</Text>
            <Text style={s.sectionNote}>Based on your recent charging &amp; driving data</Text>

            <View style={s.healthCard}>
              <HealthBar label="Battery Level"      value={batteryPct} unit="%"     color={C.green}  />
              <HealthBar label="Tyre Pressure (avg)" value={36}        unit="PSI"   color={C.blue}   />
              <HealthBar label="Eco Score"           value={82}        unit="/ 100" color={C.yellow} />
            </View>
          </View>
        )}

        {/* Service Tiles */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Services</Text>
          <View style={s.grid}>
            {TILES.map(t => (
              <TouchableOpacity
                key={t.label}
                style={s.tile}
                onPress={() => handleTile(t.label)}
                activeOpacity={0.7}
              >
                <View style={[s.tileIcon, { backgroundColor: t.color + '22' }]}>
                  <Feather name={t.icon} size={22} color={t.color} />
                </View>
                <Text style={s.tileLabel}>{t.label}</Text>
                <Text style={s.tileSub}>{t.sub}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Next service reminder */}
        {vehicle?.nextServiceKm && (
          <View style={s.reminderCard}>
            <Feather name="calendar" size={18} color={C.yellow} />
            <View style={{ flex: 1 }}>
              <Text style={s.reminderTitle}>Next Service Due</Text>
              <Text style={s.reminderSub}>At {vehicle.nextServiceKm.toLocaleString()} km</Text>
            </View>
            <TouchableOpacity style={s.reminderBtn} onPress={() => handleTile('Book Service')}>
              <Text style={s.reminderBtnTxt}>Book</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: C.bg },
  scroll:  { flex: 1 },
  content: { padding: 16 },

  header: { fontSize: 26, fontWeight: '800', color: C.text, marginBottom: 4 },
  sub:    { fontSize: 14, color: C.textMuted, marginBottom: 20 },

  heroCard: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 16, marginBottom: 20 },
  heroTop:  { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  heroImg: { width: 72, height: 52, borderRadius: 10, overflow: 'hidden' },
  heroMake: { fontSize: 17, fontWeight: '800', color: C.text },
  heroYear: { fontSize: 13, color: C.textMuted, marginTop: 2 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.greenDim, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  statusDot:  { width: 7, height: 7, borderRadius: 3.5, backgroundColor: C.green },
  statusTxt:  { fontSize: 12, fontWeight: '700', color: C.green },
  heroDivider:{ height: 1, backgroundColor: C.border, marginBottom: 14 },
  heroStats:  { flexDirection: 'row' },
  heroStat:   { flex: 1, alignItems: 'center' },
  heroStatVal:{ fontSize: 17, fontWeight: '800', color: C.text, marginBottom: 2 },
  heroStatLabel:{ fontSize: 11, color: C.textMuted },
  heroStatDiv:{ width: 1, backgroundColor: C.border },

  noVehicleCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 16, marginBottom: 20 },
  noVehicleTxt:  { flex: 1, fontSize: 13, color: C.textSub },

  section: { marginBottom: 20 },
  sectionTitle:  { fontSize: 16, fontWeight: '800', color: C.text, marginBottom: 4 },
  sectionNote:   { fontSize: 12, color: C.textMuted, marginBottom: 12 },

  healthCard: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 16 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '47%', backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14 },
  tileIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileLabel:{ fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 3 },
  tileSub:  { fontSize: 12, color: C.textMuted },

  reminderCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 16 },
  reminderTitle:{ fontSize: 14, fontWeight: '700', color: C.text },
  reminderSub:  { fontSize: 12, color: C.textMuted, marginTop: 2 },
  reminderBtn:  { backgroundColor: C.yellow + '22', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  reminderBtnTxt:{ fontSize: 13, fontWeight: '700', color: C.yellow },
});
