import React, { useRef, useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ActivityIndicator, ScrollView, Keyboard, Platform, Linking, Alert,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import { searchPlaces, GeoResult } from '../../core/services/geocodingService';
import { analyzeRoute, SmartRouteAnalysis } from '../../core/services/smartRouteService';
import { getRoute } from '../../core/services/routeService';
import { Coordinates } from '../../core/types';
import { DEFAULT_REGION, STATUS_COLORS } from '../../core/constants';
import { C } from '../../theme/colors';

const FILTERS = [
  { key: 'ccs',   label: 'CCS (DC Fast)' },
  { key: 'type2', label: 'Type 2 (AC)' },
  { key: 'rnr',   label: 'R&R' },
  { key: 'mall',  label: 'Town / Mall' },
] as const;

const QUICK_DEST: { label: string; coordinates: { latitude: number; longitude: number } }[] = [
  { label: 'KLCC',           coordinates: { latitude: 3.1578,  longitude: 101.7123 } },
  { label: 'Mid Valley',     coordinates: { latitude: 3.1173,  longitude: 101.6773 } },
  { label: 'Sunway Pyramid', coordinates: { latitude: 3.0726,  longitude: 101.6065 } },
  { label: 'Pavilion KL',    coordinates: { latitude: 3.1489,  longitude: 101.7133 } },
  { label: 'KLIA',           coordinates: { latitude: 2.7456,  longitude: 101.7072 } },
];

type FilterKey = typeof FILTERS[number]['key'];

function fmtMin(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

function BatteryIndicator({ pct }: { pct: number }) {
  const color = pct > 50 ? C.green : pct > 20 ? C.yellow : C.red;
  return (
    <View style={bi.wrap}>
      <View style={bi.body}>
        <View style={[bi.fill, { width: `${Math.min(pct, 100)}%` as any, backgroundColor: color }]} />
      </View>
      <View style={bi.nub} />
      <Text style={[bi.txt, { color }]}>{Math.round(pct)}%</Text>
    </View>
  );
}

const bi = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  body: { width: 28, height: 13, borderRadius: 3, borderWidth: 1.5, borderColor: '#7AB5C540', overflow: 'hidden', padding: 1.5 },
  fill: { height: '100%', borderRadius: 1.5 },
  nub:  { width: 3, height: 6, borderRadius: 1, backgroundColor: '#7AB5C540', marginLeft: -1 },
  txt:  { fontSize: 11, fontWeight: '700' },
});

export function NavigationScreen() {
  const mapRef = useRef<MapView>(null);

  const userLocation   = useStore(s => s.userLocation);
  const vehicle        = useStore(s => s.vehicle);
  const batteryPct     = useStore(s => s.batteryPct);
  const nearbyChargers = useStore(s => s.nearbyChargers);

  const [destText,    setDestText]    = useState('');
  const [destResults, setDestResults] = useState<GeoResult[]>([]);
  const [destLoading, setDestLoading] = useState(false);
  const [destination, setDestination] = useState<GeoResult | null>(null);

  const [activeFilters, setActiveFilters] = useState<Set<FilterKey>>(new Set(['ccs', 'type2']));
  const [analysis,  setAnalysis]  = useState<SmartRouteAnalysis | null>(null);
  const [routeLine, setRouteLine] = useState<Coordinates[]>([]);
  const [loading,   setLoading]   = useState(false);

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const origin: Coordinates = userLocation ?? {
    latitude:  DEFAULT_REGION.latitude,
    longitude: DEFAULT_REGION.longitude,
  };

  // Run route analysis whenever destination changes
  useEffect(() => {
    if (!destination || !vehicle) return;
    setLoading(true);
    setAnalysis(null);
    setRouteLine([]);

    Promise.all([
      analyzeRoute(origin, destination.coordinates, vehicle, batteryPct, nearbyChargers),
      getRoute(origin, destination.coordinates).catch(() => null),
    ]).then(([a, route]) => {
      setAnalysis(a);
      if (route?.geometry) setRouteLine(route.geometry);
      // Fit map to route
      const pts: Coordinates[] = [origin, destination.coordinates];
      if (a.suggestion) pts.push(a.suggestion.charger.coordinates);
      mapRef.current?.fitToCoordinates(pts, {
        edgePadding: { top: 80, right: 40, bottom: 320, left: 40 },
        animated: true,
      });
    }).catch(() => {}).finally(() => setLoading(false));
  }, [destination]);

  function handleSearch(text: string) {
    setDestText(text);
    setDestination(null);
    setAnalysis(null);
    setRouteLine([]);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (!text.trim()) { setDestResults([]); return; }
    searchTimeout.current = setTimeout(async () => {
      setDestLoading(true);
      try { setDestResults(await searchPlaces(text)); }
      finally { setDestLoading(false); }
    }, 500);
  }

  function handleSelect(r: GeoResult) {
    setDestination(r);
    setDestText(r.label);
    setDestResults([]);
    Keyboard.dismiss();
  }

  function toggleFilter(key: FilterKey) {
    setActiveFilters(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  const totalMin = analysis
    ? analysis.durationMin + (analysis.suggestion?.chargingMin ?? 0)
    : 0;

  // Filter chargers by active connector type chips
  const visibleChargers = nearbyChargers.filter(c => {
    // If neither CCS nor Type2 is active, show all
    const hasConnectorFilter = activeFilters.has('ccs') || activeFilters.has('type2');
    if (!hasConnectorFilter) return true;
    return c.connectors.some(con => {
      if (activeFilters.has('ccs')   && con.type === 'CCS')   return true;
      if (activeFilters.has('type2') && con.type === 'Type2') return true;
      return false;
    });
  });

  function handleStartNavigation() {
    if (!destination) return;
    const { latitude, longitude } = destination.coordinates;
    const label = encodeURIComponent(destination.label);
    // Try Apple Maps on iOS, fallback to Google Maps
    const appleUrl  = `maps://maps.apple.com/?daddr=${latitude},${longitude}&q=${label}`;
    const googleUrl = `https://maps.google.com/?q=${latitude},${longitude}`;
    Linking.canOpenURL(appleUrl)
      .then(can => Linking.openURL(can ? appleUrl : googleUrl))
      .catch(() => Alert.alert('Cannot open maps', 'Please open your maps app manually.'));
  }

  return (
    <View style={s.root}>
      {/* Map */}
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_DEFAULT}
        initialRegion={DEFAULT_REGION}
        showsUserLocation
        showsMyLocationButton={false}
        customMapStyle={MAP_STYLE}
      >
        {/* Nearby charger markers */}
        {visibleChargers.map(c => (
          <Marker key={c.id} coordinate={c.coordinates} onPress={() => setDestination({ label: c.name, coordinates: c.coordinates })}>
            <View style={[s.chargerMarker, { backgroundColor: STATUS_COLORS[c.status] }]}>
              <Feather name="zap" size={10} color="#fff" />
            </View>
          </Marker>
        ))}

        {destination && (
          <Marker
            coordinate={destination.coordinates}
            pinColor={C.red}
          />
        )}
        {analysis?.suggestion && (
          <Marker coordinate={analysis.suggestion.charger.coordinates}>
            <View style={s.stopMarker}>
              <Feather name="zap" size={12} color="#fff" />
            </View>
          </Marker>
        )}
        {routeLine.length > 1 && (
          <Polyline
            coordinates={routeLine}
            strokeColor={C.green}
            strokeWidth={3}
          />
        )}
      </MapView>

      {/* Top panel */}
      <SafeAreaView style={s.topPanel} edges={['top']}>
        {/* Origin */}
        <View style={s.inputCard}>
          <View style={s.inputRow}>
            <View style={s.dot} />
            <Text style={s.originText}>My Location</Text>
            <TouchableOpacity style={s.swapBtn} onPress={() => {}}>
              <Feather name="refresh-cw" size={14} color={C.textSub} />
            </TouchableOpacity>
          </View>
          <View style={s.inputDivider} />
          {/* Destination */}
          <View style={s.inputRow}>
            <View style={[s.dot, { backgroundColor: C.red }]} />
            <TextInput
              style={s.destInput}
              placeholder="Where to?"
              placeholderTextColor={C.textMuted}
              value={destText}
              onChangeText={handleSearch}
            />
            {destLoading && <ActivityIndicator size="small" color={C.green} />}
            {destText.length > 0 && !destLoading && (
              <TouchableOpacity onPress={() => { setDestText(''); setDestination(null); setDestResults([]); }}>
                <Feather name="x" size={14} color={C.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Search results */}
        {destResults.length > 0 && (
          <View style={s.dropdown}>
            {destResults.map((r, i) => (
              <TouchableOpacity
                key={i}
                style={[s.dropItem, i < destResults.length - 1 && s.dropDivider]}
                onPress={() => handleSelect(r)}
              >
                <Feather name="map-pin" size={13} color={C.green} />
                <Text style={s.dropText} numberOfLines={1}>{r.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filtersScroll} contentContainerStyle={s.filtersContent}>
          {FILTERS.map(f => (
            <TouchableOpacity
              key={f.key}
              style={[s.chip, activeFilters.has(f.key) && s.chipActive]}
              onPress={() => toggleFilter(f.key)}
            >
              <Text style={[s.chipTxt, activeFilters.has(f.key) && s.chipTxtActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Quick destinations — only show when no destination selected */}
        {!destination && (
          <View style={s.quickWrap}>
            <Text style={s.quickLabel}>Quick destinations</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.quickRow}>
              {QUICK_DEST.map(d => (
                <TouchableOpacity
                  key={d.label}
                  style={s.quickChip}
                  onPress={() => handleSelect({ label: d.label, coordinates: d.coordinates })}
                >
                  <Feather name="map-pin" size={11} color={C.green} />
                  <Text style={s.quickChipTxt}>{d.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </SafeAreaView>

      {/* Bottom panel — shown when route is calculated */}
      {(loading || analysis) && (
        <View style={s.bottomPanel}>
          {loading ? (
            <View style={s.loadingRow}>
              <ActivityIndicator color={C.green} />
              <Text style={s.loadingTxt}>Calculating route…</Text>
            </View>
          ) : analysis ? (
            <>
              {/* Stats row */}
              <View style={s.statsRow}>
                <View style={s.stat}>
                  <Text style={s.statVal}>{Math.round(analysis.distanceKm)} km</Text>
                  <Text style={s.statLabel}>Total Distance</Text>
                </View>
                <View style={s.statDiv} />
                <View style={s.stat}>
                  <BatteryIndicator pct={analysis.suggestion?.arrivalBatteryAfterStop ?? analysis.arrivalBatteryPct} />
                  <Text style={s.statLabel}>Est. Arrival Battery</Text>
                </View>
                <View style={s.statDiv} />
                <View style={s.stat}>
                  <Text style={s.statVal}>{fmtMin(totalMin)}</Text>
                  <Text style={s.statLabel}>Est. Travel Time</Text>
                </View>
              </View>

              {/* Route steps */}
              <View style={s.stepsWrap}>
                {/* Depart */}
                <View style={s.step}>
                  <View style={s.stepLeft}>
                    <View style={[s.stepDot, { backgroundColor: C.green }]} />
                    <View style={s.stepLine} />
                  </View>
                  <View style={s.stepBody}>
                    <Text style={s.stepTitle}>Depart</Text>
                    <Text style={s.stepSub} numberOfLines={1}>My Location</Text>
                  </View>
                  <BatteryIndicator pct={batteryPct} />
                </View>

                {/* Charge stop if needed */}
                {analysis.suggestion && (
                  <View style={s.step}>
                    <View style={s.stepLeft}>
                      <View style={[s.stepDot, { backgroundColor: C.yellow }]} />
                      <View style={s.stepLine} />
                    </View>
                    <View style={s.stepBody}>
                      <Text style={s.stepTitle}>Charge Stop (recommended)</Text>
                      <Text style={s.stepSub} numberOfLines={1}>{analysis.suggestion.charger.name}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={s.chargeTime}>{analysis.suggestion.chargingMin} min</Text>
                      <Text style={s.chargeAdded}>+{analysis.suggestion.chargeToPct - analysis.suggestion.chargeFromPct}%</Text>
                    </View>
                  </View>
                )}

                {/* Arrival */}
                <View style={[s.step, { marginBottom: 0 }]}>
                  <View style={s.stepLeft}>
                    <View style={[s.stepDot, { backgroundColor: C.red }]} />
                  </View>
                  <View style={s.stepBody}>
                    <Text style={s.stepTitle}>Arrival</Text>
                    <Text style={s.stepSub} numberOfLines={1}>{destination?.label}</Text>
                  </View>
                  <BatteryIndicator pct={analysis.suggestion?.arrivalBatteryAfterStop ?? analysis.arrivalBatteryPct} />
                </View>
              </View>

              {/* Start Navigation CTA */}
              <TouchableOpacity style={s.startBtn} onPress={handleStartNavigation}>
                <Text style={s.startBtnTxt}>Start Navigation</Text>
              </TouchableOpacity>
            </>
          ) : null}
        </View>
      )}
    </View>
  );
}

// Dark map style to match app theme
const MAP_STYLE = [
  { elementType: 'geometry',         stylers: [{ color: '#0a2535' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#7AB5C5' }] },
  { elementType: 'labels.text.stroke',stylers: [{ color: '#071E26' }] },
  { featureType: 'road',             elementType: 'geometry', stylers: [{ color: '#13374A' }] },
  { featureType: 'road',             elementType: 'geometry.stroke', stylers: [{ color: '#071E26' }] },
  { featureType: 'water',            elementType: 'geometry', stylers: [{ color: '#071E26' }] },
  { featureType: 'poi',              elementType: 'geometry', stylers: [{ color: '#0E2E3D' }] },
];

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },

  topPanel: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, padding: 12, gap: 8 },

  inputCard:    { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  inputRow:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  inputDivider: { height: 1, backgroundColor: C.border, marginLeft: 36 },
  dot:          { width: 10, height: 10, borderRadius: 5, backgroundColor: C.green },
  originText:   { flex: 1, fontSize: 14, color: C.textSub },
  destInput:    { flex: 1, fontSize: 14, color: C.text },
  swapBtn:      { padding: 4 },

  dropdown:  { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  dropItem:  { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13 },
  dropDivider:{ borderBottomWidth: 1, borderBottomColor: C.border },
  dropText:  { flex: 1, fontSize: 13, color: C.text },

  filtersScroll:   { flexGrow: 0 },
  filtersContent:  { gap: 8 },

  quickWrap:    { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingVertical: 10, paddingLeft: 12, paddingRight: 0 },
  quickLabel:   { fontSize: 11, fontWeight: '600', color: C.textMuted, marginBottom: 8 },
  quickRow:     { gap: 8, paddingRight: 12 },
  quickChip:    { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: C.surface, borderRadius: 20, borderWidth: 1, borderColor: C.border },
  quickChipTxt: { fontSize: 12, fontWeight: '600', color: C.text },
  chip:            { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  chipActive:      { backgroundColor: C.green, borderColor: C.green },
  chipTxt:         { fontSize: 13, fontWeight: '600', color: C.textSub },
  chipTxtActive:   { color: '#fff' },

  chargerMarker: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)' },
  stopMarker: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' },

  bottomPanel: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, borderColor: C.border, padding: 16, paddingBottom: Platform.OS === 'ios' ? 30 : 16 },

  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, justifyContent: 'center' },
  loadingTxt: { fontSize: 14, color: C.textSub },

  statsRow: { flexDirection: 'row', marginBottom: 16 },
  stat:     { flex: 1, alignItems: 'center' },
  statVal:  { fontSize: 18, fontWeight: '800', color: C.text, marginBottom: 3 },
  statLabel:{ fontSize: 10, color: C.textMuted },
  statDiv:  { width: 1, backgroundColor: C.border },

  stepsWrap: { backgroundColor: C.surface, borderRadius: 12, padding: 12, marginBottom: 12 },
  step:      { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  stepLeft:  { alignItems: 'center', width: 16 },
  stepDot:   { width: 12, height: 12, borderRadius: 6 },
  stepLine:  { width: 2, flex: 1, backgroundColor: C.border, marginTop: 2 },
  stepBody:  { flex: 1 },
  stepTitle: { fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 2 },
  stepSub:   { fontSize: 11, color: C.textMuted },

  chargeTime:  { fontSize: 12, fontWeight: '700', color: C.text },
  chargeAdded: { fontSize: 11, color: C.green },

  startBtn:    { backgroundColor: C.green, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  startBtnTxt: { fontSize: 16, fontWeight: '800', color: '#fff' },
});
