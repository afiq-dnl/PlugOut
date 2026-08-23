import React, { useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, ActivityIndicator, TextInput, Keyboard,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { searchPlaces, GeoResult } from '../../core/services/geocodingService';
import { DEFAULT_REGION } from '../../core/constants';
import { haversineKm } from '../../core/utils';
import { CONFIG } from '../../core/config';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import type { ColorSet } from '../../theme/themes';

// ─── Charger network pricing (RM/kWh, Malaysia 2025) ─────────────────────────
const NETWORKS = [
  { name: 'TNB Charge',  acRate: 0.45, dcRate: 0.50, color: '#3b82f6' },
  { name: 'ChargEV',     acRate: 0.50, dcRate: 0.55, color: '#22c55e' },
  { name: 'JomCharge',   acRate: 0.52, dcRate: 0.57, color: '#f59e0b' },
  { name: 'PlusGo',      acRate: 0.50, dcRate: 0.55, color: '#a78bfa' },
  { name: 'Petron EV',   acRate: 0.50, dcRate: 0.55, color: '#ef4444' },
];

const PETROL_PRICE_PER_L     = CONFIG.PRICING.PETROL_RM_PER_LITRE;
const AVG_PETROL_L_PER_100KM = CONFIG.PRICING.PETROL_L_PER_100KM;

// ─── Overpass API — nearby amenities ─────────────────────────────────────────
interface POI { id: number; name: string; type: string; dist?: number }

const AMENITY_ICONS: Record<string, string> = {
  restaurant: 'coffee', cafe: 'coffee', fast_food: 'coffee',
  food_court: 'coffee', mall: 'shopping-bag', supermarket: 'shopping-bag',
  pharmacy: 'plus-circle', convenience: 'shopping-bag', hotel: 'home',
};

async function fetchNearbyAmenities(lat: number, lng: number): Promise<POI[]> {
  const query = `
    [out:json][timeout:10];
    (
      node["amenity"~"restaurant|cafe|fast_food|food_court|pharmacy"](around:600,${lat},${lng});
      node["shop"~"mall|supermarket|convenience"](around:600,${lat},${lng});
    );
    out body 12;
  `;
  const res = await fetch(CONFIG.API.OVERPASS, { method: 'POST', body: query });
  const json = await res.json();
  return (json.elements ?? [])
    .filter((e: any) => e.tags?.name)
    .map((e: any) => ({
      id: e.id,
      name: e.tags.name,
      type: e.tags.amenity ?? e.tags.shop ?? 'place',
    }))
    .slice(0, 10);
}

// ─── Preset Malaysian charger locations for "While You Charge" ───────────────
const PRESET_CHARGER_LOCATIONS = [
  { name: 'R&R Seremban (PLUS)',    lat: 2.7253,  lng: 101.9381 },
  { name: 'R&R Tapah (PLUS)',       lat: 4.1938,  lng: 101.2703 },
  { name: 'R&R Ayer Keroh',         lat: 2.2869,  lng: 102.2758 },
  { name: 'KLCC Basement',          lat: 3.1578,  lng: 101.7123 },
  { name: 'Mid Valley Megamall',    lat: 3.1179,  lng: 101.6773 },
  { name: 'Sunway Pyramid',         lat: 3.0729,  lng: 101.6066 },
  { name: 'IOI City Mall Putrajaya',lat: 2.9647,  lng: 101.7222 },
  { name: 'Paradigm Mall PJ',       lat: 3.1068,  lng: 101.6355 },
  { name: 'Gurney Plaza Penang',    lat: 5.4364,  lng: 100.3085 },
  { name: 'KSL Mall JB',           lat: 1.4854,  lng: 103.7618 },
];

export function TripPlannerScreen() {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);

  const vehicle      = useStore((st) => st.vehicle);
  const batteryPct   = useStore((st) => st.batteryPct);
  const userLocation = useStore((st) => st.userLocation);

  // ── Cost calculator state ──
  const [destText,    setDestText]    = useState('');
  const [destResults, setDestResults] = useState<GeoResult[]>([]);
  const [destLoading, setDestLoading] = useState(false);
  const [destination, setDestination] = useState<GeoResult | null>(null);
  const [chargeType,  setChargeType]  = useState<'ac' | 'dc'>('dc');
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Amenities state ──
  const [selCharger,  setSelCharger]  = useState<typeof PRESET_CHARGER_LOCATIONS[0] | null>(null);
  const [amenities,   setAmenities]   = useState<POI[]>([]);
  const [amenLoading, setAmenLoading] = useState(false);
  const [amenError,   setAmenError]   = useState(false);

  // ── Derived cost calc ──
  const origin = userLocation ?? { latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude };
  const distKm = destination
    ? haversineKm(origin, destination.coordinates) * 1.25
    : 0;

  // Energy consumed by the trip — what it costs to "fuel" this distance electrically.
  // Uses vehicle efficiency if available, otherwise a typical Malaysian EV average.
  const EFF_FALLBACK = 15; // kWh/100km average when no vehicle is set
  const kwhNeeded = distKm > 0
    ? (distKm / 100) * (vehicle?.efficiencyKwhPer100km ?? EFF_FALLBACK)
    : 0;

  const petrolCost = (distKm / 100) * AVG_PETROL_L_PER_100KM * PETROL_PRICE_PER_L;

  function handleDestSearch(text: string) {
    setDestText(text);
    setDestination(null);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (!text.trim()) { setDestResults([]); return; }
    searchTimeout.current = setTimeout(async () => {
      setDestLoading(true);
      try { setDestResults(await searchPlaces(text)); }
      finally { setDestLoading(false); }
    }, 500);
  }

  function handleSelectDest(r: GeoResult) {
    setDestination(r);
    setDestText(r.label);
    setDestResults([]);
    Keyboard.dismiss();
  }

  async function handleSelectChargerLocation(loc: typeof PRESET_CHARGER_LOCATIONS[0]) {
    setSelCharger(loc);
    setAmenities([]);
    setAmenError(false);
    setAmenLoading(true);
    try {
      const pois = await fetchNearbyAmenities(loc.lat, loc.lng);
      setAmenities(pois);
      if (pois.length === 0) setAmenError(true);
    } catch {
      setAmenError(true);
    } finally {
      setAmenLoading(false);
    }
  }

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">

      {/* ══ SECTION 1: COST CALCULATOR ══ */}
      <View style={s.sectionHeader}>
        <View style={s.sectionIconBox}>
          <MaterialCommunityIcons name="currency-sign" size={15} color={C.blue} />
        </View>
        <Text style={s.sectionTitle}>Charging Cost Calculator</Text>
      </View>

      {/* Vehicle info */}
      {vehicle ? (
        <View style={s.vehicleRow}>
          <MaterialCommunityIcons name="battery-charging" size={14} color={C.blue} />
          <Text style={s.vehicleText}>{vehicle.make} {vehicle.model} · {batteryPct}% battery</Text>
        </View>
      ) : (
        <View style={s.warnRow}>
          <MaterialCommunityIcons name="alert-circle" size={14} color={C.yellow} />
          <Text style={s.warnText}>No vehicle set — showing estimate using 15 kWh/100km average. Add your vehicle in Profile for accurate results.</Text>
        </View>
      )}

      {/* Destination search */}
      <View style={s.searchBox}>
        <MaterialCommunityIcons name="map-marker" size={14} color={C.textMuted} />
        <TextInput
          style={s.searchInput}
          placeholder="Where are you going?"
          placeholderTextColor={C.textSub}
          value={destText}
          onChangeText={handleDestSearch}
        />
        {destLoading && <ActivityIndicator size="small" color={C.blue} />}
        {destText.length > 0 && !destLoading && (
          <TouchableOpacity onPress={() => { setDestText(''); setDestination(null); setDestResults([]); }}>
            <MaterialCommunityIcons name="close" size={14} color={C.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {destResults.length > 0 && (
        <View style={s.dropdown}>
          {destResults.map((r, i) => (
            <TouchableOpacity
              key={i}
              style={[s.dropdownItem, i < destResults.length - 1 && s.dropdownDivider]}
              onPress={() => handleSelectDest(r)}
            >
              <MaterialCommunityIcons name="map-marker" size={13} color={C.blue} />
              <Text style={s.dropdownText} numberOfLines={1}>{r.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Charge type toggle */}
      <View style={s.toggleRow}>
        <Text style={s.toggleLabel}>Charger type</Text>
        <View style={s.toggle}>
          <TouchableOpacity
            style={[s.toggleBtn, chargeType === 'dc' && s.toggleBtnActive]}
            onPress={() => setChargeType('dc')}
          >
            <MaterialCommunityIcons name="lightning-bolt" size={12} color={chargeType === 'dc' ? '#fff' : C.textMuted} />
            <Text style={[s.toggleBtnText, chargeType === 'dc' && s.toggleBtnTextActive]}>DC Fast</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.toggleBtn, chargeType === 'ac' && s.toggleBtnActive]}
            onPress={() => setChargeType('ac')}
          >
            <MaterialCommunityIcons name="battery-charging" size={12} color={chargeType === 'ac' ? '#fff' : C.textMuted} />
            <Text style={[s.toggleBtnText, chargeType === 'ac' && s.toggleBtnTextActive]}>AC</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Results */}
      {destination && (
        <>
          {/* Trip summary */}
          <View style={s.tripSummary}>
            <View style={s.tripStat}>
              <Text style={s.tripStatVal}>{Math.round(distKm)} km</Text>
              <Text style={s.tripStatLabel}>Est. distance</Text>
            </View>
            <View style={s.tripDivider} />
            <View style={s.tripStat}>
              <Text style={s.tripStatVal}>{kwhNeeded > 0 ? kwhNeeded.toFixed(1) : '—'}</Text>
              <Text style={s.tripStatLabel}>kWh needed</Text>
            </View>
            <View style={s.tripDivider} />
            <View style={s.tripStat}>
              <Text style={[s.tripStatVal, { color: C.yellow }]}>RM {petrolCost.toFixed(2)}</Text>
              <Text style={s.tripStatLabel}>Petrol equiv.</Text>
            </View>
          </View>

          {/* Network cost comparison */}
          <Text style={s.subLabel}>Cost by network</Text>
          {NETWORKS.map((n) => {
            const rate = chargeType === 'dc' ? n.dcRate : n.acRate;
            const cost = kwhNeeded * rate;
            const saving = petrolCost - cost;
            return (
              <View key={n.name} style={s.networkRow}>
                <View style={[s.networkDot, { backgroundColor: n.color }]} />
                <Text style={s.networkName}>{n.name}</Text>
                <Text style={s.networkRate}>RM {rate.toFixed(2)}/kWh</Text>
                <View style={s.networkCostCol}>
                  <Text style={s.networkCost}>RM {cost.toFixed(2)}</Text>
                  {saving > 0 && (
                    <Text style={s.networkSaving}>save RM {saving.toFixed(2)}</Text>
                  )}
                </View>
              </View>
            );
          })}

          <View style={s.petrolNote}>
            <MaterialCommunityIcons name="information" size={12} color={C.textSub} />
            <Text style={s.petrolNoteText}>
              Petrol estimate: {AVG_PETROL_L_PER_100KM}L/100km at RON95 RM{PETROL_PRICE_PER_L.toFixed(2)}/L · Network rates are estimates — verify in each network's app
            </Text>
          </View>
        </>
      )}

      {!destination && (
        <View style={s.emptyHint}>
          <MaterialCommunityIcons name="magnify" size={28} color={C.textMuted} style={{ marginBottom: 10 }} />
          <Text style={s.emptyHintText}>Enter a destination to see cost comparison</Text>
        </View>
      )}

      <View style={s.divider} />

      {/* ══ SECTION 2: WHILE YOU CHARGE ══ */}
      <View style={s.sectionHeader}>
        <View style={s.sectionIconBox}>
          <MaterialCommunityIcons name="coffee" size={15} color={C.blue} />
        </View>
        <Text style={s.sectionTitle}>While You Charge</Text>
      </View>
      <Text style={s.sectionDesc}>Pick a charging location to see what's nearby</Text>

      {/* Charger location list */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chargerScroll}>
        {PRESET_CHARGER_LOCATIONS.map((loc) => (
          <TouchableOpacity
            key={loc.name}
            style={[s.chargerChip, selCharger?.name === loc.name && s.chargerChipActive]}
            onPress={() => handleSelectChargerLocation(loc)}
          >
            <MaterialCommunityIcons name="lightning-bolt" size={11} color={selCharger?.name === loc.name ? '#fff' : C.textMuted} />
            <Text style={[s.chargerChipText, selCharger?.name === loc.name && s.chargerChipTextActive]}>
              {loc.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Amenities */}
      {amenLoading && (
        <View style={s.centred}>
          <ActivityIndicator color={C.blue} />
          <Text style={s.loadingText}>Finding nearby places…</Text>
        </View>
      )}

      {!amenLoading && selCharger && amenities.length > 0 && (
        <>
          <Text style={s.subLabel}>Nearby · {selCharger.name}</Text>
          {amenities.map((poi) => (
            <View key={poi.id} style={s.poiRow}>
              <View style={s.poiIcon}>
                <MaterialCommunityIcons name={(AMENITY_ICONS[poi.type] ?? 'map-marker') as any} size={14} color={C.blue} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.poiName}>{poi.name}</Text>
                <Text style={s.poiType}>{poi.type.replace(/_/g, ' ')}</Text>
              </View>
            </View>
          ))}
        </>
      )}

      {!amenLoading && amenError && (
        <View style={s.emptyHint}>
          <MaterialCommunityIcons name="map-marker" size={28} color={C.textMuted} style={{ marginBottom: 10 }} />
          <Text style={s.emptyHintText}>No amenities found nearby</Text>
        </View>
      )}

      {!selCharger && !amenLoading && (
        <View style={s.emptyHint}>
          <MaterialCommunityIcons name="lightning-bolt" size={28} color={C.textMuted} style={{ marginBottom: 10 }} />
          <Text style={s.emptyHintText}>Select a charging location above</Text>
        </View>
      )}

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    scroll:   { flex: 1, backgroundColor: C.bg },
    content:  { padding: 16, paddingBottom: 48 },

    sectionHeader:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
    sectionIconBox: {
      width: 32, height: 32, borderRadius: 9,
      backgroundColor: C.blue + '18', alignItems: 'center', justifyContent: 'center',
    },
    sectionTitle: { fontSize: 16, fontWeight: '700', color: C.text },
    sectionDesc:  { fontSize: 12, color: C.textMuted, marginBottom: 14, marginTop: -8 },

    vehicleRow: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: C.blue + '10', borderRadius: 10, borderWidth: 1, borderColor: C.blue + '25',
      paddingHorizontal: 12, paddingVertical: 9, marginBottom: 12,
    },
    vehicleText: { fontSize: 13, color: C.blue, fontWeight: '600' },

    warnRow: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: C.yellow + '10', borderRadius: 10, borderWidth: 1, borderColor: C.yellow + '25',
      paddingHorizontal: 12, paddingVertical: 9, marginBottom: 12,
    },
    warnText: { fontSize: 12, color: C.yellow, flex: 1 },

    searchBox: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.border,
      paddingHorizontal: 14, paddingVertical: 12, marginBottom: 8,
    },
    searchInput: { flex: 1, color: C.text, fontSize: 14 },

    dropdown: {
      backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.border,
      marginBottom: 12, overflow: 'hidden',
    },
    dropdownItem:    { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13 },
    dropdownDivider: { borderBottomWidth: 1, borderBottomColor: C.border },
    dropdownText:    { flex: 1, color: C.text, fontSize: 13 },

    toggleRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
    toggleLabel: { fontSize: 13, color: C.textMuted },
    toggle: {
      flexDirection: 'row', backgroundColor: C.card, borderRadius: 10,
      padding: 3, borderWidth: 1, borderColor: C.border,
    },
    toggleBtn:          { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8 },
    toggleBtnActive:    { backgroundColor: C.blue },
    toggleBtnText:      { fontSize: 12, fontWeight: '600', color: C.textMuted },
    toggleBtnTextActive:{ color: '#fff' },

    tripSummary: {
      flexDirection: 'row', backgroundColor: C.card, borderRadius: 14,
      paddingVertical: 14, marginBottom: 16, borderWidth: 1, borderColor: C.border,
    },
    tripStat:      { flex: 1, alignItems: 'center' },
    tripStatVal:   { fontSize: 17, fontWeight: '800', color: C.text, marginBottom: 3 },
    tripStatLabel: { fontSize: 10, color: C.textMuted },
    tripDivider:   { width: 1, backgroundColor: C.border },

    subLabel: { fontSize: 11, fontWeight: '700', color: C.textSub, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 },

    networkRow: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      backgroundColor: C.card, borderRadius: 12, padding: 14,
      marginBottom: 6, borderWidth: 1, borderColor: C.border,
    },
    networkDot:     { width: 8, height: 8, borderRadius: 4 },
    networkName:    { flex: 1, fontSize: 13, fontWeight: '600', color: C.text },
    networkRate:    { fontSize: 11, color: C.textMuted, marginRight: 8 },
    networkCostCol: { alignItems: 'flex-end' },
    networkCost:    { fontSize: 14, fontWeight: '700', color: C.text },
    networkSaving:  { fontSize: 10, color: '#22c55e', marginTop: 1 },

    petrolNote: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      marginTop: 10, marginBottom: 4,
    },
    petrolNoteText: { fontSize: 11, color: C.textSub, flex: 1 },

    divider: { height: 1, backgroundColor: C.border, marginVertical: 24 },

    chargerScroll: { marginBottom: 16 },
    chargerChip: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.border,
      paddingHorizontal: 14, paddingVertical: 8, marginRight: 8,
    },
    chargerChipActive:    { backgroundColor: C.blue, borderColor: C.blue },
    chargerChipText:      { fontSize: 12, color: C.textMuted, fontWeight: '600' },
    chargerChipTextActive:{ color: '#fff' },

    poiRow: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      backgroundColor: C.card, borderRadius: 12, padding: 13,
      marginBottom: 6, borderWidth: 1, borderColor: C.border,
    },
    poiIcon: {
      width: 34, height: 34, borderRadius: 9,
      backgroundColor: C.blue + '18', alignItems: 'center', justifyContent: 'center',
    },
    poiName: { fontSize: 13, fontWeight: '600', color: C.text, marginBottom: 2 },
    poiType: { fontSize: 11, color: C.textMuted, textTransform: 'capitalize' },

    centred:       { alignItems: 'center', paddingVertical: 28, gap: 10 },
    loadingText:   { fontSize: 13, color: C.textMuted },
    emptyHint:     { alignItems: 'center', paddingVertical: 36 },
    emptyHintText: { fontSize: 13, color: C.textSub },
  });
}
