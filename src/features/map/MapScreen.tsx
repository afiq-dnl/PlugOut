import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, ActivityIndicator, Animated, Keyboard,
} from 'react-native';
import MapView, { Circle, Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore } from '../../core/store';
import { useLocation } from '../../core/hooks/useLocation';
import { useNearbyChargers } from '../../core/hooks/useNearbyChargers';
import { ChargerMarker } from './components/ChargerMarker';
import { UserCarMarker } from './components/UserCarMarker';
import { ChargerSheet } from './components/ChargerSheet';
import { SmartRouteCard } from './components/SmartRouteCard';
import { NavigationHUD } from './components/NavigationHUD';
import { BatteryIndicator } from '../../core/components/ui/BatteryIndicator';
import { EVCharger } from '../../core/types';
import { DEFAULT_REGION } from '../../core/constants';
import { estimateRangeKm, getRoute } from '../../core/services/routeService';
import { searchPlaces, GeoResult } from '../../core/services/geocodingService';
import { analyzeRoute, SmartRouteAnalysis } from '../../core/services/smartRouteService';


type FilterType = 'all' | 'dc' | 'ac' | 'available' | 'mine';
const FILTERS: { key: FilterType; icon: string; label: string }[] = [
  { key: 'all',       icon: 'layers',           label: 'All' },
  { key: 'dc',        icon: 'lightning-bolt',   label: 'DC Fast' },
  { key: 'ac',        icon: 'battery-charging', label: 'AC' },
  { key: 'available', icon: 'check-circle',     label: 'Available' },
  { key: 'mine',      icon: 'account',          label: 'My Car' },
];

export function MapScreen() {
  const mapRef        = useRef<MapView>(null);
  const sheetAnim     = useRef(new Animated.Value(0)).current;
  const routeCardAnim = useRef(new Animated.Value(0)).current;
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentCenter = useRef({ latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude });
  const markerPressed = useRef(false);

  useLocation();
  const { refresh } = useNearbyChargers();

  const userLocation    = useStore((s) => s.userLocation);
  const nearbyChargers  = useStore((s) => s.nearbyChargers);
  const selectedCharger = useStore((s) => s.selectedCharger);
  const setSelectedCharger = useStore((s) => s.setSelectedCharger);
  const vehicle    = useStore((s) => s.vehicle);
  const batteryPct = useStore((s) => s.batteryPct);
  const routeGeometry  = useStore((s) => s.routeGeometry);
  const isNavigating   = useStore((s) => s.isNavigating);
  const setRouteGeometry    = useStore((s) => s.setRouteGeometry);
  const setIsNavigating     = useStore((s) => s.setIsNavigating);
  const setRouteSteps       = useStore((s) => s.setRouteSteps);
  const setCurrentStepIndex = useStore((s) => s.setCurrentStepIndex);
  const pendingNavTarget    = useStore((s) => s.pendingNavTarget);
  const setPendingNavTarget = useStore((s) => s.setPendingNavTarget);

  const [searchText,    setSearchText]    = useState('');
  const [searchResults, setSearchResults] = useState<GeoResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [destination,   setDestination]   = useState<GeoResult | null>(null);

  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [loadingRoute, setLoadingRoute] = useState(false);

  // Smart route state
  const [routeAnalysis,        setRouteAnalysis]        = useState<SmartRouteAnalysis | null>(null);
  const [routeAnalysisLoading, setRouteAnalysisLoading] = useState(false);
  const [showRouteCard,        setShowRouteCard]        = useState(false);

  const rangeKm = vehicle ? estimateRangeKm(vehicle, batteryPct) : 0;

  // Animate charger bottom sheet
  useEffect(() => {
    Animated.spring(sheetAnim, {
      toValue: selectedCharger ? 1 : 0,
      useNativeDriver: true, tension: 65, friction: 11,
    }).start();
  }, [selectedCharger]);

  // Animate smart route card
  useEffect(() => {
    Animated.spring(routeCardAnim, {
      toValue: showRouteCard ? 1 : 0,
      useNativeDriver: true, tension: 65, friction: 11,
    }).start();
  }, [showRouteCard]);

  // Debounced search
  const handleSearchChange = useCallback((text: string) => {
    setSearchText(text);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (!text.trim()) { setSearchResults([]); return; }
    searchTimeout.current = setTimeout(async () => {
      setSearchLoading(true);
      try { setSearchResults(await searchPlaces(text)); }
      finally { setSearchLoading(false); }
    }, 500);
  }, []);

  async function handleSelectPlace(result: GeoResult) {
    setDestination(result);
    setSearchText(result.label);
    setSearchResults([]);
    Keyboard.dismiss();

    // Fly to destination
    mapRef.current?.animateToRegion(
      { ...result.coordinates, latitudeDelta: 0.08, longitudeDelta: 0.08 },
      600
    );

    // Run smart route analysis
    setShowRouteCard(true);
    setRouteAnalysis(null);
    setRouteAnalysisLoading(true);

    try {
      const origin = userLocation ?? { latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude };
      if (vehicle) {
        const analysis = await analyzeRoute(origin, result.coordinates, vehicle, batteryPct, nearbyChargers);
        setRouteAnalysis(analysis);
      } else {
        // No vehicle — estimate distance without routing
        const dx = result.coordinates.latitude - origin.latitude;
        const dy = result.coordinates.longitude - origin.longitude;
        const straightLineKm = Math.sqrt(dx * dx + dy * dy) * 111 * 1.3;
        const estMin = Math.round((straightLineKm / 80) * 60);
        setRouteAnalysis({
          status: 'ok',
          distanceKm: Math.round(straightLineKm * 10) / 10,
          durationMin: estMin,
          arrivalBatteryPct: 0,
          rangeKm: 0,
          canReach: true,
          suggestion: null,
          message: '🚗 Route calculated',
          detail: 'Set your vehicle in the Vehicle tab to get battery analysis and automatic charging stop suggestions.',
        });
      }
    } catch {
      setRouteAnalysis({
        status: 'ok', distanceKm: 0, durationMin: 0, arrivalBatteryPct: 0,
        rangeKm: 0, canReach: true, suggestion: null,
        message: '⚠️ Could not analyse route',
        detail: 'Check your internet connection and try again.',
      });
    } finally {
      setRouteAnalysisLoading(false);
    }
  }

  // Consume nav target set by other screens (e.g. Tyre Shops "Directions" button)
  useEffect(() => {
    if (pendingNavTarget) {
      setPendingNavTarget(null);
      handleSelectPlace(pendingNavTarget);
    }
  }, [pendingNavTarget]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleAcceptRoute(withStop: boolean) {
    if (!destination || !routeAnalysis) return;
    const origin = userLocation ?? { latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude };
    setLoadingRoute(true);
    setShowRouteCard(false);

    try {
      let geometry: { latitude: number; longitude: number }[];

      if (withStop && routeAnalysis.suggestion) {
        const stopCoords = routeAnalysis.suggestion.charger.coordinates;
        try {
          const leg1 = await getRoute(origin, stopCoords);
          const leg2 = await getRoute(stopCoords, destination.coordinates);
          geometry = [...leg1.geometry, ...leg2.geometry];
        } catch {
          // Routing failed — draw straight lines through the stop
          geometry = [origin, stopCoords, destination.coordinates];
        }
      } else {
        try {
          const route = await getRoute(origin, destination.coordinates);
          geometry = route.geometry;
        } catch {
          geometry = [origin, destination.coordinates];
        }
      }

      setRouteGeometry(geometry);
      setIsNavigating(true);
      setCurrentStepIndex(0);

      // Store steps: multi-leg routes need steps from both legs merged
      if (withStop && routeAnalysis.suggestion) {
        const stopCoords = routeAnalysis.suggestion.charger.coordinates;
        try {
          const [leg1, leg2] = await Promise.all([
            getRoute(origin, stopCoords),
            getRoute(stopCoords, destination.coordinates),
          ]);
          setRouteSteps([...leg1.steps, ...leg2.steps]);
        } catch {
          setRouteSteps([]);
        }
      } else {
        try {
          const route = await getRoute(origin, destination.coordinates);
          setRouteSteps(route.steps);
        } catch {
          setRouteSteps([]);
        }
      }

      setTimeout(() => {
        const start = geometry[0];
        mapRef.current?.animateCamera({
          center: start, pitch: 45, heading: 0, zoom: 14, altitude: 500,
        }, { duration: 800 });
      }, 300);
    } finally {
      setLoadingRoute(false);
    }
  }

  function handleDismissRouteCard() {
    setShowRouteCard(false);
    setDestination(null);
    setSearchText('');
    setRouteAnalysis(null);
    setRouteGeometry([]);
    setIsNavigating(false);
  }

  function handleStopNavigation() {
    setIsNavigating(false);
    setRouteGeometry([]);
    setRouteSteps([]);
    setCurrentStepIndex(0);
    setDestination(null);
    setSearchText('');
    setRouteAnalysis(null);
    // Re-centre on user
    const loc = userLocation ?? { latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude };
    mapRef.current?.animateToRegion({ ...loc, latitudeDelta: 0.05, longitudeDelta: 0.05 }, 400);
  }

  // Filter chargers
  const filteredChargers = nearbyChargers.filter((c) => {
    if (activeFilter === 'dc')        return c.connectors.some((cn) => cn.powerKw >= 50);
    if (activeFilter === 'ac')        return c.connectors.some((cn) => cn.powerKw < 50 && cn.powerKw > 0);
    if (activeFilter === 'available') return c.status === 'available';
    if (activeFilter === 'mine')      return vehicle ? c.connectors.some((cn) => vehicle.connectorTypes.includes(cn.type)) : true;
    return true;
  });

  function handleChargerPress(charger: EVCharger) {
    markerPressed.current = true;
    setTimeout(() => { markerPressed.current = false; }, 300);
    setSelectedCharger(charger);
    setShowRouteCard(false);
    mapRef.current?.animateToRegion(
      { ...charger.coordinates, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 400
    );
  }

  async function handleNavigateToCharger(charger: EVCharger) {
    const origin = userLocation ?? { latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude };
    setLoadingRoute(true);
    try {
      const route = await getRoute(origin, charger.coordinates);
      setRouteGeometry(route.geometry);
      setRouteSteps(route.steps);
      setCurrentStepIndex(0);
      setIsNavigating(true);
      setSelectedCharger(null);
      // Set a synthetic destination so the HUD has a label
      setDestination({ label: charger.name, coordinates: charger.coordinates });
      mapRef.current?.fitToCoordinates(route.geometry, {
        edgePadding: { top: 80, right: 40, bottom: 300, left: 40 }, animated: true,
      });
    } finally {
      setLoadingRoute(false);
    }
  }

  const sheetTranslateY     = sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [400, 0] });
  const routeCardTranslateY = routeCardAnim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] });

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_DEFAULT}
        initialRegion={DEFAULT_REGION}
        showsUserLocation={false}
        showsMyLocationButton={false}
        mapType="standard"
        pitchEnabled={isNavigating}
        onPress={() => {
          if (!isNavigating && !markerPressed.current) {
            setSearchResults([]);
            Keyboard.dismiss();
            setSelectedCharger(null);
          }
        }}
        onRegionChange={(r) => {
          currentCenter.current = { latitude: r.latitude, longitude: r.longitude };
        }}
      >
        {/* Range circle */}
        {rangeKm > 0 && (
          <Circle
            center={userLocation ?? { latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude }}
            radius={rangeKm * 1000}
            strokeColor="#3b82f655"
            fillColor="#3b82f610"
            strokeWidth={2}
          />
        )}

        {/* Custom user location marker */}
        {userLocation && (
          <UserCarMarker location={userLocation} />
        )}

        {/* Route polyline */}
        {routeGeometry.length > 0 && (
          <Polyline coordinates={routeGeometry} strokeColor="#3b82f6" strokeWidth={5} lineDashPattern={undefined} />
        )}

        {/* Destination pin */}
        {destination && (
          <Marker coordinate={destination.coordinates} title={destination.label} pinColor="red" />
        )}

        {/* Charging stop pin */}
        {routeAnalysis?.suggestion && (
          <Marker
            coordinate={routeAnalysis.suggestion.charger.coordinates}
            title={routeAnalysis.suggestion.charger.name}
            description="Suggested charging stop"
            pinColor="green"
          />
        )}

        {/* Charger markers — hidden while navigating */}
        {!isNavigating && filteredChargers.map((c) => (
          <ChargerMarker
            key={c.id}
            charger={c}
            onPress={handleChargerPress}
            selected={c.id === selectedCharger?.id}
          />
        ))}
      </MapView>

      {/* ── Navigation HUD (replaces all UI when navigating) ── */}
      {isNavigating && destination && (
        <NavigationHUD
          destination={destination.label}
          distanceKm={routeAnalysis?.distanceKm ?? 0}
          durationMin={routeAnalysis?.durationMin ?? 0}
          arrivalBatteryPct={routeAnalysis?.arrivalBatteryPct ?? batteryPct}
          userLocation={userLocation}
          chargingStopName={routeAnalysis?.suggestion?.charger.name}
          onStop={handleStopNavigation}
        />
      )}

      {/* ── Top bar: search + vehicle pill ── */}
      {!isNavigating && (
        <View style={styles.topBar}>
          <View style={styles.searchWrapper}>
            <View style={styles.searchContainer}>
              <MaterialCommunityIcons name="magnify" size={15} color="#8b8fa8" style={{ marginRight: 8 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Where do you want to go?"
                placeholderTextColor="#8b8fa8"
                value={searchText}
                onChangeText={handleSearchChange}
                returnKeyType="search"
              />
              {searchLoading && <ActivityIndicator size="small" color="#3b82f6" style={{ marginRight: 8 }} />}
              {searchText.length > 0 && !searchLoading && (
                <TouchableOpacity onPress={handleDismissRouteCard} style={{ padding: 4 }}>
                  <MaterialCommunityIcons name="close" size={14} color="#8b8fa8" />
                </TouchableOpacity>
              )}
            </View>
            {/* Status row: charger count + available/busy split */}
            {filteredChargers.length > 0 && !showRouteCard && (
              <View style={styles.statusRow}>
                <MaterialCommunityIcons name="lightning-bolt" size={10} color="#22c55e" />
                <Text style={styles.statusCount}>
                  {filteredChargers.length} nearby
                </Text>
                <View style={styles.statusDot} />
                <View style={styles.statusDot2} />
                <Text style={styles.statusAvail}>
                  {filteredChargers.filter(c => c.status === 'available').length} free
                </Text>
                <Text style={styles.statusSep}>·</Text>
                <Text style={styles.statusBusy}>
                  {filteredChargers.filter(c => c.status === 'occupied').length} busy
                </Text>
              </View>
            )}
            {searchResults.length > 0 && (
              <View style={styles.dropdown}>
                {searchResults.map((r, i) => (
                  <TouchableOpacity
                    key={i}
                    style={[styles.dropdownItem, i < searchResults.length - 1 && styles.dropdownDivider]}
                    onPress={() => handleSelectPlace(r)}
                  >
                    <MaterialCommunityIcons name="map-marker" size={14} color="#3b82f6" />
                    <Text style={styles.dropdownText} numberOfLines={2}>{r.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          {/* Vehicle pill: name + battery */}
          {vehicle ? (
            <View style={styles.vehiclePill}>
              <MaterialCommunityIcons name="battery-charging" size={12} color="#3b82f6" />
              <Text style={styles.vehiclePillText} numberOfLines={1}>{batteryPct}%</Text>
            </View>
          ) : (
            <View style={styles.vehiclePillEmpty}>
              <MaterialCommunityIcons name="account" size={14} color="#4b4f6a" />
            </View>
          )}
        </View>
      )}

      {/* ── Filter toggles (icon + label) ── */}
      {!isNavigating && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterRow}
          contentContainerStyle={styles.filterRowContent}
        >
          {FILTERS.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterBtn, activeFilter === f.key && styles.filterBtnActive]}
              onPress={() => setActiveFilter(f.key)}
            >
              <MaterialCommunityIcons
                name={f.icon as any}
                size={13}
                color={activeFilter === f.key ? '#fff' : '#8b8fa8'}
              />
              <Text style={[styles.filterLabel, activeFilter === f.key && styles.filterLabelActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* ── Pin legend ── */}
      {!isNavigating && !showRouteCard && !selectedCharger && (
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#22c55e' }]} />
            <Text style={styles.legendText}>DC Fast</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#60a5fa' }]} />
            <Text style={styles.legendText}>AC</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#f59e0b' }]} />
            <Text style={styles.legendText}>Busy</Text>
          </View>
        </View>
      )}

      {/* ── FAB: recenter (primary) + refresh (secondary) ── */}
      {!isNavigating && (
        <View style={styles.fabGroup}>
          <TouchableOpacity style={styles.fabSecondary} onPress={refresh}>
            <MaterialCommunityIcons name="refresh" size={16} color="#8b8fa8" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.fabPrimary}
            onPress={() => {
              const loc = userLocation ?? { latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude };
              mapRef.current?.animateToRegion({ ...loc, latitudeDelta: 0.05, longitudeDelta: 0.05 }, 400);
            }}
          >
            <MaterialCommunityIcons name="navigation-variant" size={22} color="#fff" />
          </TouchableOpacity>
        </View>
      )}

      {/* ── No vehicle banner ── */}
      {!isNavigating && !vehicle && !showRouteCard && !selectedCharger && (
        <View style={styles.noVehicleBanner}>
          <MaterialCommunityIcons name="alert-circle" size={14} color="#fbbf24" />
          <Text style={styles.noVehicleText}>Add your vehicle for battery analysis</Text>
        </View>
      )}

      {/* ── Loading overlay ── */}
      {loadingRoute && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator color="#3b82f6" size="large" />
          <Text style={styles.loadingText}>Building your route…</Text>
        </View>
      )}

      {/* ── Smart route card (animated) ── */}
      {showRouteCard && (
        <Animated.View style={[styles.bottomSheet, { transform: [{ translateY: routeCardTranslateY }] }]}>
          <SmartRouteCard
            analysis={routeAnalysis}
            loading={routeAnalysisLoading}
            destination={destination?.label ?? ''}
            onAccept={handleAcceptRoute}
            onDismiss={handleDismissRouteCard}
          />
        </Animated.View>
      )}

      {/* ── Charger bottom sheet (animated) ── */}
      {selectedCharger && !showRouteCard && (
        <Animated.View style={[styles.bottomSheet, { transform: [{ translateY: sheetTranslateY }] }]}>
          <ChargerSheet
            charger={selectedCharger}
            onClose={() => setSelectedCharger(null)}
            onNavigate={handleNavigateToCharger}
          />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },

  // ── Top bar ──
  topBar: {
    position: 'absolute', top: 56, left: 70, right: 16,
    flexDirection: 'row', gap: 10, alignItems: 'flex-start', zIndex: 20,
  },
  searchWrapper: { flex: 1 },
  searchContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#1a1d2ef8', borderRadius: 14,
    paddingHorizontal: 12, height: 46,
    borderWidth: 1, borderColor: '#3b82f640',
  },
  searchInput: { flex: 1, color: '#e8eaf0', fontSize: 13 },

  // Status row below search
  statusRow: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 4, paddingTop: 6,
  },
  statusCount: { fontSize: 11, fontWeight: '700', color: '#22c55e' },
  statusDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: '#3a3d52' },
  statusDot2: { width: 0 },
  statusAvail: { fontSize: 11, color: '#22c55e', fontWeight: '600' },
  statusSep: { fontSize: 11, color: '#3a3d52' },
  statusBusy: { fontSize: 11, color: '#f59e0b', fontWeight: '600' },

  dropdown: {
    backgroundColor: '#1a1d2ef8', borderRadius: 12,
    borderWidth: 1, borderColor: '#252840', marginTop: 4, overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 14, paddingVertical: 11,
  },
  dropdownDivider: { borderBottomWidth: 1, borderBottomColor: '#252840' },
  dropdownText: { flex: 1, color: '#e8eaf0', fontSize: 13 },

  // Vehicle pill
  vehiclePill: {
    backgroundColor: '#1a1d2ef8', borderRadius: 12,
    paddingHorizontal: 10, paddingVertical: 0, height: 46,
    borderWidth: 1, borderColor: '#3b82f640',
    flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 52,
  },
  vehiclePillText: { color: '#e8eaf0', fontSize: 12, fontWeight: '700' },
  vehiclePillEmpty: {
    width: 46, height: 46, borderRadius: 12,
    backgroundColor: '#1a1d2ef8', borderWidth: 1, borderColor: '#252840',
    alignItems: 'center', justifyContent: 'center',
  },

  // ── Filter toggles ──
  filterRow: {
    position: 'absolute', top: 118, left: 0, right: 0, zIndex: 10,
  },
  filterRowContent: {
    paddingHorizontal: 16, gap: 6,
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20,
    backgroundColor: '#1a1d2ef8', borderWidth: 1, borderColor: '#252840',
  },
  filterBtnActive: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  filterLabel: { fontSize: 10, fontWeight: '600', color: '#8b8fa8' },
  filterLabelActive: { color: '#fff' },

  // ── Pin legend ──
  legend: {
    position: 'absolute', bottom: 110, left: 16,
    backgroundColor: '#1a1d2ef8', borderRadius: 10,
    borderWidth: 1, borderColor: '#252840',
    paddingHorizontal: 10, paddingVertical: 8, gap: 5, zIndex: 10,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10, color: '#8b8fa8', fontWeight: '600' },

  // ── FAB controls ──
  fabGroup: {
    position: 'absolute', right: 16, bottom: 110,
    alignItems: 'center', gap: 8,
  },
  fabSecondary: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: '#1a1d2ef8', borderWidth: 1, borderColor: '#252840',
    alignItems: 'center', justifyContent: 'center',
  },
  fabPrimary: {
    width: 56, height: 56, borderRadius: 16,
    backgroundColor: '#3b82f6',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#3b82f6', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
  },

  // ── No vehicle banner ──
  noVehicleBanner: {
    position: 'absolute', bottom: 176, left: 16, right: 16,
    backgroundColor: '#f59e0b22', borderColor: '#f59e0b55', borderWidth: 1,
    borderRadius: 12, padding: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  noVehicleText: { color: '#fbbf24', fontSize: 12, fontWeight: '600' },

  loadingOverlay: {
    ...StyleSheet.absoluteFill, backgroundColor: '#00000066',
    alignItems: 'center', justifyContent: 'center', gap: 12,
  },
  loadingText: { color: '#fff', fontSize: 14, fontWeight: '600' },

  bottomSheet: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 30 },
});
