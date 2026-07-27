import React, { useRef, useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ActivityIndicator, ScrollView, Keyboard, Platform, Linking, Alert,
} from 'react-native';
import Mapbox, { Camera } from '@rnmapbox/maps';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import { searchPlaces, GeoResult } from '../../core/services/geocodingService';
import { analyzeRoute, SmartRouteAnalysis } from '../../core/services/smartRouteService';
import { getRoute, RouteStep } from '../../core/services/routeService';
import { Coordinates } from '../../core/types';
import { DEFAULT_REGION, STATUS_COLORS } from '../../core/constants';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import type { ColorSet } from '../../theme/themes';

const MAP_STYLE = 'mapbox://styles/mapbox/navigation-night-v1';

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

function fmtManeuverDist(km: number): string {
  if (km < 0.03) return 'Now';
  if (km < 1)    return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

type FeatherName = React.ComponentProps<typeof Feather>['name'];

function getManeuverIcon(step: RouteStep): FeatherName {
  const t = step.maneuverType;
  const m = step.maneuverModifier ?? '';
  if (t === 'arrive')                          return 'map-pin';
  if (t === 'roundabout' || t === 'rotary')    return 'refresh-cw';
  if (m === 'uturn' || t === 'uturn')          return 'rotate-ccw';
  if (m === 'sharp left')                      return 'corner-down-left';
  if (m === 'sharp right')                     return 'corner-down-right';
  if (m === 'left' || m === 'slight left')     return 'corner-up-left';
  if (m === 'right' || m === 'slight right')   return 'corner-up-right';
  return 'arrow-up';
}

// bi StyleSheet has no C references — stays module-level
const bi = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  body: { width: 28, height: 13, borderRadius: 3, borderWidth: 1.5, borderColor: '#7AB5C540', overflow: 'hidden', padding: 1.5 },
  fill: { height: '100%', borderRadius: 1.5 },
  nub:  { width: 3, height: 6, borderRadius: 1, backgroundColor: '#7AB5C540', marginLeft: -1 },
  txt:  { fontSize: 11, fontWeight: '700' },
});

function BatteryIndicator({ pct }: { pct: number }) {
  const C = useThemeColors();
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

export function NavigationScreen() {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);

  const cameraRef = useRef<Camera>(null);

  const userLocation   = useStore(st => st.userLocation);
  const vehicle        = useStore(st => st.vehicle);
  const batteryPct     = useStore(st => st.batteryPct);
  const nearbyChargers = useStore(st => st.nearbyChargers);

  const [destText,    setDestText]    = useState('');
  const [destResults, setDestResults] = useState<GeoResult[]>([]);
  const [destLoading, setDestLoading] = useState(false);
  const [destination, setDestination] = useState<GeoResult | null>(null);

  const [customOrigin, setCustomOrigin] = useState<GeoResult | null>(null);

  const [activeFilters,       setActiveFilters]       = useState<Set<FilterKey>>(new Set(['ccs', 'type2']));
  const [analysis,            setAnalysis]            = useState<SmartRouteAnalysis | null>(null);
  const [routeLine,           setRouteLine]           = useState<Coordinates[]>([]);
  const [loading,             setLoading]             = useState(false);
  const [isNavigating,        setIsNavigating]        = useState(false);
  const [chargeStopIncluded,  setChargeStopIncluded]  = useState(false);
  const [stopRouteLoading,    setStopRouteLoading]    = useState(false);
  const [routeSteps,          setRouteSteps]          = useState<RouteStep[]>([]);
  const [currentStepIdx,      setCurrentStepIdx]      = useState(0);
  const [routeAvgSpeedKmh,    setRouteAvgSpeedKmh]    = useState(50);

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const origin: Coordinates = customOrigin?.coordinates ?? userLocation ?? {
    latitude:  DEFAULT_REGION.latitude,
    longitude: DEFAULT_REGION.longitude,
  };

  useEffect(() => {
    if (!destination) return;
    setLoading(true);
    setAnalysis(null);
    setRouteLine([]);
    setRouteSteps([]);
    setCurrentStepIdx(0);
    setChargeStopIncluded(false);

    const routePromise = getRoute(origin, destination.coordinates).catch(() => null);
    const analysisPromise = vehicle
      ? analyzeRoute(origin, destination.coordinates, vehicle, batteryPct, nearbyChargers)
      : Promise.resolve(null);

    Promise.all([analysisPromise, routePromise]).then(([a, route]) => {
      setAnalysis(a);
      if (route?.geometry) setRouteLine(route.geometry);
      if (route?.steps)    setRouteSteps(route.steps);
      if (route && route.distanceKm > 0 && route.durationMin > 0)
        setRouteAvgSpeedKmh(route.distanceKm / route.durationMin * 60);
      const pts: Coordinates[] = [origin, destination.coordinates];
      if (a?.suggestion) pts.push(a.suggestion.charger.coordinates);
      const lngs = pts.map(p => p.longitude);
      const lats = pts.map(p => p.latitude);
      const ne: [number, number] = [Math.max(...lngs), Math.max(...lats)];
      const sw: [number, number] = [Math.min(...lngs), Math.min(...lats)];
      cameraRef.current?.fitBounds(ne, sw, [80, 40, 320, 40], 800);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [destination]);

  function handleSwap() {
    if (!destination) return;
    const prevDest = destination;
    const prevOrigin: GeoResult = customOrigin ?? {
      label: 'My Location',
      coordinates: userLocation ?? { latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude },
    };
    setCustomOrigin({ label: prevDest.label, coordinates: prevDest.coordinates });
    setDestination(prevOrigin);
    setDestText(prevOrigin.label);
    setDestResults([]);
  }

  function handleSearch(text: string) {
    setDestText(text);
    setDestination(null);
    setCustomOrigin(null);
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

  const visibleChargers = nearbyChargers.filter(c => {
    const hasConnectorFilter = activeFilters.has('ccs') || activeFilters.has('type2');
    if (!hasConnectorFilter) return true;
    return c.connectors.some(con => {
      if (activeFilters.has('ccs')   && con.type === 'CCS')   return true;
      if (activeFilters.has('type2') && con.type === 'Type2') return true;
      return false;
    });
  });

  function haversineKm(a: Coordinates, b: Coordinates): number {
    const R = 6371;
    const dLat = (b.latitude  - a.latitude)  * Math.PI / 180;
    const dLon = (b.longitude - a.longitude) * Math.PI / 180;
    const x = Math.sin(dLat / 2) ** 2 +
      Math.cos(a.latitude * Math.PI / 180) * Math.cos(b.latitude * Math.PI / 180) *
      Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  const distToDestKm = React.useMemo(() => {
    if (!userLocation || !destination) return null;
    return haversineKm(userLocation, destination.coordinates);
  }, [userLocation, destination]);

  const etaMin = distToDestKm !== null
    ? Math.max(1, Math.round(distToDestKm / routeAvgSpeedKmh * 60))
    : (analysis?.durationMin ?? null);

  // Auto-arrive when within 50 m
  useEffect(() => {
    if (!isNavigating || distToDestKm === null) return;
    if (distToDestKm < 0.05) {
      setIsNavigating(false);
      Alert.alert('Arrived!', `You have arrived at ${destination?.label ?? 'your destination'}.`);
    }
  }, [distToDestKm, isNavigating]);

  // Advance turn-by-turn step when within 30 m of the maneuver point
  useEffect(() => {
    if (!isNavigating || !userLocation || routeSteps.length === 0) return;
    const step = routeSteps[currentStepIdx];
    if (!step || currentStepIdx >= routeSteps.length - 1) return;
    const dist = haversineKm(userLocation, step.maneuverLocation);
    if (dist < 0.03) setCurrentStepIdx(i => Math.min(i + 1, routeSteps.length - 1));
  }, [userLocation, isNavigating]);

  function handleStartNavigation() {
    if (!destination) return;
    setCurrentStepIdx(0);
    setIsNavigating(true);
    Keyboard.dismiss();
  }

  function handleEndNavigation() {
    setIsNavigating(false);
    if (routeLine.length > 1) {
      const lngs = routeLine.map(p => p.longitude);
      const lats  = routeLine.map(p => p.latitude);
      const ne: [number, number] = [Math.max(...lngs), Math.max(...lats)];
      const sw: [number, number] = [Math.min(...lngs), Math.min(...lats)];
      cameraRef.current?.fitBounds(ne, sw, [80, 40, 220, 40], 600);
    }
  }

  async function handleToggleChargeStop() {
    if (!destination || !analysis?.suggestion) return;
    const next = !chargeStopIncluded;
    setChargeStopIncluded(next);
    setStopRouteLoading(true);
    try {
      const waypoints = next ? [analysis.suggestion.charger.coordinates] : [];
      const route = await getRoute(origin, destination.coordinates, waypoints);
      if (route?.geometry) setRouteLine(route.geometry);
      if (route?.steps)    setRouteSteps(route.steps);
      if (route && route.distanceKm > 0 && route.durationMin > 0)
        setRouteAvgSpeedKmh(route.distanceKm / route.durationMin * 60);
    } catch {
      setChargeStopIncluded(!next); // revert on error
    } finally {
      setStopRouteLoading(false);
    }
  }

  // GeoJSON LineString for the route polyline
  const routeGeoJSON = React.useMemo(() => {
    if (routeLine.length < 2) return null;
    return {
      type: 'Feature' as const,
      properties: {},
      geometry: {
        type: 'LineString' as const,
        coordinates: routeLine.map(c => [c.longitude, c.latitude]),
      },
    };
  }, [routeLine]);

  return (
    <View style={s.root}>
      {/* Map */}
      <Mapbox.MapView
        style={StyleSheet.absoluteFill}
        styleURL={MAP_STYLE}
        compassEnabled={false}
        scaleBarEnabled={false}
      >
        {isNavigating ? (
          <Camera
            ref={cameraRef}
            followUserLocation={true}
            followUserMode="course"
            followZoomLevel={17}
            followPitch={45}
          />
        ) : (
          <Camera
            ref={cameraRef}
            zoomLevel={11}
            centerCoordinate={[DEFAULT_REGION.longitude, DEFAULT_REGION.latitude]}
            animationMode="none"
            animationDuration={0}
          />
        )}

        <Mapbox.UserLocation visible={true} />

        {/* Charger markers */}
        {visibleChargers.map(c => (
          <Mapbox.PointAnnotation
            key={c.id}
            id={`charger-${c.id}`}
            coordinate={[c.coordinates.longitude, c.coordinates.latitude]}
            onSelected={() => setDestination({ label: c.name, coordinates: c.coordinates })}
          >
            <View style={[s.chargerMarker, { backgroundColor: STATUS_COLORS[c.status] }]}>
              <Feather name="zap" size={10} color="#fff" />
            </View>
          </Mapbox.PointAnnotation>
        ))}

        {/* Destination pin */}
        {destination && (
          <Mapbox.PointAnnotation
            id="destination"
            coordinate={[destination.coordinates.longitude, destination.coordinates.latitude]}
          >
            <View style={s.destMarker} />
          </Mapbox.PointAnnotation>
        )}

        {/* Recommended charge stop */}
        {analysis?.suggestion && (
          <Mapbox.PointAnnotation
            id="chargeStop"
            coordinate={[
              analysis.suggestion.charger.coordinates.longitude,
              analysis.suggestion.charger.coordinates.latitude,
            ]}
          >
            <View style={s.stopMarker}>
              <Feather name="zap" size={12} color="#fff" />
            </View>
          </Mapbox.PointAnnotation>
        )}

        {/* Route polyline */}
        {routeGeoJSON && (
          <Mapbox.ShapeSource id="routeSource" shape={routeGeoJSON}>
            {/* Casing — dark outline so the route stands out over any map style */}
            <Mapbox.LineLayer
              id="routeCasing"
              style={{
                lineColor: '#000000',
                lineWidth: 10,
                lineCap: 'round',
                lineJoin: 'round',
                lineOpacity: 0.35,
              }}
            />
            {/* Route fill */}
            <Mapbox.LineLayer
              id="routeLayer"
              style={{
                lineColor: '#3D9FFF',
                lineWidth: 7,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
          </Mapbox.ShapeSource>
        )}
      </Mapbox.MapView>

      {/* Maneuver banner — shown only while navigating */}
      {isNavigating && routeSteps.length > 0 && userLocation && (() => {
        const step = routeSteps[currentStepIdx];
        if (!step) return null;
        const dist = haversineKm(userLocation, step.maneuverLocation);
        return (
          <SafeAreaView style={s.maneuverBanner} edges={['top']}>
            <View style={s.maneuverInner}>
              <View style={s.maneuverIconWrap}>
                <Feather name={getManeuverIcon(step)} size={34} color="#fff" />
              </View>
              <View style={s.maneuverInfo}>
                <Text style={s.maneuverDist}>{fmtManeuverDist(dist)}</Text>
                <Text style={s.maneuverStreet} numberOfLines={2}>{step.instruction}</Text>
              </View>
              {routeSteps[currentStepIdx + 1] && (
                <View style={s.maneuverNext}>
                  <Text style={s.maneuverNextLabel}>Then</Text>
                  <Feather name={getManeuverIcon(routeSteps[currentStepIdx + 1])} size={16} color="#8b8fa8" />
                </View>
              )}
            </View>
          </SafeAreaView>
        );
      })()}

      {/* Top panel — hidden while navigating */}
      <SafeAreaView style={[s.topPanel, isNavigating && { display: 'none' }]} edges={['top']}>
        <View style={s.inputCard}>
          <View style={s.inputRow}>
            <View style={s.dot} />
            <Text style={s.originText} numberOfLines={1}>{customOrigin?.label ?? 'My Location'}</Text>
            <TouchableOpacity style={s.swapBtn} onPress={handleSwap} disabled={!destination}>
              <Feather name="refresh-cw" size={14} color={destination ? C.green : C.textSub} />
            </TouchableOpacity>
          </View>
          <View style={s.inputDivider} />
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
              <TouchableOpacity onPress={() => { setDestText(''); setDestination(null); setCustomOrigin(null); setDestResults([]); }}>
                <Feather name="x" size={14} color={C.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </View>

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
      {/* Navigation HUD */}
      {isNavigating && (
        <View style={s.navHUD}>
          <SafeAreaView edges={['bottom']}>
            <View style={s.navStats}>
              <View style={s.navStat}>
                <Text style={s.navVal}>
                  {distToDestKm !== null
                    ? distToDestKm < 1
                      ? `${Math.round(distToDestKm * 1000)} m`
                      : `${distToDestKm.toFixed(1)} km`
                    : '—'}
                </Text>
                <Text style={s.navLabel}>Remaining</Text>
              </View>
              <View style={s.navDivider} />
              <View style={s.navStat}>
                <Text style={s.navVal}>{etaMin !== null ? fmtMin(etaMin) : '—'}</Text>
                <Text style={s.navLabel}>ETA</Text>
              </View>
              <View style={s.navDivider} />
              <View style={[s.navStat, { flex: 2 }]}>
                <Text style={s.navDest} numberOfLines={1}>{destination?.label ?? ''}</Text>
                <Text style={s.navLabel}>Destination</Text>
              </View>
            </View>
            <TouchableOpacity style={s.endNavBtn} onPress={handleEndNavigation}>
              <Text style={s.endNavTxt}>End Navigation</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      )}

      {/* Route summary panel */}
      {!isNavigating && (loading || analysis || routeLine.length > 1) && (
        <View style={s.bottomPanel}>
          {loading ? (
            <View style={s.loadingRow}>
              <ActivityIndicator color={C.green} />
              <Text style={s.loadingTxt}>Calculating route…</Text>
            </View>
          ) : analysis ? (
            <>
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

              <View style={s.stepsWrap}>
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

                {analysis.suggestion && (
                  <View style={s.step}>
                    <View style={s.stepLeft}>
                      <View style={[s.stepDot, { backgroundColor: C.yellow }]} />
                      <View style={s.stepLine} />
                    </View>
                    <View style={s.stepBody}>
                      <Text style={s.stepTitle}>Charge Stop (recommended)</Text>
                      <Text style={s.stepSub} numberOfLines={1}>{analysis.suggestion.charger.name}</Text>
                      {analysis.suggestion.charger.pricing ? (
                        <Text style={s.stopPrice}>{analysis.suggestion.charger.pricing}</Text>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={s.chargeTime}>{analysis.suggestion.chargingMin} min</Text>
                      <Text style={s.chargeAdded}>+{analysis.suggestion.chargeToPct - analysis.suggestion.chargeFromPct}%</Text>
                      <TouchableOpacity
                        style={[s.addStopBtn, chargeStopIncluded && s.addStopBtnActive]}
                        onPress={handleToggleChargeStop}
                        disabled={stopRouteLoading}
                      >
                        {stopRouteLoading ? (
                          <ActivityIndicator size="small" color={chargeStopIncluded ? '#fff' : C.yellow} />
                        ) : (
                          <Text style={[s.addStopTxt, chargeStopIncluded && s.addStopTxtActive]}>
                            {chargeStopIncluded ? '✓ In Route' : '+ Add Stop'}
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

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

              <TouchableOpacity style={s.startBtn} onPress={handleStartNavigation}>
                <Text style={s.startBtnTxt}>Start Navigation</Text>
              </TouchableOpacity>
            </>
          ) : routeLine.length > 1 ? (
            <TouchableOpacity style={s.startBtn} onPress={handleStartNavigation}>
              <Text style={s.startBtnTxt}>Start Navigation</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}
    </View>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },

    topPanel: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, padding: 12, gap: 8 },

    inputCard:    { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
    inputRow:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
    inputDivider: { height: 1, backgroundColor: C.border, marginLeft: 36 },
    dot:          { width: 10, height: 10, borderRadius: 5, backgroundColor: C.green },
    originText:   { flex: 1, fontSize: 14, color: C.textSub },
    destInput:    { flex: 1, fontSize: 14, color: C.text },
    swapBtn:      { padding: 4 },

    dropdown:   { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
    dropItem:   { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13 },
    dropDivider:{ borderBottomWidth: 1, borderBottomColor: C.border },
    dropText:   { flex: 1, fontSize: 13, color: C.text },

    filtersScroll:  { flexGrow: 0 },
    filtersContent: { gap: 8 },

    quickWrap:    { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingVertical: 10, paddingLeft: 12, paddingRight: 0 },
    quickLabel:   { fontSize: 11, fontWeight: '600', color: C.textMuted, marginBottom: 8 },
    quickRow:     { gap: 8, paddingRight: 12 },
    quickChip:    { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: C.surface, borderRadius: 20, borderWidth: 1, borderColor: C.border },
    quickChipTxt: { fontSize: 12, fontWeight: '600', color: C.text },
    chip:         { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
    chipActive:   { backgroundColor: C.green, borderColor: C.green },
    chipTxt:      { fontSize: 13, fontWeight: '600', color: C.textSub },
    chipTxtActive:{ color: '#fff' },

    chargerMarker: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)' },
    destMarker:    { width: 16, height: 16, borderRadius: 8, backgroundColor: C.red, borderWidth: 2.5, borderColor: '#fff' },
    stopMarker:    { width: 26, height: 26, borderRadius: 13, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' },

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
    stopPrice:   { fontSize: 11, color: C.yellow, marginTop: 2 },
    addStopBtn:  { borderWidth: 1, borderColor: C.yellow, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, minWidth: 72, alignItems: 'center' },
    addStopBtnActive: { backgroundColor: C.yellow, borderColor: C.yellow },
    addStopTxt:  { fontSize: 11, fontWeight: '700', color: C.yellow },
    addStopTxtActive: { color: '#000' },

    startBtn:    { backgroundColor: C.green, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
    startBtnTxt: { fontSize: 16, fontWeight: '800', color: '#fff' },

    maneuverBanner: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20, backgroundColor: 'rgba(15,17,30,0.95)' },
    maneuverInner:  { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
    maneuverIconWrap: { width: 56, height: 56, borderRadius: 14, backgroundColor: '#3D9FFF', alignItems: 'center', justifyContent: 'center' },
    maneuverInfo:   { flex: 1 },
    maneuverDist:   { fontSize: 22, fontWeight: '800', color: '#fff', lineHeight: 26 },
    maneuverStreet: { fontSize: 14, color: '#c8cad8', marginTop: 2 },
    maneuverNext:   { alignItems: 'center', gap: 2 },
    maneuverNextLabel: { fontSize: 10, color: '#4b4f6a', fontWeight: '600' },

    navHUD:     { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, borderColor: C.border, padding: 16 },
    navStats:   { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
    navStat:    { flex: 1, alignItems: 'center' },
    navVal:     { fontSize: 20, fontWeight: '800', color: C.text, marginBottom: 3 },
    navLabel:   { fontSize: 10, color: C.textMuted },
    navDivider: { width: 1, height: 36, backgroundColor: C.border },
    navDest:    { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 3 },
    endNavBtn:  { backgroundColor: C.red, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
    endNavTxt:  { fontSize: 16, fontWeight: '800', color: '#fff' },
  });
}
