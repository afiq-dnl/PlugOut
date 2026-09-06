import React, { useRef, useState, useEffect } from 'react';
import type { AppTab } from '../../navigation/AppNavigator';
import { TripPlannerScreen } from '../trip_planner/TripPlannerScreen';

const TAB_BAR_HEIGHT = 96;

import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ActivityIndicator, ScrollView, Keyboard, Platform, Alert,
  Modal, KeyboardAvoidingView, useColorScheme,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { uuidv4 } from '../../core/utils';
import { useKeepAwake } from 'expo-keep-awake';
import Mapbox, { Camera, UserTrackingMode } from '@rnmapbox/maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import {
  startTrip, endTrip, updateDriverProfile, recordSpeed, calcSmartETA,
} from '../../core/services/drivingTelemetry';
import { searchPlaces, GeoResult } from '../../core/services/geocodingService';
import { analyzeRoute, SmartRouteAnalysis } from '../../core/services/smartRouteService';
import { getRoute, RouteStep } from '../../core/services/routeService';
import { Coordinates, EVCharger, ConnectorType, EVWorkshop, TyreShop } from '../../core/types';
import { DEFAULT_REGION, STATUS_COLORS } from '../../core/constants';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { useVoiceNavigation } from '../../core/hooks/useVoiceNavigation';
import { useNearbyWorkshops } from '../../core/hooks/useNearbyWorkshops';
import { useNearbyTyreShops } from '../../core/hooks/useNearbyTyreShops';
import {
  saveDestination as saveRecentDest,
  getRecentDestinations,
} from '../../core/services/recentDestinations';
import { kwhToPct } from '../../core/utils/evBatteryCapacity';
import type { ColorSet } from '../../theme/themes';

const DAY_STYLE    = 'mapbox://styles/mapbox/outdoors-v12';
const NIGHT_STYLE  = 'mapbox://styles/mapbox/navigation-night-v1';
// Day: 6 am – 7 pm
function isDay(): boolean {
  const h = new Date().getHours();
  return h >= 6 && h < 19;
}

// ms until the next style transition (6:00 or 19:00)
function msUntilNextTransition(): number {
  const now  = new Date();
  const next = new Date(now);
  const h    = now.getHours();
  if (h < 6)       { next.setHours(6,  0, 0, 0); }
  else if (h < 19) { next.setHours(19, 0, 0, 0); }
  else             { next.setDate(now.getDate() + 1); next.setHours(6, 0, 0, 0); }
  return next.getTime() - now.getTime();
}

const FILTERS = [
  { key: 'dcfast',     label: 'DC Fast',   divider: false },
  { key: 'ac',         label: 'AC',         divider: false },
  { key: 'regional',   label: 'Regional',   divider: false },
  { key: 'workshops',  label: 'Workshops',  divider: true  },
  { key: 'tyre_shops', label: 'Tyre Shops',    divider: false },
] as const;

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

type MCIName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

function getManeuverIcon(step: RouteStep): MCIName {
  const t = step.maneuverType;
  const m = step.maneuverModifier ?? '';
  if (t === 'arrive')                          return 'map-marker';
  if (t === 'roundabout' || t === 'rotary')    return 'refresh';
  if (m === 'uturn' || t === 'uturn')          return 'rotate-left';
  if (m === 'sharp left')                      return 'arrow-bottom-left';
  if (m === 'sharp right')                     return 'arrow-bottom-right';
  if (m === 'left' || m === 'slight left')     return 'arrow-top-left';
  if (m === 'right' || m === 'slight right')   return 'arrow-top-right';
  return 'arrow-up';
}

const bi = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  body: { width: 28, height: 13, borderRadius: 3, borderWidth: 1.5, borderColor: '#7AB5C540', overflow: 'hidden', padding: 1.5 },
  fill: { height: '100%', borderRadius: 1.5 },
  nub:  { width: 3, height: 6, borderRadius: 1, backgroundColor: '#7AB5C540', marginLeft: -1 },
  txt:  { fontSize: 11, fontWeight: '700' },
});

function BatteryIndicator({ pct }: { pct: number }) {
  const C = useThemeColors();
  const color = pct > 50 ? C.accentFg : pct > 20 ? C.yellow : C.red;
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

export function NavigationScreen({ switchTab, activeTab }: { switchTab: (tab: AppTab) => void; activeTab: AppTab }) {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);
  const isDark = useColorScheme() === 'dark';

  const insets = useSafeAreaInsets();

  const cameraRef   = useRef<Camera>(null);
  const inputRef    = useRef<TextInput>(null);

  const userLocation       = useStore(st => st.userLocation);
  const vehicle            = useStore(st => st.vehicle);
  const vehicleBatteries   = useStore(st => st.vehicleBatteries);
  const _batteryPct        = useStore(st => st.batteryPct);
  const setBatteryPct      = useStore(st => st.setBatteryPct);
  const setVehicleBattery  = useStore(st => st.setVehicleBattery);
  // Use per-vehicle battery level (same source as HomeScreen) so arrival
  // battery is calculated from the user's actual current charge, not the default 80%.
  const batteryPct = vehicle
    ? (vehicleBatteries[vehicle.make + ':' + vehicle.model] ?? _batteryPct)
    : _batteryPct;
  const nearbyChargers     = useStore(st => st.nearbyChargers);
  const driverProfile      = useStore(st => st.driverProfile);
  const setDriverProfile   = useStore(st => st.setDriverProfile);
  const pendingNavTarget      = useStore(st => st.pendingNavTarget);
  const setPendingNavTarget   = useStore(st => st.setPendingNavTarget);
  const pendingNavCharger     = useStore(st => st.pendingNavCharger);
  const setPendingNavCharger  = useStore(st => st.setPendingNavCharger);
  const pendingNavFocus       = useStore(st => st.pendingNavFocus);
  const setPendingNavFocus    = useStore(st => st.setPendingNavFocus);
  const activeChargerSession  = useStore(st => st.activeChargerSession);
  const startChargerSession   = useStore(st => st.startChargerSession);
  const endChargerSession     = useStore(st => st.endChargerSession);
  const addChargingSession    = useStore(st => st.addChargingSession);

  const [mapStyle, setMapStyle] = useState(isDay() ? DAY_STYLE : NIGHT_STYLE);
  const [navView, setNavView] = useState<'map' | 'plan'>('map');

  const [destText,    setDestText]    = useState('');
  const [destResults, setDestResults] = useState<GeoResult[]>([]);
  const [destLoading, setDestLoading] = useState(false);
  const [destination, setDestination] = useState<GeoResult | null>(null);

  const [customOrigin, setCustomOrigin] = useState<GeoResult | null>(null);

  const [activeFilters,       setActiveFilters]       = useState<Set<FilterKey>>(new Set<FilterKey>());
  const [layersVisible,       setLayersVisible]       = useState(false);
  const [analysis,            setAnalysis]            = useState<SmartRouteAnalysis | null>(null);
  const [routeLine,           setRouteLine]           = useState<Coordinates[]>([]);
  const [loading,             setLoading]             = useState(false);
  const [isNavigating,        setIsNavigating]        = useState(false);
  useKeepAwake(isNavigating ? 'navigation' : undefined);
  const [chargeStopIncluded,  setChargeStopIncluded]  = useState(false);
  const [stopRouteLoading,    setStopRouteLoading]    = useState(false);
  const [routeSteps,          setRouteSteps]          = useState<RouteStep[]>([]);
  const [currentStepIdx,      setCurrentStepIdx]      = useState(0);
  const [routeAvgSpeedKmh,    setRouteAvgSpeedKmh]    = useState(50);
  const [remainingRoute,      setRemainingRoute]      = useState<Coordinates[]>([]);
  const [isRerouting,         setIsRerouting]         = useState(false);
  const [trafficFactor,       setTrafficFactor]       = useState(1.0);
  const [currentSpeedKmh,     setCurrentSpeedKmh]     = useState(0);

  // Priority 1: voice mute toggle
  const [isMuted,         setIsMuted]         = useState(false);
  // Charging session
  const [destinationCharger,   setDestinationCharger]   = useState<EVCharger | null>(null);
  const [endSessionVisible,    setEndSessionVisible]     = useState(false);
  const [sessionKwhText,       setSessionKwhText]        = useState('');
  const [sessionCostText,      setSessionCostText]       = useState('');
  const [sessionConnector,     setSessionConnector]      = useState<ConnectorType>('CCS');
  const [sessionDistText,      setSessionDistText]       = useState('');
  const [elapsedSec,           setElapsedSec]            = useState(0);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Arrival prompt — shown after navigation ends when heading to a charger
  const [arrivalModalVisible, setArrivalModalVisible] = useState(false);
  // Priority 3: charger info sheet
  const [selectedCharger, setSelectedCharger] = useState<EVCharger | null>(null);
  const [selectedServicePOI, setSelectedServicePOI] = useState<{ kind: 'workshop' | 'tyre_shop'; item: EVWorkshop | TyreShop } | null>(null);
  // Priority 4: recent destinations
  const [recentDests,     setRecentDests]     = useState<GeoResult[]>([]);
  const [searchFocused,   setSearchFocused]   = useState(false);
  const searchTimeout      = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurTimeoutRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevLocRef         = useRef<{ loc: typeof userLocation; ts: number } | null>(null);
  const offRouteCountRef   = useRef(0);
  const lastRerouteRef     = useRef(0);
  const rerouteRef         = useRef<(() => Promise<void>) | undefined>(undefined);
  const initialCenteredRef = useRef(false);
  const [userHeading, setUserHeading] = useState(0);
  const mapLoadedRef        = useRef(false);
  const lastTrafficRefresh  = useRef(0);
  const remainingRouteRef   = useRef<Coordinates[]>([]);

  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [nearbyAtEnd, setNearbyAtEnd] = useState(false);

  const origin: Coordinates = customOrigin?.coordinates ?? userLocation ?? {
    latitude:  DEFAULT_REGION.latitude,
    longitude: DEFAULT_REGION.longitude,
  };

  rerouteRef.current = async () => {
    if (!destination || !userLocation || isRerouting) return;
    setIsRerouting(true);
    try {
      const waypoints = chargeStopIncluded && analysis?.suggestion
        ? [analysis.suggestion.charger.coordinates]
        : [];
      const route = await getRoute(userLocation, destination.coordinates, waypoints);
      if (route?.geometry) setRouteLine(route.geometry);
      if (route?.steps) { setRouteSteps(route.steps); setCurrentStepIdx(0); }
      if (route?.trafficFactor) setTrafficFactor(route.trafficFactor);
    } catch (err: any) {
      console.error('[PlugOut] reroute failed:', err?.message ?? err);
    } finally { setIsRerouting(false); }
  };

  function isInMalaysia(loc: Coordinates): boolean {
    const peninsular = loc.latitude >= 1.0 && loc.latitude <= 6.7  &&
                       loc.longitude >= 99.5 && loc.longitude <= 104.7;
    const eastMY     = loc.latitude >= 0.8 && loc.latitude <= 7.5  &&
                       loc.longitude >= 109.3 && loc.longitude <= 119.6;
    return peninsular || eastMY;
  }

  function centerOnUserOnce(loc: Coordinates) {
    if (initialCenteredRef.current || !mapLoadedRef.current) return;
    initialCenteredRef.current = true;
    const coord: [number, number] = isInMalaysia(loc)
      ? [loc.longitude, loc.latitude]
      : [DEFAULT_REGION.longitude, DEFAULT_REGION.latitude];
    cameraRef.current?.setCamera({
      centerCoordinate: coord,
      zoomLevel: 11,
      animationDuration: 600,
    });
  }

  // Auto day/night map style switching
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function scheduleNext() {
      timer = setTimeout(() => {
        setMapStyle(isDay() ? DAY_STYLE : NIGHT_STYLE);
        scheduleNext();
      }, msUntilNextTransition());
    }
    scheduleNext();
    return () => clearTimeout(timer);
  }, []);

  // Load recent destinations on mount (priority 4)
  useEffect(() => {
    getRecentDestinations().then(setRecentDests);
  }, []);

  // Consume pendingNavTarget set by TyreShopsScreen (or any other screen)
  useEffect(() => {
    if (!pendingNavTarget) return;
    setDestination(pendingNavTarget);
    setDestText(pendingNavTarget.label);
    setNavView('map');
    setPendingNavTarget(null);
  }, [pendingNavTarget]);

  // Consume pendingNavCharger — track which charger the user is headed to
  useEffect(() => {
    if (!pendingNavCharger) return;
    setDestinationCharger(pendingNavCharger);
    setPendingNavCharger(null);
  }, [pendingNavCharger]);

  // Elapsed timer — tick every second while a session is active
  useEffect(() => {
    if (activeChargerSession) {
      const start = new Date(activeChargerSession.startTime).getTime();
      elapsedTimerRef.current = setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - start) / 1000));
      }, 1000);
    } else {
      if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
      setElapsedSec(0);
    }
    return () => { if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current); };
  }, [activeChargerSession]);

  // Consume pendingNavFocus — focus the search input for "Plan Route"
  useEffect(() => {
    if (!pendingNavFocus) return;
    setPendingNavFocus(false);
    setNavView('map');
    // Small delay lets the tab switch animation settle before the keyboard appears
    const t = setTimeout(() => inputRef.current?.focus(), 350);
    return () => clearTimeout(t);
  }, [pendingNavFocus]);

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      e => setKeyboardOffset(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardOffset(0),
    );
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    if (userLocation) centerOnUserOnce(userLocation);
  }, [userLocation]);

  useEffect(() => { setRemainingRoute(routeLine); remainingRouteRef.current = routeLine; }, [routeLine]);

  useEffect(() => {
    if (!destination) return;
    setLoading(true);
    setAnalysis(null);
    setRouteLine([]);
    setRouteSteps([]);
    setCurrentStepIdx(0);
    setChargeStopIncluded(false);

    const routePromise = getRoute(origin, destination.coordinates).catch((err) => {
      console.error('[PlugOut] getRoute failed:', err?.message ?? err);
      return null;
    });
    const analysisPromise = vehicle
      ? analyzeRoute(origin, destination.coordinates, vehicle, batteryPct, nearbyChargers)
      : Promise.resolve(null);

    Promise.all([analysisPromise, routePromise]).then(([a, route]) => {
      setAnalysis(a);
      if (route?.geometry) setRouteLine(route.geometry);
      if (route?.steps)    setRouteSteps(route.steps);
      if (route && route.distanceKm > 0 && route.durationMin > 0) {
        setRouteAvgSpeedKmh(route.distanceKm / route.durationMin * 60);
        setTrafficFactor(route.trafficFactor);
      }
      const pts: Coordinates[] = [origin, destination.coordinates];
      if (a?.suggestion) pts.push(a.suggestion.charger.coordinates);
      const lngs = pts.map(p => p.longitude);
      const lats = pts.map(p => p.latitude);
      const ne: [number, number] = [Math.max(...lngs), Math.max(...lats)];
      const sw: [number, number] = [Math.min(...lngs), Math.min(...lats)];
      cameraRef.current?.fitBounds(ne, sw, [80, 40, 320, 40], 800);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [destination]);

  const { workshops }        = useNearbyWorkshops();
  const { shops: tyreShops } = useNearbyTyreShops();
  const showWorkshops  = activeFilters.has('workshops');
  const showTyreShops  = activeFilters.has('tyre_shops');

  // Priority 1: voice guidance
  useVoiceNavigation({
    routeSteps,
    currentStepIdx,
    isNavigating,
    isRerouting,
    userLocation,
    isMuted,
    destinationLabel: destination?.label ?? 'your destination',
  });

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
    setSearchFocused(false);
    if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
    Keyboard.dismiss();
    // Priority 4: save to recent history
    saveRecentDest(r).then(() => getRecentDestinations().then(setRecentDests));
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
    const hasConnectorFilter = activeFilters.has('dcfast') || activeFilters.has('ac') || activeFilters.has('regional');
    if (activeFilters.size > 0 && !hasConnectorFilter) return false;
    if (!hasConnectorFilter) return true;
    if (c.connectors.length === 0) return true;
    return c.connectors.some(con => {
      if (activeFilters.has('dcfast')   && (con.type === 'CCS' || con.type === 'CHAdeMO' || con.type === 'Tesla')) return true;
      if (activeFilters.has('ac')       && (con.type === 'Type2' || con.type === 'Type1'))                         return true;
      if (activeFilters.has('regional') && (con.type === 'GBT' || con.type === 'Other'))                           return true;
      return false;
    });
  });

  const chargersGeoJSON = React.useMemo(() => {
    // When only one connector filter is active, use the matching connector type for display
    // so a CCS+Type2 station shows as Type2 when filtered by Type2 (and vice versa).
    const onlyAC     = activeFilters.has('ac')     && !activeFilters.has('dcfast');
    const onlyDCFast = activeFilters.has('dcfast') && !activeFilters.has('ac');
    const isDCFast   = (t: string) => t === 'CCS' || t === 'CHAdeMO' || t === 'Tesla';
    const isAC       = (t: string) => t === 'Type2' || t === 'Type1';
    const getDisplayType = (c: EVCharger): string => {
      if (onlyAC     && c.connectors.some(con => isAC(con.type)))     return 'AC';
      if (onlyDCFast && c.connectors.some(con => isDCFast(con.type))) return 'DCFast';
      if (c.connectors.some(con => isDCFast(con.type))) return 'DCFast';
      if (c.connectors.some(con => isAC(con.type)))     return 'AC';
      return 'Regional';
    };
    return {
      type: 'FeatureCollection' as const,
      features: visibleChargers.map(c => ({
        type: 'Feature' as const,
        id: c.id,
        properties: {
          id: c.id,
          name: c.name,
          status: c.status,
          connectorType: getDisplayType(c),
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [c.coordinates.longitude, c.coordinates.latitude],
        },
      })),
    };
  }, [visibleChargers, activeFilters]);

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

  // Road distance remaining — sum of segments in remainingRoute so it matches the ETA
  const remainingDistKm = React.useMemo(() => {
    const route = isNavigating && remainingRoute.length >= 2 ? remainingRoute : (routeLine.length >= 2 ? routeLine : null);
    if (!route) return distToDestKm;
    let total = 0;
    for (let i = 0; i < route.length - 1; i++) total += haversineKm(route[i], route[i + 1]);
    return total;
  }, [isNavigating, remainingRoute, routeLine, distToDestKm]);

  // Segment-based ETA — mirrors how Google Maps/Waze work:
  //   current segment → actual GPS speed for the remaining distance in this step
  //   upcoming segments → free-flow duration × trafficFactor (Google leg-level traffic ratio)
  // Updated every GPS tick so the countdown reflects real driving conditions.
  const rawEtaMin = React.useMemo(() => {
    if (!isNavigating || routeSteps.length === 0) return analysis?.durationMin ?? null;

    const remaining = routeSteps.slice(currentStepIdx);
    let totalSec = 0;

    for (let i = 0; i < remaining.length; i++) {
      const step = remaining[i];
      if (step.distance === 0) continue; // arrive step has no travel time

      if (i === 0 && currentSpeedKmh > 5 && userLocation) {
        // Current segment: use actual GPS speed for the remaining distance to the next maneuver.
        // This is the most real-time estimate — accounts for current congestion / free-flow.
        const remainKm = haversineKm(userLocation, step.maneuverLocation);
        totalSec += (remainKm / currentSpeedKmh) * 3600;
      } else {
        // Upcoming segments: scale Google's free-flow step duration by the traffic factor.
        // trafficFactor = duration_in_traffic / free-flow from the last Google fetch,
        // so a factor of 1.4 means 40% slower than free-flow across the whole route.
        totalSec += step.duration * trafficFactor;
      }
    }

    return Math.max(1, Math.round(totalSec / 60));
  }, [isNavigating, routeSteps, currentStepIdx, trafficFactor, currentSpeedKmh, userLocation, analysis]);
  const etaMin = rawEtaMin !== null ? calcSmartETA(rawEtaMin, driverProfile) : null;

  // Auto-arrive at 50 m
  useEffect(() => {
    if (!isNavigating || distToDestKm === null) return;
    if (distToDestKm < 0.05) {
      setIsNavigating(false);
      const summary = endTrip();
      if (summary) updateDriverProfile(summary).then(setDriverProfile).catch(() => {});
      if (destinationCharger && !activeChargerSession) {
        setArrivalModalVisible(true);
      } else {
        Alert.alert('Arrived!', `You have arrived at ${destination?.label ?? 'your destination'}.`);
      }
    }
  }, [distToDestKm, isNavigating]);

  // Advance turn-by-turn step at 30 m
  useEffect(() => {
    if (!isNavigating || !userLocation || routeSteps.length === 0) return;
    const step = routeSteps[currentStepIdx];
    if (!step || currentStepIdx >= routeSteps.length - 1) return;
    const dist = haversineKm(userLocation, step.maneuverLocation);
    if (dist < 0.03) setCurrentStepIdx(i => Math.min(i + 1, routeSteps.length - 1));
  }, [userLocation, isNavigating]);

  // Speed tracking
  useEffect(() => {
    if (!isNavigating || !userLocation) return;
    const now = Date.now();
    if (prevLocRef.current) {
      const { loc: prev, ts } = prevLocRef.current;
      if (prev && ts) {
        const dtSec = (now - ts) / 1000;
        if (dtSec > 1 && dtSec < 60) {
          const distKm = haversineKm(prev, userLocation);
          const speedKmh = (distKm / dtSec) * 3600;
          if (speedKmh < 200) {
            recordSpeed(speedKmh);
            setCurrentSpeedKmh(speedKmh);
          }
        }
      }
    }
    prevLocRef.current = { loc: userLocation, ts: now };
  }, [userLocation, isNavigating]);

  // Trail trim + off-route detection
  useEffect(() => {
    if (!isNavigating || !userLocation || routeLine.length < 2) return;

    // ── Display trim ─────────────────────────────────────────────────────────
    // Search the already-trimmed route (via ref) so we never snap backward.
    // The search space shrinks as the user drives, keeping this fast.
    const searchBase = remainingRouteRef.current.length >= 2 ? remainingRouteRef.current : routeLine;
    let minIdx = 0;
    let minIdxDist = Infinity;
    for (let i = 0; i < searchBase.length; i++) {
      const d = haversineKm(searchBase[i], userLocation);
      if (d < minIdxDist) { minIdxDist = d; minIdx = i; }
    }
    // Prepend user's exact position so the blue line erases at the user's dot.
    const trimmed = [userLocation, ...searchBase.slice(minIdx + 1)];
    if (trimmed.length >= 2) {
      remainingRouteRef.current = trimmed;
      setRemainingRoute(trimmed);
    }

    // ── Off-route detection ───────────────────────────────────────────────────
    // Always measure against the ORIGINAL routeLine — never against remainingRouteRef,
    // because remainingRouteRef[0] is the prepended userLocation (distance ≈ 0),
    // which would permanently suppress the off-route counter.
    let offRouteDist = Infinity;
    for (let i = 0; i < routeLine.length; i++) {
      const d = haversineKm(routeLine[i], userLocation);
      if (d < offRouteDist) offRouteDist = d;
    }

    // Tighter threshold on slow local streets, looser on highways
    const offRouteThresholdKm = currentSpeedKmh > 80 ? 0.08 : currentSpeedKmh > 30 ? 0.05 : 0.03;
    if (offRouteDist > offRouteThresholdKm) {
      offRouteCountRef.current += 1;
    } else {
      offRouteCountRef.current = 0;
    }

    const now = Date.now();
    if (offRouteCountRef.current >= 3 && now - lastRerouteRef.current > 30_000) {
      lastRerouteRef.current = now;
      offRouteCountRef.current = 0;
      rerouteRef.current?.();
    }

    // Refresh route every 2 min to get updated traffic durations for ETA
    if (now - lastTrafficRefresh.current > 120_000 && userLocation && destination) {
      lastTrafficRefresh.current = now;
      getRoute(userLocation, destination.coordinates).then((fresh) => {
        setRouteSteps(fresh.steps);
        setTrafficFactor(fresh.trafficFactor);
      }).catch(() => {});
    }
  }, [userLocation, isNavigating]);

  function handleStartNavigation() {
    if (!destination) return;
    setCurrentStepIdx(0);
    setIsNavigating(true);
    setRemainingRoute(routeLine);
    offRouteCountRef.current = 0;
    lastRerouteRef.current = 0;
    prevLocRef.current = null;
    setCurrentSpeedKmh(0);
    const est = analysis ? analysis.durationMin : (etaMin ?? 10);
    const dist = analysis ? analysis.distanceKm : (distToDestKm ?? 1);
    startTrip(est, dist);
    Keyboard.dismiss();
  }

  function handleEndNavigation() {
    setIsNavigating(false);
    const summary = endTrip();
    if (summary) {
      updateDriverProfile(summary).then(updated => {
        setDriverProfile(updated);
      }).catch(() => {});
    }
    if (routeLine.length > 1) {
      const lngs = routeLine.map(p => p.longitude);
      const lats  = routeLine.map(p => p.latitude);
      const ne: [number, number] = [Math.max(...lngs), Math.max(...lats)];
      const sw: [number, number] = [Math.min(...lngs), Math.min(...lats)];
      cameraRef.current?.fitBounds(ne, sw, [80, 40, 220, 40], 600);
    }
    if (destinationCharger && !activeChargerSession) {
      setArrivalModalVisible(true);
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
      if (route && route.distanceKm > 0 && route.durationMin > 0) {
        setRouteAvgSpeedKmh(route.distanceKm / route.durationMin * 60);
        setTrafficFactor(route.trafficFactor);
      }
    } catch {
      setChargeStopIncluded(!next);
      Alert.alert('Cannot add stop', 'Unable to route through this charger location. It may be in a restricted area.');
    } finally {
      setStopRouteLoading(false);
    }
  }

  function fmtElapsed(sec: number): string {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  function handleSaveSession() {
    if (!activeChargerSession) return;
    const kwh = parseFloat(sessionKwhText);
    if (isNaN(kwh) || kwh <= 0) {
      Alert.alert('Missing info', 'Please enter the kWh added.');
      return;
    }
    const cost = parseFloat(sessionCostText);
    const dist = parseFloat(sessionDistText);
    addChargingSession({
      id:            uuidv4(),
      chargerId:     activeChargerSession.chargerId,
      chargerName:   activeChargerSession.chargerName,
      startTime:     activeChargerSession.startTime,
      endTime:       new Date().toISOString(),
      kwhAdded:      kwh,
      cost:          isNaN(cost) || sessionCostText === '' ? undefined : cost,
      connectorType: sessionConnector,
      distanceKm:    isNaN(dist) || sessionDistText === '' ? undefined : dist,
    });
    // Auto-compute battery % from kWh using vehicle capacity lookup
    if (vehicle && kwh > 0) {
      const key = `${vehicle.make}:${vehicle.model}`;
      const pctAdded = kwhToPct(kwh, vehicle.make, vehicle.model);
      const newPct = Math.min(100, batteryPct + pctAdded);
      setVehicleBattery(key, newPct);
      setBatteryPct(newPct);
    }
    endChargerSession();
    setEndSessionVisible(false);
    setSessionKwhText('');
    setSessionCostText('');
    setSessionDistText('');
    setSessionConnector('CCS');
    Alert.alert('Session saved!', 'Your charging session has been logged.');
  }

  const routeGeoJSON = React.useMemo(() => {
    const coords = isNavigating && remainingRoute.length >= 2 ? remainingRoute : routeLine;
    if (coords.length < 2) return null;
    return {
      type: 'FeatureCollection' as const,
      features: [{
        type: 'Feature' as const,
        properties: {},
        geometry: {
          type: 'LineString' as const,
          coordinates: coords.map(c => [c.longitude, c.latitude]),
        },
      }],
    };
  }, [routeLine, remainingRoute, isNavigating]);

  // Show recents when input is focused, empty, and no destination selected yet
  const showRecents = searchFocused && !destText.trim() && !destination && recentDests.length > 0;

  const NAV_VIEW_TABS: { key: 'map' | 'plan'; label: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] }[] = [
    { key: 'map',  label: 'Navigate',  icon: 'navigation-variant' },
    { key: 'plan', label: 'Plan Trip', icon: 'map-clock' },
  ];

  const subTabBar = (
    <View style={s.navSubTabBar} pointerEvents="box-none">
      {NAV_VIEW_TABS.map(t => (
        <TouchableOpacity
          key={t.key}
          style={[s.navSubTab, navView === t.key && s.navSubTabActive]}
          onPress={() => setNavView(t.key)}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons name={t.icon} size={14} color={navView === t.key ? C.onAccent : C.textSub} />
          <Text style={[s.navSubTabTxt, navView === t.key && s.navSubTabTxtActive]}>{t.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  if (navView === 'plan') {
    return (
      <View style={s.root}>
        <SafeAreaView edges={['top']} style={{ backgroundColor: C.bg }}>
          {subTabBar}
        </SafeAreaView>
        <TripPlannerScreen />
      </View>
    );
  }

  return (
    <View style={s.root}>
      <View style={s.mapContainer}>
      <View style={StyleSheet.absoluteFill}>
      <Mapbox.MapView
        style={{ flex: 1 }}
        styleURL={mapStyle}
        compassEnabled={false}
        scaleBarEnabled={false}
        onDidFinishLoadingMap={() => {
          mapLoadedRef.current = true;
          if (userLocation) centerOnUserOnce(userLocation);
        }}
      >
        {isNavigating ? (
          <Camera
            ref={cameraRef}
            followUserLocation={true}
            followUserMode={UserTrackingMode.FollowWithCourse}
            followZoomLevel={17}
            followPitch={45}
          />
        ) : (
          <Camera
            ref={cameraRef}
            defaultSettings={{
              centerCoordinate: [DEFAULT_REGION.longitude, DEFAULT_REGION.latitude],
              zoomLevel: 11,
            }}
          />
        )}

        {/* UserLocation — visible as navigation arrow while navigating, hidden otherwise. */}
        <Mapbox.UserLocation
          visible={isNavigating}
          animated={true}
          onUpdate={(loc) => {
            const h = loc.coords.heading;
            if (h != null && h >= 0) setUserHeading(h);
          }}
        />



        <Mapbox.Images>
          <Mapbox.Image name="icon-ccs">
            <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
              <MaterialCommunityIcons name="lightning-bolt" size={14} color="#080808" />
            </View>
          </Mapbox.Image>
          <Mapbox.Image name="icon-type2">
            <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
              <MaterialCommunityIcons name="power-plug" size={12} color="#080808" />
            </View>
          </Mapbox.Image>
          <Mapbox.Image name="icon-regional">
            <View style={{ width: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}>
              <MaterialCommunityIcons name="lightning-bolt-outline" size={10} color="#080808" />
            </View>
          </Mapbox.Image>
        </Mapbox.Images>

        {/* Charger markers — tap opens info sheet (priority 3) */}
        {/* onPress omitted when route summary is visible; the ShapeSource handler consumes */}
        {/* ALL taps in the MapView frame (even misses), blocking overlaid RN views.        */}
        {chargersGeoJSON.features.length > 0 && (
          <Mapbox.ShapeSource
            id="chargersSource"
            shape={chargersGeoJSON}
            onPress={!analysis && !isNavigating ? (e) => {
              const f = e.features?.[0];
              if (!f || f.geometry.type !== 'Point') return;
              const charger = nearbyChargers.find(c => c.id === f.properties?.id);
              if (charger) setSelectedCharger(charger);
            } : undefined}
          >
            <Mapbox.CircleLayer
              id="chargersLayer"
              style={{
                circleRadius: 10,
                circleColor: [
                  'case',
                  ['==', ['get', 'status'], 'offline'],
                  '#6B7280',
                  [
                    'match', ['get', 'connectorType'],
                    'DCFast',   '#C1FF72',
                    'AC',        '#FFFFFF',
                    '#FBBF24',
                  ],
                ],
                circleOpacity: [
                  'case',
                  ['==', ['get', 'status'], 'offline'], 0.45,
                  1,
                ],
                circleStrokeWidth: 1.5,
                circleStrokeColor: 'rgba(0,0,0,0.6)',
              }}
            />
            <Mapbox.SymbolLayer
              id="chargerIcons"
              aboveLayerID="chargersLayer"
              style={{
                iconImage: [
                  'match', ['get', 'connectorType'],
                  'DCFast', 'icon-ccs',
                  'AC',     'icon-type2',
                  'icon-regional',
                ],
                iconSize: 1.0,
                iconOpacity: [
                  'case',
                  ['==', ['get', 'status'], 'offline'], 0.45,
                  1,
                ],
                iconAllowOverlap: true,
                iconIgnorePlacement: true,
              }}
            />
          </Mapbox.ShapeSource>
        )}

        {/* Workshop pins */}
        {showWorkshops && workshops.map(w => (
          <Mapbox.PointAnnotation
            key={`ws-${w.id}`}
            id={`ws-${w.id}`}
            coordinate={[w.coordinates.longitude, w.coordinates.latitude]}
            onSelected={() => { setSelectedServicePOI({ kind: 'workshop', item: w }); }}
          >
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#1D4ED8', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' }}>
              <MaterialCommunityIcons name="wrench" size={13} color="#fff" />
            </View>
          </Mapbox.PointAnnotation>
        ))}

        {/* Tyre shop pins */}
        {showTyreShops && tyreShops.map(shop => (
          <Mapbox.PointAnnotation
            key={`ts-${shop.id}`}
            id={`ts-${shop.id}`}
            coordinate={[shop.coordinates.longitude, shop.coordinates.latitude]}
            onSelected={() => { setSelectedServicePOI({ kind: 'tyre_shop', item: shop }); }}
          >
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#7C3AED', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' }}>
              <MaterialCommunityIcons name="car-tire-alert" size={13} color="#fff" />
            </View>
          </Mapbox.PointAnnotation>
        ))}

        {destination && (
          <Mapbox.PointAnnotation
            id="destination"
            coordinate={[destination.coordinates.longitude, destination.coordinates.latitude]}
          >
            <View style={s.destMarker} />
          </Mapbox.PointAnnotation>
        )}

        {analysis?.suggestion && (
          <Mapbox.PointAnnotation
            id="chargeStop"
            coordinate={[
              analysis.suggestion.charger.coordinates.longitude,
              analysis.suggestion.charger.coordinates.latitude,
            ]}
          >
            <View style={s.stopMarker}>
              <MaterialCommunityIcons name="lightning-bolt" size={12} color="#fff" />
            </View>
          </Mapbox.PointAnnotation>
        )}

        {routeGeoJSON && (
          <Mapbox.ShapeSource
            id="routeSource"
            key={isNavigating ? 'route-nav' : 'route-plan'}
            shape={routeGeoJSON}
          >
            <Mapbox.LineLayer
              id="routeCasing"
              style={{ lineColor: '#000000', lineWidth: 10, lineCap: 'round', lineJoin: 'round', lineOpacity: 0.35 }}
            />
            <Mapbox.LineLayer
              id="routeLayer"
              style={{ lineColor: '#C1FF72', lineWidth: 7, lineCap: 'round', lineJoin: 'round' }}
            />
          </Mapbox.ShapeSource>
        )}
      </Mapbox.MapView>
      </View>

      {/* ── Navigate / Plan Trip sub-tab switcher ─────────────────────────── */}
      {!isNavigating && (
        <View style={[s.navSubTabBarFloat, { top: insets.top + 8 }]} pointerEvents="box-none">
          {NAV_VIEW_TABS.map(t => (
            <TouchableOpacity
              key={t.key}
              style={[s.navSubTab, navView === t.key && s.navSubTabActive]}
              onPress={() => setNavView(t.key)}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name={t.icon} size={14} color={navView === t.key ? C.onAccent : C.textSub} />
              <Text style={[s.navSubTabTxt, navView === t.key && s.navSubTabTxtActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* ── Priority 2: Recenter button (top-right) ───────────────────────── */}
      {!isNavigating && (
        <TouchableOpacity
          style={[s.recenterBtn, { top: insets.top + 12 }]}
          onPress={() => {
            if (!userLocation) return;
            cameraRef.current?.setCamera({
              centerCoordinate: [userLocation.longitude, userLocation.latitude],
              zoomLevel: 15,
              animationDuration: 600,
            });
          }}
        >
          <MaterialCommunityIcons name="crosshairs-gps" size={20} color={C.text} />
        </TouchableOpacity>
      )}

      {/* ── Maneuver banner (navigation only) ───────────────────────────────── */}
      {isNavigating && (
        <SafeAreaView style={s.maneuverBanner} edges={['top']}>
          {isRerouting ? (
            <View style={s.maneuverInner}>
              <View style={[s.maneuverIconWrap, { backgroundColor: '#F59E0B' }]}>
                <MaterialCommunityIcons name="navigation" size={28} color="#fff" />
              </View>
              <View style={s.maneuverInfo}>
                <Text style={s.maneuverDist}>Rerouting…</Text>
                <Text style={s.maneuverStreet}>Calculating a new route</Text>
              </View>
              <ActivityIndicator color="#F59E0B" />
            </View>
          ) : routeSteps.length > 0 && userLocation && (() => {
            const step = routeSteps[currentStepIdx];
            if (!step) return null;
            const dist = haversineKm(userLocation, step.maneuverLocation);
            return (
              <View style={s.maneuverInner}>
                <View style={s.maneuverIconWrap}>
                  <MaterialCommunityIcons name={getManeuverIcon(step)} size={34} color="#fff" />
                </View>
                <View style={s.maneuverInfo}>
                  <Text style={s.maneuverDist}>{fmtManeuverDist(dist)}</Text>
                  <Text style={s.maneuverStreet} numberOfLines={2}>{step.instruction}</Text>
                </View>
                {routeSteps[currentStepIdx + 1] && (
                  <View style={s.maneuverNext}>
                    <Text style={s.maneuverNextLabel}>Then</Text>
                    <MaterialCommunityIcons name={getManeuverIcon(routeSteps[currentStepIdx + 1])} size={16} color="#8b8fa8" />
                  </View>
                )}
              </View>
            );
          })()}
        </SafeAreaView>
      )}


      {/* ── Navigation HUD ───────────────────────────────────────────────────── */}
      {isNavigating && (
        <View style={s.navHUD}>
          <SafeAreaView edges={['bottom']}>
            <View style={s.navStats}>
              <View style={s.navStat}>
                <Text style={s.navVal}>
                  {remainingDistKm !== null
                    ? remainingDistKm < 1
                      ? `${Math.round(remainingDistKm * 1000)} m`
                      : `${remainingDistKm.toFixed(1)} km`
                    : '—'}
                </Text>
                <Text style={s.navLabel}>Remaining</Text>
              </View>
              <View style={s.navDivider} />
              <View style={s.navStat}>
                <Text style={s.navVal}>{etaMin !== null ? fmtMin(etaMin) : '—'}</Text>
                <Text style={s.navLabel}>{driverProfile.tripsRecorded > 0 ? 'Smart ETA' : 'ETA'}</Text>
              </View>
              <View style={s.navDivider} />
              <View style={[s.navStat, { flex: 2 }]}>
                <Text style={s.navDest} numberOfLines={1}>{destination?.label ?? ''}</Text>
                <Text style={s.navLabel}>Destination</Text>
              </View>
            </View>
            {/* Active charging session row */}
            {activeChargerSession && (
              <View style={[s.chargingRow, { backgroundColor: C.accent + '15', borderColor: C.accentFg + '33', marginBottom: 10 }]}>
                <MaterialCommunityIcons name="lightning-bolt" size={16} color={C.accentFg} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.chargingRowTxt, { color: C.accentFg }]} numberOfLines={1}>{activeChargerSession.chargerName}</Text>
                  <Text style={[s.chargingRowSub, { color: C.accentFg }]}>Charging · {fmtElapsed(elapsedSec)}</Text>
                </View>
                <TouchableOpacity
                  style={[s.stopChargingBtn, { backgroundColor: C.red }]}
                  onPress={() => setEndSessionVisible(true)}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name="stop" size={13} color="#fff" />
                  <Text style={s.stopChargingTxt}>Stop</Text>
                </TouchableOpacity>
              </View>
            )}
            {/* Priority 1: mute button alongside end navigation */}
            <View style={s.navBtnRow}>
              <TouchableOpacity style={[s.endNavBtn, { flex: 1 }]} onPress={handleEndNavigation}>
                <Text style={s.endNavTxt}>End Navigation</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.muteBtn} onPress={() => setIsMuted(v => !v)}>
                <MaterialCommunityIcons
                  name={isMuted ? 'volume-off' : 'volume-high'}
                  size={20}
                  color={isMuted ? C.textMuted : C.text}
                />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      )}

      {/* ── Search panel: hidden when route is active (route summary takes over) ── */}
      {!isNavigating && !loading && !analysis && routeLine.length < 2 && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <SafeAreaView
              style={[s.searchPanel, { bottom: keyboardOffset > 0 ? keyboardOffset : 0 }]}
              edges={[]}
            >
              {/* column-reverse: first child = visual bottom (closest to thumb) */}

              {/* 1st — search input card */}
              <View style={s.inputCard}>
                <View style={s.inputRow}>
                  <View style={s.dot} />
                  <Text style={s.originText} numberOfLines={1}>{customOrigin?.label ?? 'My Location'}</Text>
                  <TouchableOpacity style={s.swapBtn} onPress={handleSwap} disabled={!destination}>
                    <MaterialCommunityIcons name="refresh" size={14} color={destination ? C.accentFg : C.textSub} />
                  </TouchableOpacity>
                </View>
                <View style={s.inputDivider} />
                <TouchableOpacity style={s.inputRow} activeOpacity={1} onPress={() => inputRef.current?.focus()}>
                  <View style={[s.dot, { backgroundColor: C.red }]} />
                  <TextInput
                    ref={inputRef}
                    style={s.destInput}
                    placeholder="Where to?"
                    placeholderTextColor={C.textMuted}
                    value={destText}
                    onChangeText={handleSearch}
                    onFocus={() => {
                      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
                      setSearchFocused(true);
                    }}
                    onBlur={() => {
                      blurTimeoutRef.current = setTimeout(() => setSearchFocused(false), 200);
                    }}
                  />
                  {destLoading && <ActivityIndicator size="small" color={C.accentFg} />}
                  {destText.length > 0 && !destLoading && (
                    <TouchableOpacity onPress={() => { setDestText(''); setDestination(null); setCustomOrigin(null); setDestResults([]); }}>
                      <MaterialCommunityIcons name="close" size={14} color={C.textMuted} />
                    </TouchableOpacity>
                  )}
                </TouchableOpacity>
              </View>

              {/* 2nd — search results (grow upward above filter) */}
              {destResults.length > 0 && (
                <View style={s.dropdown}>
                  {destResults.map((r, i) => (
                    <TouchableOpacity
                      key={i}
                      style={[s.dropItem, i < destResults.length - 1 && s.dropDivider]}
                      onPress={() => handleSelect(r)}
                    >
                      <MaterialCommunityIcons name="map-marker" size={13} color={C.accentFg} />
                      <Text style={s.dropText} numberOfLines={1}>{r.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* 2nd (alt) — recent destinations */}
              {showRecents && (
                <View style={s.dropdown}>
                  <Text style={s.recentHeader}>Recent</Text>
                  {recentDests.map((r, i) => (
                    <TouchableOpacity
                      key={i}
                      style={[s.dropItem, i < recentDests.length - 1 && s.dropDivider]}
                      onPress={() => handleSelect(r)}
                    >
                      <MaterialCommunityIcons name="clock-outline" size={13} color={C.textMuted} />
                      <Text style={s.dropText} numberOfLines={1}>{r.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* 3rd — nearby POIs (filtered by active layers), idle state only */}
              {!searchFocused && !destText.trim() && !destination && (() => {
                type NearbyItem =
                  | { kind: 'charger';   data: EVCharger   }
                  | { kind: 'workshop';  data: EVWorkshop  }
                  | { kind: 'tyre_shop'; data: TyreShop    };
                const hasChargerFilter = activeFilters.has('dcfast') || activeFilters.has('ac') || activeFilters.has('regional');
                const filteredChargers = hasChargerFilter ? visibleChargers : nearbyChargers;
                const allItems: NearbyItem[] = [
                  ...filteredChargers.map(c => ({ kind: 'charger'  as const, data: c })),
                  ...(showWorkshops  ? workshops.map(w  => ({ kind: 'workshop'  as const, data: w })) : []),
                  ...(showTyreShops  ? tyreShops.map(s  => ({ kind: 'tyre_shop' as const, data: s })) : []),
                ];
                if (allItems.length === 0) return null;
                const sorted = userLocation
                  ? [...allItems].sort((a, b) => haversineKm(userLocation, a.data.coordinates) - haversineKm(userLocation, b.data.coordinates))
                  : allItems;
                const topItems = sorted.slice(0, 5);
                return (
                  <View style={s.nearbyWrapper}>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={s.nearbyScroll}
                      contentContainerStyle={s.nearbyScrollContent}
                      scrollEventThrottle={16}
                      onScroll={(e) => {
                        const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
                        setNearbyAtEnd(contentOffset.x + layoutMeasurement.width >= contentSize.width - 8);
                      }}
                    >
                      {topItems.map((item) => {
                        const distKm  = userLocation ? haversineKm(userLocation, item.data.coordinates) : null;
                        const distLabel = distKm != null
                          ? (distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km`)
                          : null;

                        if (item.kind === 'charger') {
                          const c = item.data;
                          const topConn   = c.connectors[0];
                          const typeLabel = topConn ? `${topConn.type} · ${topConn.powerKw} kW` : c.network ?? 'Charger';
                          const connColor = topConn?.type === 'CCS' ? '#F59E0B' : topConn?.type === 'Type2' ? '#3B82F6' : C.textMuted;
                          return (
                            <TouchableOpacity key={c.id} style={s.nearbyCard} onPress={() => setSelectedCharger(c)} activeOpacity={0.75}>
                              <View style={[s.nearbyCardIconWrap, { backgroundColor: connColor + '22' }]}>
                                <MaterialCommunityIcons name="lightning-bolt" size={14} color={connColor} />
                              </View>
                              <Text style={s.nearbyCardName} numberOfLines={2}>{c.name}</Text>
                              <Text style={s.nearbyCardMeta} numberOfLines={1}>{typeLabel}</Text>
                              {distLabel && (
                                <View style={s.nearbyCardDistRow}>
                                  <MaterialCommunityIcons name="map-marker" size={10} color={connColor} />
                                  <Text style={[s.nearbyCardDistTxt, { color: connColor }]}>{distLabel}</Text>
                                </View>
                              )}
                            </TouchableOpacity>
                          );
                        }

                        if (item.kind === 'workshop') {
                          const w = item.data as EVWorkshop;
                          const color = '#22C55E';
                          return (
                            <TouchableOpacity key={w.id} style={s.nearbyCard} onPress={() => { setSelectedServicePOI({ kind: 'workshop', item: w }); cameraRef.current?.setCamera({ centerCoordinate: [w.coordinates.longitude, w.coordinates.latitude], zoomLevel: 15, animationDuration: 600 }); }} activeOpacity={0.75}>
                              <View style={[s.nearbyCardIconWrap, { backgroundColor: color + '22' }]}>
                                <MaterialCommunityIcons name="wrench" size={14} color={color} />
                              </View>
                              <Text style={s.nearbyCardName} numberOfLines={2}>{w.name}</Text>
                              <Text style={s.nearbyCardMeta} numberOfLines={1}>{w.isEvCertified ? 'EV Certified' : 'Workshop'}</Text>
                              {distLabel && (
                                <View style={s.nearbyCardDistRow}>
                                  <MaterialCommunityIcons name="map-marker" size={10} color={color} />
                                  <Text style={[s.nearbyCardDistTxt, { color }]}>{distLabel}</Text>
                                </View>
                              )}
                            </TouchableOpacity>
                          );
                        }

                        const s2 = item.data as TyreShop;
                        const color = '#F97316';
                        const meta  = s2.serviceTypes[0] ?? 'Tyre Shop';
                        return (
                          <TouchableOpacity key={s2.id} style={s.nearbyCard} onPress={() => { setSelectedServicePOI({ kind: 'tyre_shop', item: s2 }); cameraRef.current?.setCamera({ centerCoordinate: [s2.coordinates.longitude, s2.coordinates.latitude], zoomLevel: 15, animationDuration: 600 }); }} activeOpacity={0.75}>
                            <View style={[s.nearbyCardIconWrap, { backgroundColor: color + '22' }]}>
                              <MaterialCommunityIcons name="car-tire-alert" size={14} color={color} />
                            </View>
                            <Text style={s.nearbyCardName} numberOfLines={2}>{s2.name}</Text>
                            <Text style={s.nearbyCardMeta} numberOfLines={1}>{meta}</Text>
                            {distLabel && (
                              <View style={s.nearbyCardDistRow}>
                                <MaterialCommunityIcons name="map-marker" size={10} color={color} />
                                <Text style={[s.nearbyCardDistTxt, { color }]}>{distLabel}</Text>
                              </View>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                    {!nearbyAtEnd && (
                      <LinearGradient
                        colors={['transparent', C.card]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={s.nearbyFadeMask}
                        pointerEvents="none"
                      />
                    )}
                  </View>
                );
              })()}

              {/* 4th — Filter button (last in column-reverse = visually topmost) */}
              <View style={s.layersRow}>
                <TouchableOpacity style={[s.layersBtn, activeFilters.size > 0 && s.layersBtnActive]} onPress={() => setLayersVisible(true)}>
                  <MaterialCommunityIcons name="tune-variant" size={15} color={activeFilters.size > 0 ? C.onAccent : C.textSub} />
                  <Text style={[s.layersBtnTxt, activeFilters.size > 0 && s.layersBtnTxtActive]}>Filter</Text>
                  {activeFilters.size > 0 && (
                    <View style={s.layersBadge}>
                      <Text style={s.layersBadgeTxt}>{activeFilters.size}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            </SafeAreaView>

        </View>
      )}

      {/* ── Route summary panel ─────────────────────────────────────────────── */}
      {!isNavigating && (loading || analysis || routeLine.length > 1) && (
        <View style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]} pointerEvents="box-none">
          <View style={s.bottomPanel}>
            <View style={s.routeHeader}>
              <Text style={s.routeDestLabel} numberOfLines={1}>{destination?.label ?? 'Route'}</Text>
              <TouchableOpacity onPress={() => { setDestination(null); setDestText(''); setAnalysis(null); setRouteLine([]); setDestinationCharger(null); }} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={18} color={C.textMuted} />
              </TouchableOpacity>
            </View>
          {loading ? (
            <View style={s.loadingRow}>
              <ActivityIndicator color={C.accentFg} />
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
                    <View style={[s.stepDot, { backgroundColor: C.accent }]} />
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
            <>
              <TouchableOpacity style={s.startBtn} onPress={handleStartNavigation}>
                <Text style={s.startBtnTxt}>Start Navigation</Text>
              </TouchableOpacity>
            </>
          ) : null}
          </View>
        </View>
      )}

      </View>{/* ── end mapContainer ─────────────────────────────────────────────── */}

      {/* ── Floating session banner (active charge, not navigating) ─────────── */}
      {activeChargerSession && !isNavigating && (
        <View style={[s.sessionBanner, { backgroundColor: C.card, borderColor: C.border }]}>
          <View style={[s.sessionBannerIcon, { backgroundColor: C.accent + '22' }]}>
            <MaterialCommunityIcons name="lightning-bolt" size={18} color={C.accentFg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.sessionBannerName, { color: C.accentFg }]} numberOfLines={1}>
              {activeChargerSession.chargerName}
            </Text>
            <Text style={[s.sessionBannerSub, { color: C.textMuted }]}>Charging · {fmtElapsed(elapsedSec)}</Text>
          </View>
          <TouchableOpacity
            style={[s.stopChargingBtn, { backgroundColor: C.red }]}
            onPress={() => setEndSessionVisible(true)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="stop" size={13} color="#fff" />
            <Text style={s.stopChargingTxt}>Stop</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── Arrival prompt modal ──────────────────────────────────────────────── */}
      <Modal
        visible={arrivalModalVisible}
        animationType="fade"
        transparent
        presentationStyle="overFullScreen"
        onRequestClose={() => setArrivalModalVisible(false)}
      >
        <View style={s.arrivalOverlay}>
          <View style={[s.arrivalCard, { backgroundColor: C.card, borderColor: C.border }]}>
            <View style={[s.arrivalIconWrap, { backgroundColor: C.accent + '22' }]}>
              <MaterialCommunityIcons name="map-marker-check" size={32} color={C.accentFg} />
            </View>
            <Text style={[s.arrivalTitle, { color: C.text }]}>You've arrived!</Text>
            <Text style={[s.arrivalCharger, { color: C.accentFg }]} numberOfLines={2}>
              {destinationCharger?.name ?? destination?.label ?? 'Your destination'}
            </Text>
            <Text style={[s.arrivalHint, { color: C.textMuted }]}>
              Would you like to start a charging session?
            </Text>
            <TouchableOpacity
              style={[s.arrivalStartBtn, { backgroundColor: C.accent }]}
              onPress={() => {
                setArrivalModalVisible(false);
                if (destinationCharger) {
                  startChargerSession(destinationCharger.id, destinationCharger.name);
                }
              }}
              activeOpacity={0.85}
            >
              <MaterialCommunityIcons name="lightning-bolt" size={16} color={C.onAccent} />
              <Text style={[s.arrivalStartTxt, { color: C.onAccent }]}>Start Charging</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.arrivalDismissBtn, { borderColor: C.border }]}
              onPress={() => setArrivalModalVisible(false)}
              activeOpacity={0.7}
            >
              <Text style={[s.arrivalDismissTxt, { color: C.textMuted }]}>Not Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── End session modal ─────────────────────────────────────────────────── */}
      <Modal visible={endSessionVisible} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={() => setEndSessionVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setEndSessionVisible(false)} />
          <View style={[s.endModal, { backgroundColor: C.card, borderColor: C.border }]}>
            <View style={[s.endModalHandle, { backgroundColor: C.border }]} />
            <Text style={[s.endModalTitle, { color: C.text }]}>End Charging Session</Text>

            {/* Charger (read-only) */}
            <View style={[s.endModalRow, { backgroundColor: C.surface, borderColor: C.border }]}>
              <MaterialCommunityIcons name="map-marker" size={15} color={C.accentFg} />
              <Text style={[s.endModalFixed, { color: C.text }]} numberOfLines={1}>
                {activeChargerSession?.chargerName ?? ''}
              </Text>
            </View>

            {/* Duration hint */}
            {activeChargerSession && (
              <Text style={[s.endModalHint, { color: C.textMuted }]}>
                Duration: {fmtElapsed(elapsedSec)}  ·  Started {new Date(activeChargerSession.startTime).toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            )}

            {/* Connector chips */}
            <Text style={[s.endModalLabel, { color: C.textMuted }]}>Connector Type</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['CCS', 'Type2', 'CHAdeMO'] as const).map(ct => (
                <TouchableOpacity
                  key={ct}
                  style={[s.connChip, { borderColor: sessionConnector === ct ? C.accentFg : C.border, backgroundColor: sessionConnector === ct ? C.accentFg + '22' : C.surface, flex: 1 }]}
                  onPress={() => setSessionConnector(ct)}
                >
                  <Text style={[s.connChipTxt, { color: sessionConnector === ct ? C.accentFg : C.textMuted }]}>{ct}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* kWh + Cost */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[s.endModalLabel, { color: C.textMuted }]}>kWh Added *</Text>
                <View style={[s.endModalRow, { backgroundColor: C.surface, borderColor: C.border }]}>
                  <TextInput
                    style={[s.endModalInput, { color: C.text }]}
                    placeholder="e.g. 25.5"
                    placeholderTextColor={C.textMuted}
                    keyboardType="decimal-pad"
                    value={sessionKwhText}
                    onChangeText={setSessionKwhText}
                  />
                  <Text style={[s.endModalUnit, { color: C.textMuted }]}>kWh</Text>
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.endModalLabel, { color: C.textMuted }]}>Cost (optional)</Text>
                <View style={[s.endModalRow, { backgroundColor: C.surface, borderColor: C.border }]}>
                  <Text style={[s.endModalUnit, { color: C.textMuted }]}>RM</Text>
                  <TextInput
                    style={[s.endModalInput, { color: C.text }]}
                    placeholder="0.00"
                    placeholderTextColor={C.textMuted}
                    keyboardType="decimal-pad"
                    value={sessionCostText}
                    onChangeText={setSessionCostText}
                  />
                </View>
              </View>
            </View>

            {/* Distance */}
            <Text style={[s.endModalLabel, { color: C.textMuted }]}>
              km Driven <Text style={{ opacity: 0.5, fontWeight: '400' }}>(optional · used for efficiency stats)</Text>
            </Text>
            <View style={[s.endModalRow, { backgroundColor: C.surface, borderColor: C.border }]}>
              <MaterialCommunityIcons name="road-variant" size={15} color={C.textMuted} />
              <TextInput
                style={[s.endModalInput, { color: C.text }]}
                placeholder="150"
                placeholderTextColor={C.textMuted}
                keyboardType="decimal-pad"
                value={sessionDistText}
                onChangeText={setSessionDistText}
              />
              <Text style={[s.endModalUnit, { color: C.textMuted }]}>km</Text>
            </View>

            <TouchableOpacity style={[s.endModalSaveBtn, { backgroundColor: C.accent }]} onPress={handleSaveSession}>
              <MaterialCommunityIcons name="check" size={16} color={C.onAccent} />
              <Text style={[s.endModalSaveTxt, { color: C.onAccent }]}>Save Session</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Layers bottom sheet ──────────────────────────────────────────────── */}
      <Modal visible={layersVisible} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={() => setLayersVisible(false)}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setLayersVisible(false)} />
        <View style={[s.layersSheet, { backgroundColor: C.card, borderColor: C.border }]}>
          <View style={[s.layersHandle, { backgroundColor: C.border }]} />
          <Text style={[s.layersTitle, { color: C.text }]}>Map Filter</Text>

          {/* Charger Types */}
          <Text style={[s.layersSectionLabel, { color: C.textMuted }]}>Charger Type</Text>
          {([
            { key: 'dcfast',   label: 'DC Fast',  sub: 'CCS · CHAdeMO · Tesla', color: '#C1FF72', icon: 'lightning-bolt' },
            { key: 'ac',       label: 'AC',        sub: 'Type 2 · Type 1',       color: '#FFFFFF', icon: 'power-plug' },
            { key: 'regional', label: 'Regional',  sub: 'GB/T · Other',          color: '#FBBF24', icon: 'lightning-bolt-outline' },
          ] as const).map(item => (
            <TouchableOpacity key={item.key} style={s.layersRow2} onPress={() => toggleFilter(item.key as FilterKey)} activeOpacity={0.7}>
              <View style={[s.layersDot, { backgroundColor: item.color }]}>
                <MaterialCommunityIcons name={item.icon} size={11} color="#080808" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.layersItemLabel, { color: C.text }]}>{item.label}</Text>
                <Text style={[s.layersItemSub, { color: C.textMuted }]}>{item.sub}</Text>
              </View>
              <View style={[s.layersToggle, activeFilters.has(item.key as FilterKey) && { backgroundColor: C.accent, borderColor: C.accent }]}>
                {activeFilters.has(item.key as FilterKey) && <MaterialCommunityIcons name="check" size={13} color={C.onAccent} />}
              </View>
            </TouchableOpacity>
          ))}

          {/* Services */}
          <View style={[s.layersDividerH, { backgroundColor: C.border }]} />
          <Text style={[s.layersSectionLabel, { color: C.textMuted }]}>Services</Text>
          {([
            { key: 'workshops',  label: 'EV Workshops',  sub: 'Certified EV service centres', color: '#1D4ED8', icon: 'wrench' },
            { key: 'tyre_shops', label: 'Tyre Shops',    sub: 'EV-specialist tyre services',  color: '#7C3AED', icon: 'car-tire-alert' },
          ] as const).map(item => (
            <TouchableOpacity key={item.key} style={s.layersRow2} onPress={() => toggleFilter(item.key as FilterKey)} activeOpacity={0.7}>
              <View style={[s.layersDot, { backgroundColor: item.color }]}>
                <MaterialCommunityIcons name={item.icon} size={11} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.layersItemLabel, { color: C.text }]}>{item.label}</Text>
                <Text style={[s.layersItemSub, { color: C.textMuted }]}>{item.sub}</Text>
              </View>
              <View style={[s.layersToggle, activeFilters.has(item.key as FilterKey) && { backgroundColor: C.accent, borderColor: C.accent }]}>
                {activeFilters.has(item.key as FilterKey) && <MaterialCommunityIcons name="check" size={13} color={C.onAccent} />}
              </View>
            </TouchableOpacity>
          ))}

          {activeFilters.size > 0 && (
            <TouchableOpacity style={[s.layersClearBtn, { borderColor: C.border }]} onPress={() => { setActiveFilters(new Set()); setLayersVisible(false); }}>
              <Text style={[s.layersClearTxt, { color: C.textMuted }]}>Clear all filters</Text>
            </TouchableOpacity>
          )}
        </View>
      </Modal>

      {/* ── Priority 3: Charger info sheet ───────────────────────────────────── */}
      {selectedCharger && (
        <View style={s.overlay}>
          {/* Backdrop tap to dismiss */}
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setSelectedCharger(null)}
          />
          <View style={s.chargerSheet}>
            <View style={s.sheetHandle} />

            <View style={s.sheetHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.sheetName} numberOfLines={2}>{selectedCharger.name}</Text>
                {!!selectedCharger.address && (
                  <Text style={s.sheetAddr} numberOfLines={2}>{selectedCharger.address}</Text>
                )}
              </View>
              <View style={[s.statusBadge, { borderColor: STATUS_COLORS[selectedCharger.status] + '66' }]}>
                <View style={[s.statusDot, { backgroundColor: STATUS_COLORS[selectedCharger.status] }]} />
                <Text style={[s.statusTxt, { color: STATUS_COLORS[selectedCharger.status] }]}>
                  {selectedCharger.status === 'available' ? 'Available'
                   : selectedCharger.status === 'occupied' ? 'Occupied'
                   : selectedCharger.status === 'offline'  ? 'Offline'
                   : 'Unknown'}
                </Text>
              </View>
            </View>

            {selectedCharger.connectors.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.connectorScroll}>
                <View style={{ flexDirection: 'row', gap: 8, paddingRight: 4 }}>
                  {selectedCharger.connectors.map((con, i) => (
                    <View key={i} style={s.connectorPill}>
                      <Text style={s.connectorPillType}>{con.type}</Text>
                      {con.powerKw > 0 && (
                        <Text style={s.connectorPillPower}>{con.powerKw} kW</Text>
                      )}
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}

            {!!selectedCharger.operator && (
              <View style={s.sheetInfoRow}>
                <MaterialCommunityIcons name="lightning-bolt-circle" size={14} color={C.textMuted} />
                <Text style={s.sheetInfoTxt}>{selectedCharger.operator}</Text>
              </View>
            )}
            {!!selectedCharger.pricing && (
              <View style={s.sheetInfoRow}>
                <MaterialCommunityIcons name="cash" size={14} color={C.textMuted} />
                <Text style={s.sheetInfoTxt}>{selectedCharger.pricing}</Text>
              </View>
            )}

            <View style={s.sheetBtnRow}>
              <TouchableOpacity style={s.sheetCloseBtn} onPress={() => setSelectedCharger(null)}>
                <Text style={s.sheetCloseTxt}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.sheetNavBtn}
                onPress={() => {
                  setDestination({ label: selectedCharger.name, coordinates: selectedCharger.coordinates });
                  setDestText(selectedCharger.name);
                  setDestinationCharger(selectedCharger);
                  setSelectedCharger(null);
                }}
              >
                <MaterialCommunityIcons name="navigation" size={15} color="#000" />
                <Text style={s.sheetNavTxt}>Navigate Here</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* ── Service POI sheet (workshop / tyre shop) ─────────────────────────── */}
      {selectedServicePOI && (() => {
        const poi = selectedServicePOI.item;
        const isWorkshop = selectedServicePOI.kind === 'workshop';
        const color      = isWorkshop ? '#22C55E' : '#F97316';
        const icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] = isWorkshop ? 'wrench' : 'car-tire-alert';
        const distKm  = userLocation ? haversineKm(userLocation, poi.coordinates) : null;
        const distLabel = distKm != null
          ? (distKm < 1 ? `${Math.round(distKm * 1000)} m away` : `${distKm.toFixed(1)} km away`)
          : null;
        const workshopPOI = isWorkshop ? (poi as EVWorkshop) : null;
        return (
          <View style={s.overlay}>
            <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setSelectedServicePOI(null)} />
            <View style={s.chargerSheet}>
              <View style={s.sheetHandle} />
              <View style={s.sheetHeaderRow}>
                <View style={[s.sheetIconCircle, { backgroundColor: color + '22' }]}>
                  <MaterialCommunityIcons name={icon} size={22} color={color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.sheetName} numberOfLines={2}>{poi.name}</Text>
                  {!!poi.address && <Text style={s.sheetAddr} numberOfLines={2}>{poi.address}</Text>}
                </View>
                {workshopPOI?.isEvCertified && (
                  <View style={[s.statusBadge, { borderColor: '#22C55E66' }]}>
                    <View style={[s.statusDot, { backgroundColor: '#22C55E' }]} />
                    <Text style={[s.statusTxt, { color: '#22C55E' }]}>EV Certified</Text>
                  </View>
                )}
              </View>
              {(distLabel || poi.phone) && (
                <View style={s.sheetInfoRow}>
                  {distLabel && (
                    <View style={s.sheetInfoChip}>
                      <MaterialCommunityIcons name="map-marker" size={13} color={C.textMuted} />
                      <Text style={s.sheetInfoTxt}>{distLabel}</Text>
                    </View>
                  )}
                  {poi.phone && (
                    <View style={s.sheetInfoChip}>
                      <MaterialCommunityIcons name="phone" size={13} color={C.textMuted} />
                      <Text style={s.sheetInfoTxt}>{poi.phone}</Text>
                    </View>
                  )}
                </View>
              )}
              <TouchableOpacity
                style={s.sheetNavBtn}
                onPress={() => {
                  setDestination({ label: poi.name, coordinates: poi.coordinates });
                  setDestText(poi.name);
                  setSelectedServicePOI(null);
                }}
              >
                <MaterialCommunityIcons name="navigation" size={15} color="#000" />
                <Text style={s.sheetNavTxt}>Navigate Here</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })()}
    </View>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },

    mapContainer: { flex: 1 },

    navSubTabBar:       { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8, gap: 8, borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.bg },
    navSubTabBarFloat:  { position: 'absolute', left: 12, flexDirection: 'row', gap: 6, zIndex: 20 },
    navSubTab:          { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 9999, borderWidth: 1, borderColor: C.border, backgroundColor: C.card + 'E8' },
    navSubTabActive:    { backgroundColor: C.accent, borderColor: C.accent },
    navSubTabTxt:       { fontSize: 12, fontWeight: '600', color: C.textSub },
    navSubTabTxtActive: { color: C.onAccent },

    searchPanel: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 10, padding: 12, gap: 8, flexDirection: 'column-reverse' },

    inlineTabBar:     { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.border, paddingBottom: 24, paddingTop: 8 },
    tabItem:          { flex: 1, alignItems: 'center', gap: 4 },
    tabIconWrap:      { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    tabIconWrapActive:{ backgroundColor: C.accentDim },
    tabLabel:         { fontSize: 10, fontWeight: '600', color: C.textMuted },
    tabLabelActive:   { color: C.accentFg },

    inputCard:    { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
    inputRow:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
    inputDivider: { height: 1, backgroundColor: C.border, marginLeft: 36 },
    dot:          { width: 10, height: 10, borderRadius: 5, backgroundColor: C.accent },
    originText:   { flex: 1, fontSize: 14, color: C.textSub },
    destInput:    { flex: 1, fontSize: 14, color: C.text },
    swapBtn:      { padding: 4 },

    dropdown:    { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
    dropItem:    { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13 },
    dropDivider: { borderBottomWidth: 1, borderBottomColor: C.border },
    dropText:    { flex: 1, fontSize: 13, color: C.text },

    recentHeader: {
      fontSize: 10,
      fontWeight: '700',
      color: C.textMuted,
      paddingHorizontal: 13,
      paddingTop: 10,
      paddingBottom: 2,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
    },

    layersRow:        { paddingHorizontal: 16, paddingVertical: 6 },
    layersBtn:        { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
    layersBtnActive:  { backgroundColor: C.accent, borderColor: C.accent },
    layersBtnTxt:     { fontSize: 13, fontWeight: '600', color: C.textSub },
    layersBtnTxtActive: { color: C.onAccent },
    layersBadge:      { width: 18, height: 18, borderRadius: 9, backgroundColor: C.onAccent, alignItems: 'center', justifyContent: 'center' },
    layersBadgeTxt:   { fontSize: 10, fontWeight: '800', color: C.accent },

    layersSheet:      { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: 20, paddingBottom: 36, gap: 4 },
    layersHandle:     { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 8 },
    layersTitle:      { fontSize: 17, fontWeight: '800', marginBottom: 12 },
    layersSectionLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 4, marginBottom: 8 },
    layersDividerH:   { height: 1, marginVertical: 12 },
    layersRow2:       { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
    layersDot:        { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    layersItemLabel:  { fontSize: 14, fontWeight: '600' },
    layersItemSub:    { fontSize: 12, marginTop: 1 },
    layersToggle:     { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
    layersClearBtn:   { marginTop: 16, borderWidth: 1, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
    layersClearTxt:   { fontSize: 13, fontWeight: '600' },

    destMarker:  { width: 16, height: 16, borderRadius: 8, backgroundColor: C.red, borderWidth: 2.5, borderColor: '#fff' },
    stopMarker:  { width: 26, height: 26, borderRadius: 13, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' },

    // Priority 2: recenter button
    recenterBtn: {
      position: 'absolute',
      right: 16,
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.card,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 15,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 5,
    },

    bottomPanel: { backgroundColor: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, borderColor: C.border, padding: 16, paddingBottom: Platform.OS === 'ios' ? 30 : 16 },

    routeHeader:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    routeDestLabel:  { flex: 1, fontSize: 14, fontWeight: '600', color: C.text, marginRight: 8 },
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

    chargeTime:       { fontSize: 12, fontWeight: '700', color: C.text },
    chargeAdded:      { fontSize: 11, color: C.accentFg },
    stopPrice:        { fontSize: 11, color: C.yellow, marginTop: 2 },
    addStopBtn:       { borderWidth: 1, borderColor: C.yellow, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, minWidth: 72, alignItems: 'center' },
    addStopBtnActive: { backgroundColor: C.yellow, borderColor: C.yellow },
    addStopTxt:       { fontSize: 11, fontWeight: '700', color: C.yellow },
    addStopTxtActive: { color: '#000' },

    startBtn:    { backgroundColor: C.accent, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
    startBtnTxt: { fontSize: 16, fontWeight: '800', color: C.onAccent },

    maneuverBanner:    { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20, backgroundColor: 'rgba(15,17,30,0.95)' },
    maneuverInner:     { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
    maneuverIconWrap:  { width: 56, height: 56, borderRadius: 14, backgroundColor: '#1E82E0', alignItems: 'center', justifyContent: 'center' },
    maneuverInfo:      { flex: 1 },
    maneuverDist:      { fontSize: 22, fontWeight: '800', color: '#fff', lineHeight: 26 },
    maneuverStreet:    { fontSize: 14, color: '#c8cad8', marginTop: 2 },
    maneuverNext:      { alignItems: 'center', gap: 2 },
    maneuverNextLabel: { fontSize: 10, color: '#4b4f6a', fontWeight: '600' },

    navHUD:     { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, borderColor: C.border, padding: 16 },
    navStats:   { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
    navStat:    { flex: 1, alignItems: 'center' },
    navVal:     { fontSize: 20, fontWeight: '800', color: C.text, marginBottom: 3 },
    navLabel:   { fontSize: 10, color: C.textMuted },
    navDivider: { width: 1, height: 36, backgroundColor: C.border },
    navDest:    { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 3 },
    // Priority 1: nav button row wraps End + Mute
    navBtnRow:  { flexDirection: 'row', gap: 10, alignItems: 'center' },
    endNavBtn:  { backgroundColor: C.red, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
    endNavTxt:  { fontSize: 16, fontWeight: '800', color: '#fff' },
    muteBtn:    { width: 46, height: 46, borderRadius: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },

    // Priority 3: charger info sheet
    overlay: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.45)',
      zIndex: 30,
      justifyContent: 'flex-end',
    },
    chargerSheet: {
      backgroundColor: C.card,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      paddingBottom: Platform.OS === 'ios' ? 36 : 24,
      borderTopWidth: 1,
      borderColor: C.border,
    },
    sheetHandle:    { width: 36, height: 4, borderRadius: 2, backgroundColor: C.border, alignSelf: 'center', marginBottom: 16 },
    sheetHeaderRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
    sheetIconCircle: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
    sheetName:      { fontSize: 16, fontWeight: '800', color: C.text, marginBottom: 3 },
    sheetAddr:      { fontSize: 12, color: C.textMuted, lineHeight: 17 },
    statusBadge:    { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, borderWidth: 1 },
    statusDot:      { width: 7, height: 7, borderRadius: 3.5 },
    statusTxt:      { fontSize: 12, fontWeight: '700' },
    connectorScroll:   { marginBottom: 14 },
    connectorPill:     { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    connectorPillType: { fontSize: 12, fontWeight: '700', color: C.text },
    connectorPillPower:{ fontSize: 11, color: C.textMuted },
    sheetInfoRow:   { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    sheetInfoChip:  { flexDirection: 'row', alignItems: 'center', gap: 4 },
    sheetInfoTxt:   { fontSize: 13, color: C.textSub },
    sheetBtnRow:    { flexDirection: 'row', gap: 10, marginTop: 18 },
    sheetCloseBtn:  { flex: 1, paddingVertical: 13, borderRadius: 14, borderWidth: 1, borderColor: C.border, alignItems: 'center' },
    sheetCloseTxt:  { fontSize: 15, fontWeight: '700', color: C.text },
    sheetNavBtn:    { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 14, backgroundColor: C.accent },
    sheetNavTxt:    { fontSize: 15, fontWeight: '800', color: '#000' },

    // Charging inline rows (inside route panel / nav HUD)
    chargingRow:      { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, marginBottom: 10 },
    chargingRowTxt:   { fontSize: 13, fontWeight: '700' },
    chargingRowSub:   { fontSize: 11, marginTop: 1, opacity: 0.85 },
    startChargingBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
    startChargingTxt: { fontSize: 12, fontWeight: '800' },
    stopChargingBtn:  { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
    stopChargingTxt:  { fontSize: 12, fontWeight: '800', color: '#fff' },

    // Floating session banner
    sessionBanner: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      paddingBottom: Platform.OS === 'ios' ? 30 : 14,
      borderTopWidth: 1,
      zIndex: 20,
    },
    sessionBannerIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    sessionBannerName: { fontSize: 13, fontWeight: '700' },
    sessionBannerSub:  { fontSize: 11, marginTop: 1 },

    // Arrival modal
    arrivalOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 32 },
    arrivalCard:      { width: '100%', borderRadius: 24, borderWidth: 1, padding: 28, alignItems: 'center', gap: 12 },
    arrivalIconWrap:  { width: 68, height: 68, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    arrivalTitle:     { fontSize: 22, fontWeight: '800' },
    arrivalCharger:   { fontSize: 15, fontWeight: '700', textAlign: 'center' },
    arrivalHint:      { fontSize: 13, textAlign: 'center', lineHeight: 19, marginTop: 2 },
    arrivalStartBtn:  { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 14, marginTop: 8 },
    arrivalStartTxt:  { fontSize: 16, fontWeight: '800' },
    arrivalDismissBtn:{ width: '100%', height: 46, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    arrivalDismissTxt:{ fontSize: 15, fontWeight: '600' },

    // End session modal
    endModal:         { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: 20, paddingBottom: 36, gap: 12 },
    endModalHandle:   { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
    endModalTitle:    { fontSize: 17, fontWeight: '800' },
    endModalHint:     { fontSize: 12, marginTop: -4 },
    endModalLabel:    { fontSize: 12, fontWeight: '600' },
    endModalRow:      { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
    endModalFixed:    { flex: 1, fontSize: 14, fontWeight: '600' },
    endModalInput:    { flex: 1, fontSize: 14 },
    endModalUnit:     { fontSize: 12 },
    connChip:         { alignItems: 'center', paddingVertical: 9, borderRadius: 10, borderWidth: 1 },
    connChipTxt:      { fontSize: 13, fontWeight: '700' },
    endModalSaveBtn:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 14, marginTop: 4 },
    endModalSaveTxt:  { fontSize: 15, fontWeight: '800' },

    nearbyWrapper:       { position: 'relative' },
    nearbyScroll:        { flexGrow: 0 },
    nearbyScrollContent: { paddingRight: 48, gap: 8 },
    nearbyCard:          { width: 155, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 12, gap: 4 },
    nearbyCardIconWrap:  { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
    nearbyCardName:      { fontSize: 13, fontWeight: '600', color: C.text, lineHeight: 17 },
    nearbyCardMeta:      { fontSize: 11, color: C.textMuted },
    nearbyCardDistRow:   { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
    nearbyCardDistTxt:   { fontSize: 11, fontWeight: '600' },
    nearbyFadeMask:      { position: 'absolute', right: 0, top: 0, bottom: 0, width: 56, pointerEvents: 'none' },
  });
}
