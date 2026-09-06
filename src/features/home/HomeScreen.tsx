import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Image, Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { calcSmartRange } from '../../core/services/drivingTelemetry';
import { haversineKm } from '../../core/utils';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { getCarImageUrl, getBrandColor } from '../../core/utils/carImages';
import { T, FontFamily } from '../../theme/typography';
import { S, R } from '../../theme/spacing';
import { Skeleton } from '../../components/ui';
import type { ColorSet } from '../../theme/themes';

export type AppTab = 'Home' | 'Navigation' | 'Community' | 'Profile';

interface Props { onNavigate: (tab: AppTab) => void }

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function CarImage({ make, model, style }: { make: string; model: string; style: any }) {
  const [failed, setFailed] = useState(false);
  const brandColor = getBrandColor(make);
  const uri = getCarImageUrl(make, model);
  return (
    <View style={[style, { overflow: 'hidden', backgroundColor: brandColor + '22' }]}>
      {!failed ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 18, fontFamily: FontFamily.poppinsBold, color: brandColor, letterSpacing: 2 }}>
            {make.slice(0, 3).toUpperCase()}
          </Text>
        </View>
      )}
    </View>
  );
}

export function HomeScreen({ onNavigate }: Props) {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);

  const profile           = useStore(st => st.profile);
  const vehicle           = useStore(st => st.vehicle);
  const batteryPct        = useStore(st => st.batteryPct);
  const vehicleBatteries  = useStore(st => st.vehicleBatteries);
  const driverProfile     = useStore(st => st.driverProfile);
  const nearbyChargers       = useStore(st => st.nearbyChargers);
  const userLocation         = useStore(st => st.userLocation);
  const setPendingNavTarget  = useStore(st => st.setPendingNavTarget);
  const setPendingNavFocus   = useStore(st => st.setPendingNavFocus);

  const effectiveBatteryPct = vehicle
    ? (vehicleBatteries[vehicle.make + ':' + vehicle.model] ?? batteryPct)
    : batteryPct;

  const firstName = profile?.name?.split(' ')[0] ?? 'there';

  const estRangeKm = vehicle
    ? driverProfile.tripsRecorded > 0
      ? calcSmartRange(effectiveBatteryPct, vehicle.rangeKm, driverProfile)
      : Math.round(vehicle.rangeKm * effectiveBatteryPct / 100)
    : 0;
  const isSmartRange = vehicle !== null && driverProfile.tripsRecorded > 0;

  function handleFindCharger() {
    if (nearbyChargers.length > 0 && userLocation) {
      const sorted = [...nearbyChargers].sort((a, b) =>
        haversineKm(userLocation, a.coordinates) - haversineKm(userLocation, b.coordinates)
      );
      setPendingNavTarget({ label: sorted[0].name, coordinates: sorted[0].coordinates });
    }
    onNavigate('Navigation');
  }

  function handlePlanRoute() {
    setPendingNavFocus(true);
    onNavigate('Navigation');
  }

  const QUICK: { label: string; icon: string; color: string; onPress: () => void }[] = [
    { label: 'Find Charger', icon: 'lightning-bolt',    color: C.accentFg,  onPress: handleFindCharger },
    { label: 'Plan Route',   icon: 'navigation-variant',color: C.blue,    onPress: handlePlanRoute },
    { label: 'Emergency',    icon: 'alert-circle',      color: C.red,     onPress: () => Alert.alert('Emergency', 'Police: 999\nFire / Ambulance: 994\nPLUS Hotline: 1-800-88-0000', [{ text: 'Call 999', onPress: () => Linking.openURL('tel:999') }, { text: 'Close', style: 'cancel' }]) },
    { label: 'Find Service', icon: 'tools',             color: C.yellow,  onPress: () => onNavigate('Navigation') },
  ];

  return (
    <SafeAreaView style={s.safe} edges={['top', 'left', 'right']}>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={s.greeting}>{getGreeting()},</Text>
            <Text style={s.name}>{firstName}</Text>
          </View>
          <TouchableOpacity style={s.bell}>
            <MaterialCommunityIcons name="bell-outline" size={20} color={C.text} />
          </TouchableOpacity>
        </View>

        {/* Vehicle Card */}
        {vehicle ? (
          <View style={s.vehicleCard}>
            <View style={s.vehicleHero}>
              <CarImage make={vehicle.make} model={vehicle.model} style={StyleSheet.absoluteFill} />
              <View style={s.heroOverlay}>
                <Text style={s.vehicleName} numberOfLines={1}>
                  {vehicle.color ? `${vehicle.color} ` : ''}{vehicle.make} {vehicle.model}
                </Text>
                <Text style={s.vehicleYear}>{vehicle.year}</Text>
              </View>
            </View>

            <View style={s.vehicleBody}>
              <View style={s.battRow}>
                <Text style={s.battLbl}>Battery</Text>
                <Text style={s.batteryBig}>{effectiveBatteryPct}%</Text>
              </View>
              <View style={s.bar}>
                <View style={[s.barFill, {
                  width: `${effectiveBatteryPct}%` as any,
                  backgroundColor: effectiveBatteryPct > 20 ? C.accentFg : C.red,
                }]} />
              </View>
              <View style={s.rangeRow}>
                <Text style={s.rangeLabel}>{isSmartRange ? 'Smart range' : 'Est. range'}</Text>
                <Text style={s.rangeKm}>{estRangeKm} km</Text>
              </View>
            </View>

            <View style={s.vehicleFooter}>
              {[
                { label: 'Last charged',  icon: 'lightning-bolt' as const, color: C.accentFg,    val: vehicle.lastChargedAt  ? new Date(vehicle.lastChargedAt).toLocaleDateString('en-MY', { day: 'numeric', month: 'short' }) : '—' },
                { label: 'Last serviced', icon: 'wrench'         as const, color: C.textMuted, val: vehicle.lastServicedAt ? new Date(vehicle.lastServicedAt).toLocaleDateString('en-MY', { day: 'numeric', month: 'short' }) : '—' },
                { label: 'Next service',  icon: 'calendar-check' as const, color: C.textMuted, val: vehicle.nextServiceKm  ? `${vehicle.nextServiceKm.toLocaleString()} km` : '—' },
              ].map(item => (
                <View key={item.label} style={s.vehicleStat}>
                  <View style={s.statLabelRow}>
                    <MaterialCommunityIcons name={item.icon} size={10} color={item.color} />
                    <Text style={s.statLabel}>{item.label}</Text>
                  </View>
                  <Text style={s.statVal}>{item.val}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <TouchableOpacity style={s.noVehicle} onPress={() => onNavigate('Profile')}>
            <MaterialCommunityIcons name="car-electric" size={20} color={C.textMuted} />
            <View style={{ flex: 1 }}>
              <Text style={s.noVehicleTitle}>Set up your vehicle</Text>
              <Text style={s.noVehicleSub}>Tap to add your EV details</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={16} color={C.textMuted} />
          </TouchableOpacity>
        )}

        {/* Quick Actions */}
        <View style={s.quickRow}>
          {QUICK.map(a => (
            <TouchableOpacity key={a.label} style={s.quickItem} onPress={a.onPress} activeOpacity={0.75}>
              <View style={[s.quickIcon, { backgroundColor: a.color + '1A', borderColor: a.color + '40' }]}>
                <MaterialCommunityIcons name={a.icon as any} size={22} color={a.color} />
              </View>
              <Text style={s.quickLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    safe:    { flex: 1, backgroundColor: C.bg },
    scroll:  { flex: 1 },
    content: { paddingHorizontal: S.lg, paddingTop: S.sm, paddingBottom: S['4xl'] },

    header:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: S.xl },
    greeting: { ...T.bodyMd, color: C.textSub },
    name:     { ...T.displaySm, color: C.text },
    bell:     { width: 40, height: 40, borderRadius: R.xl, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },

    vehicleCard:  { backgroundColor: C.card, borderRadius: R.xl, marginBottom: S.lg, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
    vehicleHero:  { height: 140, position: 'relative', overflow: 'hidden', backgroundColor: C.surface },
    heroOverlay:  { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', padding: S.md, paddingTop: S['3xl'], backgroundColor: 'rgba(10,10,10,0.5)' },
    vehicleName:  { ...T.titleSm, color: '#FFFFFF' },
    vehicleYear:  { ...T.caption, color: 'rgba(255,255,255,0.72)' },

    vehicleBody:  { padding: S.md },
    battRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: S.sm },
    battLbl:      { ...T.caption, color: C.textMuted },
    batteryBig:   { ...T.displayMd, color: C.text },
    bar:          { height: 8, borderRadius: R.sm, backgroundColor: C.border, overflow: 'hidden', marginBottom: S.md },
    barFill:      { height: '100%', borderRadius: R.sm },
    rangeRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    rangeLabel:   { ...T.caption, color: C.textMuted },
    rangeKm:      { ...T.titleLg, color: C.text },

    vehicleFooter: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.border, paddingVertical: S.md, paddingHorizontal: S.md },
    vehicleStat:   { flex: 1 },
    statLabelRow:  { flexDirection: 'row', alignItems: 'center', gap: S.xs, marginBottom: S.xs },
    statLabel:     { ...T.caption, color: C.textMuted },
    statVal:       { ...T.bodySm, fontFamily: FontFamily.poppinsMedium, color: C.text },

    noVehicle:      { backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.lg, borderWidth: 1, borderColor: C.border },
    noVehicleTitle: { ...T.titleSm, color: C.textSub },
    noVehicleSub:   { ...T.caption, color: C.textMuted },

    quickRow:  { flexDirection: 'row', justifyContent: 'space-between', marginBottom: S.lg },
    quickItem: { alignItems: 'center', flex: 1 },
    quickIcon: { width: 56, height: 56, borderRadius: R.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: S.sm },
    quickLabel:{ ...T.caption, color: C.textSub, textAlign: 'center' },

    section:     { marginBottom: S.lg },
    sectionRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: S.md },
    sectionTitle:{ ...T.titleSm, color: C.text },
    viewAllRow:  { flexDirection: 'row', alignItems: 'center', gap: 2 },
    viewAll:     { ...T.label, color: C.accentFg },

  });
}
