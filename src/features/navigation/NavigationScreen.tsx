import React, { useRef, useState, useEffect } from 'react';
import type { AppTab } from '../../navigation/AppNavigator';

const TAB_BAR_HEIGHT = 96;

import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ActivityIndicator, ScrollView, Keyboard, Platform, Alert,
  Modal, KeyboardAvoidingView, useColorScheme,
} from 'react-native';
import { uuidv4 } from '../../core/utils';
import { useKeepAwake } from 'expo-keep-awake';
import Mapbox, { Camera, UserTrackingMode } from '@rnmapbox/maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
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
import { confirmDistance } from '../../core/utils/confirmDistance';
import { DARK } from '../../theme/themes';
import type { ColorSet } from '../../theme/themes';

// Brand: black / white / lime only. Depth comes from tone + a soft lift over the map, not
// borders. Dark: cards are C.card; light: the page/map is white so cards drop to C.surface and
// anything nested goes back to white. (Same system as Analytics and Community.)
const cardBg  = (C: ColorSet) => (C === DARK ? C.card : C.surface);
const innerBg = (C: ColorSet) => (C === DARK ? C.surface : C.card);

// Map pin colours are semantic (charger type / status), shared by the pins, the nearby
// cards and the filter sheet so they always match.
const PIN_DC       = '#C1FF72';
const PIN_AC       = '#FFFFFF';
const PIN_REGIONAL = '#FBBF24';
const PIN_OFFLINE  = '#6B7280';
const PIN_SERVICE  = '#1A1A1A';   // workshops + tyre shops: dark rounded squares, not charger circles
const PIN_INK      = '#111111';
const CHARGER_CLUSTER_RADIUS = 80;   // px; larger = fewer, bigger clusters
const CLUSTER_DISC_RADIUS = 20;      // px; every cluster marker is the same size, the number carries the count
const SERVICE_CLUSTER_RADIUS = 50;   // px; workshops / tyre shops cluster tighter than chargers
type MapSourcePress = { features: Array<{ properties?: Record<string, unknown> | null; geometry: { type: string; coordinates?: unknown } }> };
const ARRIVAL_PROMPT_RADIUS_KM = 0.15; // ending navigation within this distance counts as arriving

const DAY_STYLE    = 'mapbox://styles/mapbox/light-v11';
const NIGHT_STYLE  = 'mapbox://styles/mapbox/dark-v11';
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
  const insets = useSafeAreaInsets();
  const s = React.useMemo(() => makeStyles(C, insets), [C, insets]);

  const cameraRef   = useRef<Camera>(null);
  const chargerSourceRef  = useRef<Mapbox.ShapeSource>(null);
  const serviceSourceRef  = useRef<Mapbox.ShapeSource>(null);
  const inputRef    = useRef<TextInput>(null);

  const userLocation       = useStore(st => st.userLocation);
  const vehicle            = useStore(st => st.vehicle);
  const vehicleBatteries   = useStore(st => st.vehicleBatteries);
  const _batteryPct        = useStore(st => st.batteryPct);
  const setBatteryPct      = useStore(st => st.setBatteryPct);
  const setVehicleBattery  = useStore(st => st.setVehicleBattery);
  // Use per-vehicle battery level so arrival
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

  const colorScheme = useColorScheme();
  const [mapStyle, setMapStyle] = useState(colorScheme === 'dark' ? NIGHT_STYLE : isDay() ? DAY_STYLE : NIGHT_STYLE);

  useEffect(() => {
    setMapStyle(colorScheme === 'dark' ? NIGHT_STYLE : isDay() ? DAY_STYLE : NIGHT_STYLE);
  }, [colorScheme]);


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
  const [navFollowing,        setNavFollowing]        = useState(true);
  const [mapPannedAway,       setMapPannedAway]       = useState(false);
  const [navHudHeight,        setNavHudHeight]        = useState(200);
  const [routePanelH,         setRoutePanelH]         = useState(0);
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
  const searchAbortRef     = useRef<AbortController | null>(null);
  const routeAbortRef      = useRef<{ aborted: boolean } | null>(null);
  const prevLocRef         = useRef<{ loc: typeof userLocation; ts: number } | null>(null);
  const offRouteCountRef   = useRef(0);
  const lastRerouteRef     = useRef(0);
  const rerouteRef         = useRef<(() => Promise<void>) | undefined>(undefined);
  const initialCenteredRef = useRef(false);
  const [userHeading, setUserHeading] = useState(0);
  const mapLoadedRef        = useRef(false);
  const lastTrafficRefresh  = useRef(0);
  const remainingRouteRef   = useRef<Coordinates[]>([]);

  // Refs for stale-closure fixes (BUG-26, BUG-42, BUG-43, BUG-27)
  const nearbyChargersRef        = useRef(nearbyChargers);
  const routeLineRef             = useRef(routeLine);
  const arrivalChargerRef        = useRef<EVCharger | null>(null);
  const activeChargerSessionRef  = useRef(activeChargerSession);
  const routeStepsRef            = useRef(routeSteps);
  const currentStepIdxRef        = useRef(currentStepIdx);

  const [keyboardOffset, setKeyboardOffset] = useState(0);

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

  // Sync refs so stale-closure effects always read the latest values
  useEffect(() => { nearbyChargersRef.current = nearbyChargers; }, [nearbyChargers]);
  useEffect(() => { routeLineRef.current = routeLine; }, [routeLine]);
  useEffect(() => { activeChargerSessionRef.current = activeChargerSession; }, [activeChargerSession]);
  useEffect(() => { routeStepsRef.current = routeSteps; }, [routeSteps]);
  useEffect(() => { currentStepIdxRef.current = currentStepIdx; }, [currentStepIdx]);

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
    getRecentDestinations().then(setRecentDests).catch(() => {});
  }, []);

  // Consume pendingNavTarget set by other screens
  useEffect(() => {
    if (!pendingNavTarget) return;
    setDestination(pendingNavTarget);
    setDestText(pendingNavTarget.label);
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

  // Fit the camera to a set of points, keeping them clear of the status bar, the locate
  // button and the bottom panel (bottomPx = that panel's measured height).
  function fitToPoints(points: Coordinates[], bottomPx: number, duration = 700) {
    if (points.length < 2) return;
    const lngs = points.map(p => p.longitude);
    const lats = points.map(p => p.latitude);
    const ne: [number, number] = [Math.max(...lngs), Math.max(...lats)];
    const sw: [number, number] = [Math.min(...lngs), Math.min(...lats)];
    cameraRef.current?.fitBounds(ne, sw, [insets.top + 72, 36, bottomPx + 28, 36], duration);
  }

  // Route preview: frame the whole route (not just its two ends) above the summary panel.
  // Runs again when the panel's height settles (loading -> loaded, charge stop added) and
  // when navigation ends and the preview comes back.
  useEffect(() => {
    if (isNavigating || routeLine.length < 2 || routePanelH === 0) return;
    const pts = [...routeLine];
    if (analysis?.suggestion) pts.push(analysis.suggestion.charger.coordinates);
    fitToPoints(pts, routePanelH);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeLine, analysis, routePanelH, isNavigating]);


  useEffect(() => {
    if (!destination) return;

    const token = { aborted: false };
    routeAbortRef.current = token;

    setLoading(true);
    setAnalysis(null);
    setRouteLine([]);
    setRouteSteps([]);
    setCurrentStepIdx(0);
    setChargeStopIncluded(false);

    const routePromise = getRoute(origin, destination.coordinates);
    const analysisPromise = vehicle
      ? analyzeRoute(origin, destination.coordinates, vehicle, batteryPct, nearbyChargersRef.current)
      : Promise.resolve(null);

    Promise.allSettled([analysisPromise, routePromise]).then(([analysisResult, routeResult]) => {
      if (token.aborted) return;

      const route = routeResult.status === 'fulfilled' ? routeResult.value : null;
      const a = analysisResult.status === 'fulfilled' ? analysisResult.value : null;

      if (routeResult.status === 'rejected') {
        Alert.alert('Route unavailable', 'Could not calculate a route. Check your connection and try again.');
        return;
      }

      setAnalysis(a);
      if (route?.geometry) setRouteLine(route.geometry);
      if (route?.steps)    setRouteSteps(route.steps);
      if (route && route.distanceKm > 0 && route.durationMin > 0) {
        setRouteAvgSpeedKmh(route.distanceKm / route.durationMin * 60);
        setTrafficFactor(route.trafficFactor);
      }
      // With geometry, the effect above frames the route once the panel has its final height.
      if (!route?.geometry || route.geometry.length < 2) {
        const pts: Coordinates[] = [origin, destination.coordinates];
        if (a?.suggestion) pts.push(a.suggestion.charger.coordinates);
        fitToPoints(pts, 320, 800);
      }
    }).finally(() => {
      if (!token.aborted) setLoading(false);
    });

    return () => { token.aborted = true; };
  }, [destination, customOrigin, vehicle, batteryPct]);

  const showWorkshops  = activeFilters.has('workshops');
  const showTyreShops  = activeFilters.has('tyre_shops');
  // Only query OpenStreetMap while the matching filter is on.
  const { workshops }        = useNearbyWorkshops(showWorkshops);
  const { shops: tyreShops } = useNearbyTyreShops(showTyreShops);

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
    if (searchTimeout.current) {
      clearTimeout(searchTimeout.current);
      searchTimeout.current = null;
    }
    searchAbortRef.current?.abort();
    setDestResults([]);
    setDestLoading(false);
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
      // Cancel any previous in-flight request so a slow earlier response
      // cannot overwrite results from a faster later one (BUG-44).
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setDestLoading(true);
      try {
        const results = await searchPlaces(text);
        if (!controller.signal.aborted) setDestResults(results);
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !controller.signal.aborted) setDestResults([]);
      } finally {
        if (!controller.signal.aborted) setDestLoading(false);
      }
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
    saveRecentDest(r).then(() => getRecentDestinations().then(setRecentDests)).catch(() => {});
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

  // Tap on the clustered charger layer: a cluster zooms in to where it breaks apart; a single pin opens the sheet.
  async function handleChargerSourcePress(e: MapSourcePress) {
    const feature = e.features?.[0];
    if (!feature || isNavigating) return;
    if (feature.properties?.cluster) {
      try {
        const zoom = await chargerSourceRef.current?.getClusterExpansionZoom(feature as never);
        const coords = feature.geometry.coordinates as number[];
        cameraRef.current?.setCamera({
          centerCoordinate: [coords[0], coords[1]],
          zoomLevel: Math.min((zoom ?? 12) + 0.5, 17),
          animationDuration: 500,
        });
      } catch { /* tap raced with a source update; ignore */ }
      return;
    }
    if (analysis) return;
    const charger = nearbyChargers.find(c => c.id === feature.properties?.id);
    if (charger) setSelectedCharger(charger);
  }

  // Workshops and tyre shops share ONE clustered source, so the two kinds cluster together instead of
  // stacking on top of each other. Only the kinds whose filter is on are included.
  const servicesGeoJSON = React.useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: [
      ...(showWorkshops ? workshops.map(w => ({
        type: 'Feature' as const, id: `workshop:${w.id}`, properties: { id: w.id, kind: 'workshop' },
        geometry: { type: 'Point' as const, coordinates: [w.coordinates.longitude, w.coordinates.latitude] },
      })) : []),
      ...(showTyreShops ? tyreShops.map(t => ({
        type: 'Feature' as const, id: `tyre:${t.id}`, properties: { id: t.id, kind: 'tyre_shop' },
        geometry: { type: 'Point' as const, coordinates: [t.coordinates.longitude, t.coordinates.latitude] },
      })) : []),
    ],
  }), [workshops, tyreShops, showWorkshops, showTyreShops]);

  async function handleServiceSourcePress(e: MapSourcePress) {
    const feature = e.features?.[0];
    if (!feature) return;
    if (feature.properties?.cluster) {
      if (isNavigating) return;                       // the camera is following the car
      try {
        const zoom = await serviceSourceRef.current?.getClusterExpansionZoom(feature as never);
        const coords = feature.geometry.coordinates as number[];
        cameraRef.current?.setCamera({
          centerCoordinate: [coords[0], coords[1]],
          zoomLevel: Math.min((zoom ?? 12) + 0.5, 17),
          animationDuration: 500,
        });
      } catch { /* tap raced with a source update; ignore */ }
      return;
    }
    const id = feature.properties?.id;
    if (feature.properties?.kind === 'workshop') {
      const w = workshops.find(x => x.id === id);
      if (w) setSelectedServicePOI({ kind: 'workshop', item: w });
    } else {
      const t = tyreShops.find(x => x.id === id);
      if (t) setSelectedServicePOI({ kind: 'tyre_shop', item: t });
    }
  }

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

  // The charger the user is actually heading to. destinationCharger can outlive its trip (only
  // the route panel's close button clears it), so trust it only while it is still the destination.
  const arrivalCharger = React.useMemo(() => {
    if (!destinationCharger || !destination) return null;
    return haversineKm(destinationCharger.coordinates, destination.coordinates) < 0.1 ? destinationCharger : null;
  }, [destinationCharger, destination]);
  useEffect(() => { arrivalChargerRef.current = arrivalCharger; }, [arrivalCharger]);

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

  const routeLineColor = trafficFactor < 1.1 ? '#C1FF72'
    : trafficFactor < 1.3 ? '#F59E0B'
    : '#EF4444';

  // Auto-arrive at 50 m
  useEffect(() => {
    if (!isNavigating || distToDestKm === null) return;
    if (distToDestKm < 0.05) {
      setIsNavigating(false);
      const summary = endTrip();
      if (summary) updateDriverProfile(summary).then(setDriverProfile).catch(() => {});
      if (arrivalChargerRef.current && !activeChargerSessionRef.current) {
        setArrivalModalVisible(true);
      } else {
        Alert.alert('Arrived!', `You have arrived at ${destination?.label ?? 'your destination'}.`);
      }
    }
  }, [distToDestKm, isNavigating]);

  // Advance turn-by-turn step at 30 m
  useEffect(() => {
    if (!isNavigating || !userLocation || routeStepsRef.current.length === 0) return;
    const step = routeStepsRef.current[currentStepIdxRef.current];
    if (!step || currentStepIdxRef.current >= routeStepsRef.current.length - 1) return;
    const dist = haversineKm(userLocation, step.maneuverLocation);
    if (dist < 0.03) setCurrentStepIdx(i => Math.min(i + 1, routeStepsRef.current.length - 1));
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
    if (!isNavigating || !userLocation || routeLineRef.current.length < 2) return;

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
    const currentRouteLine = routeLineRef.current;
    for (let i = 0; i < currentRouteLine.length; i++) {
      const d = haversineKm(currentRouteLine[i], userLocation);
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
        if (!fresh) return;
        setRouteSteps(fresh.steps);
        setTrafficFactor(fresh.trafficFactor);
      }).catch(() => {});
    }
  }, [userLocation, isNavigating]);

  function handleStartNavigation() {
    if (!destination) return;
    setCurrentStepIdx(0);
    setIsNavigating(true);
    setNavFollowing(true);
    setMapPannedAway(false);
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
    setNavFollowing(true);
    setMapPannedAway(false);
    const summary = endTrip();
    if (summary) {
      updateDriverProfile(summary).then(updated => {
        setDriverProfile(updated);
      }).catch(() => {});
    }
    // The route-preview effect re-frames the route now that isNavigating is false.
    // Only offer "Start Charging" if the user actually got there. Ending navigation early,
    // far from the charger, is not an arrival.
    const nearDestination = distToDestKm !== null && distToDestKm < ARRIVAL_PROMPT_RADIUS_KM;
    if (arrivalCharger && nearDestination && !activeChargerSession) {
      setArrivalModalVisible(true);
    }
  }

  function handleRecenterNav() {
    setMapPannedAway(false);
    // Toggling followUserLocation off then back on forces the native camera
    // to resume tracking — a plain setCamera() call is a no-op while
    // followUserLocation is already true.
    setNavFollowing(false);
    requestAnimationFrame(() => setNavFollowing(true));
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
    confirmDistance(kwh, isNaN(dist) || dist <= 0 ? undefined : dist, vehicle?.efficiencyKwhPer100km,
      (km) => saveSession(kwh, isNaN(cost) ? undefined : cost, km));
  }

  function saveSession(kwh: number, cost?: number, distanceKm?: number) {
    if (!activeChargerSession) return;
    addChargingSession({
      id:            uuidv4(),
      chargerId:     activeChargerSession.chargerId,
      chargerName:   activeChargerSession.chargerName,
      startTime:     activeChargerSession.startTime,
      endTime:       new Date().toISOString(),
      kwhAdded:      kwh,
      cost,
      connectorType: sessionConnector,
      distanceKm,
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

  // The map runs full-bleed under the status bar, so the clock/battery colour must follow the MAP
  // (day/night style follows the phone's appearance and the clock), not the app theme toggle.
  // While navigating, the near-black maneuver banner sits at the top, so text is always light.
  const statusBarStyle = isNavigating || mapStyle === NIGHT_STYLE ? 'light' : 'dark';
  // While a route is being planned, previewed or driven, cluster discs step back so they don't compete with it.
  const routeActive = isNavigating || loading || !!analysis || routeLine.length > 1;
  const clusterFade = routeActive ? 0.3 : 1;


  return (
    <View style={s.root}>
      {/* Mounted only while this tab is visible; expo-status-bar merges in mount order, so this wins over the
          app-level StatusBar in App.tsx here and hands control back when the user leaves the tab. */}
      {activeTab === 'Navigation' && <StatusBar style={statusBarStyle} animated />}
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
        onCameraChanged={(state) => {
          if (isNavigating && state.gestures.isGestureActive) {
            setMapPannedAway(true);
          }
        }}
      >
        {isNavigating ? (
          <Camera
            ref={cameraRef}
            followUserLocation={navFollowing}
            followUserMode={UserTrackingMode.FollowWithCourse}
            followZoomLevel={17}
            followPitch={45}
            followHeading={userHeading}
          />
        ) : (
          <Camera
            ref={cameraRef}
            // Explicit false: both <Camera>s share one React slot, and merely dropping the prop after
            // navigation leaves the native camera tracking the user, which makes fitBounds a no-op.
            followUserLocation={false}
            defaultSettings={{
              centerCoordinate: [DEFAULT_REGION.longitude, DEFAULT_REGION.latitude],
              zoomLevel: 11,
            }}
          />
        )}

        {/* UserLocation — puck visible outside navigation; hidden during nav where custom arrow is used */}
        <Mapbox.UserLocation
          visible={!isNavigating}
          animated={true}
          onUpdate={(loc) => {
            const h = loc.coords.heading;
            if (h != null && h >= 0) setUserHeading(h);
          }}
        />

        {/* Custom navigation arrow — rotates with userHeading, only shown while navigating */}
        {isNavigating && userLocation && (
          <Mapbox.PointAnnotation
            id="user-nav-arrow"
            coordinate={[userLocation.longitude, userLocation.latitude]}
          >
            <View style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${userHeading ?? 0}deg` }] }}>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: PIN_INK, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.35, shadowRadius: 4 }}>
                <MaterialCommunityIcons name="navigation" size={22} color={PIN_DC} />
              </View>
            </View>
            <Mapbox.Callout title="" />
          </Mapbox.PointAnnotation>
        )}

        {/* Charger pins: ONE clustered GeoJSON source instead of ~1,000 native PointAnnotations.
            Clusters are dark discs with a lime ring and a count; single chargers keep the semantic pin
            colours (PIN_*) with a bolt / plug glyph. Tapping a cluster zooms in; tapping a pin opens the sheet. */}
        <Mapbox.Images
          images={{
            'pin-bolt':         { image: require('../../../assets/map/pin-bolt.png'),         scale: 3 },
            'pin-plug':         { image: require('../../../assets/map/pin-plug.png'),         scale: 3 },
            'pin-bolt-outline': { image: require('../../../assets/map/pin-bolt-outline.png'), scale: 3 },
            'pin-workshop':     { image: require('../../../assets/map/pin-workshop.png'),     scale: 3 },
            'pin-tyre':         { image: require('../../../assets/map/pin-tyre.png'),         scale: 3 },
            'cluster-service':  { image: require('../../../assets/map/cluster-service.png'),  scale: 3 },
          }}
        />
        <Mapbox.ShapeSource
          id="chargersSource"
          key={`chargers-${CHARGER_CLUSTER_RADIUS}`}   // cluster options are read when the native source is created, so changing them needs a remount
          ref={chargerSourceRef}
          shape={chargersGeoJSON}
          cluster
          clusterRadius={CHARGER_CLUSTER_RADIUS}
          clusterMaxZoomLevel={14}
          hitbox={{ width: 36, height: 36 }}
          onPress={handleChargerSourcePress}
        >
          <Mapbox.CircleLayer
            id="chargerClusters"
            filter={['has', 'point_count']}
            style={{
              circleColor: PIN_SERVICE,
              circleRadius: CLUSTER_DISC_RADIUS,
              circleStrokeWidth: 2.5,
              circleStrokeColor: PIN_DC,
              circleOpacity: clusterFade,
              circleStrokeOpacity: clusterFade,
              circleOpacityTransition: { duration: 300, delay: 0 },
              circleStrokeOpacityTransition: { duration: 300, delay: 0 },
            }}
          />
          <Mapbox.SymbolLayer
            id="chargerClusterCount"
            filter={['has', 'point_count']}
            style={{
              textField: ['get', 'point_count_abbreviated'],
              textSize: 13,
              textColor: '#FFFFFF',
              textAllowOverlap: true,
              textIgnorePlacement: true,
              textOpacity: clusterFade,
              textOpacityTransition: { duration: 300, delay: 0 },
            }}
          />
          <Mapbox.CircleLayer
            id="chargerPins"
            filter={['!', ['has', 'point_count']]}
            style={{
              circleRadius: 11,
              circleColor: ['case', ['==', ['get', 'status'], 'offline'], PIN_OFFLINE,
                ['match', ['get', 'connectorType'], 'DCFast', PIN_DC, 'AC', PIN_AC, PIN_REGIONAL]],
              circleOpacity: ['case', ['==', ['get', 'status'], 'offline'], 0.45, 1],
              circleStrokeWidth: 1.5,
              circleStrokeColor: 'rgba(0,0,0,0.6)',
            }}
          />
          <Mapbox.SymbolLayer
            id="chargerPinIcons"
            filter={['!', ['has', 'point_count']]}
            style={{
              iconImage: ['match', ['get', 'connectorType'], 'DCFast', 'pin-bolt', 'AC', 'pin-plug', 'pin-bolt-outline'],
              iconSize: 0.9,
              iconAllowOverlap: true,
              iconIgnorePlacement: true,
              iconOpacity: ['case', ['==', ['get', 'status'], 'offline'], 0.45, 1],
            }}
          />
        </Mapbox.ShapeSource>

        {/* Workshop and tyre-shop pins: clustered like the chargers, but dark rounded squares with a white
            edge (the services' shape) so they never read as chargers. A cluster shows its count on the square. */}
        {(showWorkshops || showTyreShops) && (
          <Mapbox.ShapeSource
            id="servicesSource"
            ref={serviceSourceRef}
            shape={servicesGeoJSON}
            cluster
            clusterRadius={SERVICE_CLUSTER_RADIUS}
            clusterMaxZoomLevel={14}
            hitbox={{ width: 36, height: 36 }}
            onPress={handleServiceSourcePress}
          >
            <Mapbox.SymbolLayer
              id="serviceClusters"
              filter={['has', 'point_count']}
              style={{
                iconImage: 'cluster-service', iconAllowOverlap: true, iconIgnorePlacement: true,
                iconOpacity: clusterFade,
                textField: ['get', 'point_count_abbreviated'], textSize: 13, textColor: '#FFFFFF',
                textAllowOverlap: true, textIgnorePlacement: true, textOpacity: clusterFade,
              }}
            />
            <Mapbox.SymbolLayer
              id="servicePins"
              filter={['!', ['has', 'point_count']]}
              style={{
                iconImage: ['match', ['get', 'kind'], 'workshop', 'pin-workshop', 'pin-tyre'],
                iconAllowOverlap: true, iconIgnorePlacement: true,
              }}
            />
          </Mapbox.ShapeSource>
        )}

        {destination && (
          <Mapbox.PointAnnotation
            id="destination"
            coordinate={[destination.coordinates.longitude, destination.coordinates.latitude]}
          >
            <View style={s.destMarker} />
            <Mapbox.Callout title="" />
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
            <Mapbox.Callout title="" />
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
              style={{ lineColor: routeLineColor, lineWidth: 7, lineCap: 'round', lineJoin: 'round' }}
            />
          </Mapbox.ShapeSource>
        )}
      </Mapbox.MapView>
      </View>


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
                <MaterialCommunityIcons name="navigation" size={28} color="#000" />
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
                  <MaterialCommunityIcons name={getManeuverIcon(step)} size={34} color="#000" />
                </View>
                <View style={s.maneuverInfo}>
                  <Text style={s.maneuverDist}>{fmtManeuverDist(dist)}</Text>
                  <Text style={s.maneuverStreet} numberOfLines={2}>{step.instruction}</Text>
                </View>
                {routeSteps[currentStepIdx + 1] && (
                  <View style={s.maneuverNext}>
                    <Text style={s.maneuverNextLabel}>Then</Text>
                    <MaterialCommunityIcons name={getManeuverIcon(routeSteps[currentStepIdx + 1])} size={18} color="#9A9A9A" />
                  </View>
                )}
              </View>
            );
          })()}
        </SafeAreaView>
      )}


      {/* ── Recenter button (navigation only, shown after the user pans the map) ── */}
      {isNavigating && mapPannedAway && (
        <TouchableOpacity
          style={[s.navRecenterBtn, { bottom: navHudHeight + 16 }]}
          onPress={handleRecenterNav}
          activeOpacity={0.85}
        >
          <MaterialCommunityIcons name="crosshairs-gps" size={16} color={C.onAccent} />
          <Text style={s.navRecenterTxt}>Recentre</Text>
        </TouchableOpacity>
      )}

      {/* ── Navigation HUD ───────────────────────────────────────────────────── */}
      {isNavigating && (
        <View style={s.navHUD} onLayout={(e) => setNavHudHeight(e.nativeEvent.layout.height)}>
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
                  color={isMuted ? C.textSub : C.text}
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
                    <MaterialCommunityIcons name="refresh" size={18} color={destination ? C.accentFg : C.textSub} />
                  </TouchableOpacity>
                </View>
                <View style={s.inputDivider} />
                <TouchableOpacity style={s.inputRow} activeOpacity={1} onPress={() => inputRef.current?.focus()}>
                  <View style={[s.dot, { backgroundColor: C.red }]} />
                  <TextInput
                    ref={inputRef}
                    style={s.destInput}
                    placeholder="Where to?"
                    placeholderTextColor={C.textSub}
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
                      <MaterialCommunityIcons name="close" size={18} color={C.textSub} />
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
                      <MaterialCommunityIcons name="map-marker" size={17} color={C.accentFg} />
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
                      <MaterialCommunityIcons name="clock-outline" size={17} color={C.textSub} />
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
                const allItems: NearbyItem[] = [
                  ...visibleChargers.map(c => ({ kind: 'charger'  as const, data: c })),
                  ...(showWorkshops  ? workshops.map(w  => ({ kind: 'workshop'  as const, data: w })) : []),
                  ...(showTyreShops  ? tyreShops.map(s  => ({ kind: 'tyre_shop' as const, data: s })) : []),
                ];
                if (allItems.length === 0) return null;
                const sorted = userLocation
                  ? [...allItems].sort((a, b) => haversineKm(userLocation, a.data.coordinates) - haversineKm(userLocation, b.data.coordinates))
                  : allItems;
                const topItems = sorted.slice(0, 8);
                return (
                  <View style={s.nearbyWrapper}>
                    <View style={s.nearbyHeader}>
                      <TouchableOpacity style={[s.layersBtn, activeFilters.size > 0 && s.layersBtnActive]} onPress={() => setLayersVisible(true)}>
                        <MaterialCommunityIcons name="tune-variant" size={15} color={activeFilters.size > 0 ? C.onAccent : C.textSub} />
                        <Text style={[s.layersBtnTxt, activeFilters.size > 0 && s.layersBtnTxtActive]}>Filter</Text>
                        {activeFilters.size > 0 && (
                          <View style={s.layersBadge}><Text style={s.layersBadgeTxt}>{activeFilters.size}</Text></View>
                        )}
                      </TouchableOpacity>
                      <Text style={s.nearbyHeaderCount}>{allItems.length} nearby</Text>
                    </View>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={s.nearbyScroll}
                      contentContainerStyle={s.nearbyScrollContent}
                      decelerationRate="fast"
                    >
                      {topItems.map((item) => {
                        const distKm = userLocation ? haversineKm(userLocation, item.data.coordinates) : null;
                        const distLabel = distKm != null
                          ? (distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km`)
                          : null;

                        let iconBg: string;
                        let iconFg: string;
                        let iconName: string;
                        let itemName: string;
                        let onPress: () => void;

                        if (item.kind === 'charger') {
                          const c = item.data;
                          const isDCFast = c.connectors.some(con => con.type === 'CCS' || con.type === 'CHAdeMO' || con.type === 'Tesla');
                          const isAC     = c.connectors.some(con => con.type === 'Type2' || con.type === 'Type1');
                          iconBg   = isDCFast ? PIN_DC : isAC ? PIN_AC : PIN_REGIONAL;
                          iconFg   = PIN_INK;
                          iconName  = isDCFast ? 'lightning-bolt' : isAC ? 'power-plug' : 'lightning-bolt-outline';
                          itemName  = c.name;
                          onPress   = () => { setSelectedCharger(c); cameraRef.current?.setCamera({ centerCoordinate: [c.coordinates.longitude, c.coordinates.latitude], zoomLevel: 15, animationDuration: 600 }); };
                        } else if (item.kind === 'workshop') {
                          const w = item.data as EVWorkshop;
                          iconBg   = PIN_SERVICE;
                          iconFg   = '#FFFFFF';
                          iconName  = 'wrench';
                          itemName  = w.name;
                          onPress   = () => { setSelectedServicePOI({ kind: 'workshop', item: w }); cameraRef.current?.setCamera({ centerCoordinate: [w.coordinates.longitude, w.coordinates.latitude], zoomLevel: 15, animationDuration: 600 }); };
                        } else {
                          const shop = item.data as TyreShop;
                          iconBg   = PIN_SERVICE;
                          iconFg   = '#FFFFFF';
                          iconName  = 'car-tire-alert';
                          itemName  = shop.name;
                          onPress   = () => { setSelectedServicePOI({ kind: 'tyre_shop', item: shop }); cameraRef.current?.setCamera({ centerCoordinate: [shop.coordinates.longitude, shop.coordinates.latitude], zoomLevel: 15, animationDuration: 600 }); };
                        }

                        return (
                          <TouchableOpacity
                            key={`${item.kind}-${item.data.id}`}
                            style={s.nearbyCard}
                            onPress={onPress}
                            activeOpacity={0.75}
                          >
                            <View style={[s.nearbyCardIconTile, { backgroundColor: iconBg }, iconBg === PIN_SERVICE && { borderRadius: 12, borderWidth: 2, borderColor: '#fff' }]}>
                              <MaterialCommunityIcons name={iconName as any} size={18} color={iconFg} />
                            </View>
                            <View style={s.nearbyCardInfo}>
                              <Text style={s.nearbyCardName} numberOfLines={1}>{itemName}</Text>
                              {distLabel && <Text style={s.nearbyCardDist}>{distLabel}</Text>}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                );
              })()}

              {/* Filter moved into nearbyHeader */}
            </SafeAreaView>

        </View>
      )}

      {/* ── Route summary panel ─────────────────────────────────────────────── */}
      {!isNavigating && (loading || analysis || routeLine.length > 1) && (
        <View style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]} pointerEvents="box-none">
          <View style={s.bottomPanel} onLayout={(e) => setRoutePanelH(Math.round(e.nativeEvent.layout.height))}>
            <View style={s.routeHeader}>
              <Text style={s.routeDestLabel} numberOfLines={1}>{destination?.label ?? 'Route'}</Text>
              <TouchableOpacity onPress={() => { setDestination(null); setDestText(''); setAnalysis(null); setRouteLine([]); setDestinationCharger(null); }} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={18} color={C.textSub} />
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
                          <ActivityIndicator size="small" color={chargeStopIncluded ? C.onAccent : C.text} />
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
        <View style={[s.sessionBanner, { backgroundColor: cardBg(C) }]}>
          <View style={[s.sessionBannerIcon, { backgroundColor: C.accent + '22' }]}>
            <MaterialCommunityIcons name="lightning-bolt" size={18} color={C.accentFg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.sessionBannerName, { color: C.accentFg }]} numberOfLines={1}>
              {activeChargerSession.chargerName}
            </Text>
            <Text style={[s.sessionBannerSub, { color: C.textSub }]}>Charging · {fmtElapsed(elapsedSec)}</Text>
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
          <View style={[s.arrivalCard, { backgroundColor: cardBg(C) }]}>
            <View style={[s.arrivalIconWrap, { backgroundColor: C.accent + '22' }]}>
              <MaterialCommunityIcons name="map-marker-check" size={32} color={C.accentFg} />
            </View>
            <Text style={[s.arrivalTitle, { color: C.text }]}>You've arrived!</Text>
            <Text style={[s.arrivalCharger, { color: C.accentFg }]} numberOfLines={2}>
              {arrivalCharger?.name ?? destination?.label ?? 'Your destination'}
            </Text>
            <Text style={[s.arrivalHint, { color: C.textSub }]}>
              Would you like to start a charging session?
            </Text>
            <TouchableOpacity
              style={[s.arrivalStartBtn, { backgroundColor: C.accent }]}
              onPress={() => {
                setArrivalModalVisible(false);
                if (arrivalCharger) {
                  startChargerSession(arrivalCharger.id, arrivalCharger.name);
                }
              }}
              activeOpacity={0.85}
            >
              <MaterialCommunityIcons name="lightning-bolt" size={16} color={C.onAccent} />
              <Text style={[s.arrivalStartTxt, { color: C.onAccent }]}>Start Charging</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.arrivalDismissBtn}
              onPress={() => setArrivalModalVisible(false)}
              activeOpacity={0.7}
            >
              <Text style={[s.arrivalDismissTxt, { color: C.textSub }]}>Not Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── End session modal ─────────────────────────────────────────────────── */}
      <Modal visible={endSessionVisible} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={() => setEndSessionVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setEndSessionVisible(false)} />
          <View style={[s.endModal, { backgroundColor: cardBg(C) }]}>
            <View style={[s.endModalHandle, { backgroundColor: C.border }]} />
            <Text style={[s.endModalTitle, { color: C.text }]}>End charging session</Text>

            {/* Charger (read-only) */}
            <View style={[s.endModalRow, { backgroundColor: innerBg(C) }]}>
              <MaterialCommunityIcons name="map-marker" size={15} color={C.accentFg} />
              <Text style={[s.endModalFixed, { color: C.text }]} numberOfLines={1}>
                {activeChargerSession?.chargerName ?? ''}
              </Text>
            </View>

            {/* Duration hint */}
            {activeChargerSession && (
              <Text style={[s.endModalHint, { color: C.textSub }]}>
                Duration: {fmtElapsed(elapsedSec)}  ·  Started {new Date(activeChargerSession.startTime).toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            )}

            {/* Connector chips */}
            <Text style={[s.endModalLabel, { color: C.textSub }]}>Connector type</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['CCS', 'Type2', 'CHAdeMO'] as const).map(ct => (
                <TouchableOpacity
                  key={ct}
                  style={[s.connChip, { backgroundColor: sessionConnector === ct ? C.accent : innerBg(C), flex: 1 }]}
                  onPress={() => setSessionConnector(ct)}
                >
                  <Text style={[s.connChipTxt, { color: sessionConnector === ct ? C.onAccent : C.textSub }]}>{ct}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* kWh + Cost */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[s.endModalLabel, { color: C.textSub }]}>kWh added *</Text>
                <View style={[s.endModalRow, { backgroundColor: innerBg(C) }]}>
                  <TextInput
                    style={[s.endModalInput, { color: C.text }]}
                    placeholder="e.g. 25.5"
                    placeholderTextColor={C.textSub}
                    keyboardType="decimal-pad"
                    value={sessionKwhText}
                    onChangeText={setSessionKwhText}
                  />
                  <Text style={[s.endModalUnit, { color: C.textSub }]}>kWh</Text>
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.endModalLabel, { color: C.textSub }]}>Cost (optional)</Text>
                <View style={[s.endModalRow, { backgroundColor: innerBg(C) }]}>
                  <Text style={[s.endModalUnit, { color: C.textSub }]}>RM</Text>
                  <TextInput
                    style={[s.endModalInput, { color: C.text }]}
                    placeholder="0.00"
                    placeholderTextColor={C.textSub}
                    keyboardType="decimal-pad"
                    value={sessionCostText}
                    onChangeText={setSessionCostText}
                  />
                </View>
              </View>
            </View>

            {/* Distance */}
            <Text style={[s.endModalLabel, { color: C.textSub }]}>
              km since last charge <Text style={{ opacity: 0.5, fontWeight: '400' }}>(optional)</Text>
            </Text>
            <View style={[s.endModalRow, { backgroundColor: innerBg(C) }]}>
              <MaterialCommunityIcons name="road-variant" size={15} color={C.textSub} />
              <TextInput
                style={[s.endModalInput, { color: C.text }]}
                placeholder="e.g. 150"
                placeholderTextColor={C.textSub}
                keyboardType="decimal-pad"
                value={sessionDistText}
                onChangeText={setSessionDistText}
              />
              <Text style={[s.endModalUnit, { color: C.textSub }]}>km</Text>
            </View>

            <TouchableOpacity style={[s.endModalSaveBtn, { backgroundColor: C.accent }]} onPress={handleSaveSession}>
              <MaterialCommunityIcons name="check" size={16} color={C.onAccent} />
              <Text style={[s.endModalSaveTxt, { color: C.onAccent }]}>Save session</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Layers bottom sheet ──────────────────────────────────────────────── */}
      <Modal visible={layersVisible} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={() => setLayersVisible(false)}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setLayersVisible(false)} />
        <View style={[s.layersSheet, { backgroundColor: cardBg(C) }]}>
          <View style={[s.layersHandle, { backgroundColor: C.border }]} />
          <Text style={[s.layersTitle, { color: C.text }]}>Map filter</Text>

          {/* Charger Types */}
          <Text style={[s.layersSectionLabel, { color: C.textSub }]}>Charger type</Text>
          {([
            { key: 'dcfast',   label: 'DC Fast',  sub: 'CCS · CHAdeMO · Tesla', color: PIN_DC, icon: 'lightning-bolt' },
            { key: 'ac',       label: 'AC',        sub: 'Type 2 · Type 1',       color: PIN_AC, icon: 'power-plug' },
            { key: 'regional', label: 'Regional',  sub: 'GB/T · Other',          color: PIN_REGIONAL, icon: 'lightning-bolt-outline' },
          ] as const).map(item => (
            <TouchableOpacity key={item.key} style={s.layersRow2} onPress={() => toggleFilter(item.key as FilterKey)} activeOpacity={0.7}>
              <View style={[s.layersDot, { backgroundColor: item.color }]}>
                <MaterialCommunityIcons name={item.icon} size={16} color={PIN_INK} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.layersItemLabel, { color: C.text }]}>{item.label}</Text>
                <Text style={[s.layersItemSub, { color: C.textSub }]}>{item.sub}</Text>
              </View>
              <View style={[s.layersToggle, activeFilters.has(item.key as FilterKey) && { backgroundColor: C.accent, borderColor: C.accent }]}>
                {activeFilters.has(item.key as FilterKey) && <MaterialCommunityIcons name="check" size={13} color={C.onAccent} />}
              </View>
            </TouchableOpacity>
          ))}

          {/* Services */}
          <View style={[s.layersDividerH, { backgroundColor: C.border }]} />
          <Text style={[s.layersSectionLabel, { color: C.textSub }]}>Services</Text>
          {([
            { key: 'workshops',  label: 'EV Workshops',  sub: 'Certified EV service centres', color: PIN_SERVICE, icon: 'wrench' },
            { key: 'tyre_shops', label: 'Tyre Shops',    sub: 'EV-specialist tyre services',  color: PIN_SERVICE, icon: 'car-tire-alert' },
          ] as const).map(item => (
            <TouchableOpacity key={item.key} style={s.layersRow2} onPress={() => toggleFilter(item.key as FilterKey)} activeOpacity={0.7}>
              <View style={[s.layersDot, { backgroundColor: item.color }, item.color === PIN_SERVICE && { borderRadius: 11, borderWidth: 2, borderColor: '#fff' }]}>
                <MaterialCommunityIcons name={item.icon} size={16} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.layersItemLabel, { color: C.text }]}>{item.label}</Text>
                <Text style={[s.layersItemSub, { color: C.textSub }]}>{item.sub}</Text>
              </View>
              <View style={[s.layersToggle, activeFilters.has(item.key as FilterKey) && { backgroundColor: C.accent, borderColor: C.accent }]}>
                {activeFilters.has(item.key as FilterKey) && <MaterialCommunityIcons name="check" size={13} color={C.onAccent} />}
              </View>
            </TouchableOpacity>
          ))}

          {activeFilters.size > 0 && (
            <TouchableOpacity style={s.layersClearBtn} onPress={() => { setActiveFilters(new Set()); setLayersVisible(false); }}>
              <Text style={[s.layersClearTxt, { color: C.textSub }]}>Clear all filters</Text>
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
              <View style={s.statusBadge}>
                <View style={[s.statusDot, { backgroundColor: STATUS_COLORS[selectedCharger.status] }]} />
                <Text style={s.statusTxt}>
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
                <MaterialCommunityIcons name="lightning-bolt-circle" size={17} color={C.textSub} />
                <Text style={s.sheetInfoTxt}>{selectedCharger.operator}</Text>
              </View>
            )}
            {!!selectedCharger.pricing && (
              <View style={s.sheetInfoRow}>
                <MaterialCommunityIcons name="cash" size={17} color={C.textSub} />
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
                <MaterialCommunityIcons name="navigation" size={17} color="#000" />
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
        const color      = C.text;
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
                <View style={[s.sheetIconCircle, { backgroundColor: innerBg(C) }]}>
                  <MaterialCommunityIcons name={icon} size={22} color={color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.sheetName} numberOfLines={2}>{poi.name}</Text>
                  {!!poi.address && <Text style={s.sheetAddr} numberOfLines={2}>{poi.address}</Text>}
                </View>
                {workshopPOI?.isEvCertified && (
                  <View style={s.statusBadge}>
                    <View style={[s.statusDot, { backgroundColor: C.accent }]} />
                    <Text style={s.statusTxt}>EV Certified</Text>
                  </View>
                )}
              </View>
              {(distLabel || poi.phone) && (
                <View style={s.sheetInfoRow}>
                  {distLabel && (
                    <View style={s.sheetInfoChip}>
                      <MaterialCommunityIcons name="map-marker" size={16} color={C.textSub} />
                      <Text style={s.sheetInfoTxt}>{distLabel}</Text>
                    </View>
                  )}
                  {poi.phone && (
                    <View style={s.sheetInfoChip}>
                      <MaterialCommunityIcons name="phone" size={16} color={C.textSub} />
                      <Text style={s.sheetInfoTxt}>{poi.phone}</Text>
                    </View>
                  )}
                </View>
              )}
              <View style={s.sheetBtnRow}>
                <TouchableOpacity style={s.sheetCloseBtn} onPress={() => setSelectedServicePOI(null)}>
                  <Text style={s.sheetCloseTxt}>Close</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.sheetNavBtn}
                  onPress={() => {
                    setDestination({ label: poi.name, coordinates: poi.coordinates });
                    setDestText(poi.name);
                    setSelectedServicePOI(null);
                  }}
                >
                  <MaterialCommunityIcons name="navigation" size={17} color="#000" />
                  <Text style={s.sheetNavTxt}>Navigate Here</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        );
      })()}
    </View>
  );
}

function makeStyles(C: ColorSet, insets: { top: number; right: number; bottom: number; left: number }) {
  const lift = { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 6 } as const;
  // Floating things need an edge: on a dark map a dark card has no contrast, so add a hairline.
  const floatEdge = { borderWidth: StyleSheet.hairlineWidth, borderColor: C === DARK ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.08)' } as const;
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },

    mapContainer: { flex: 1 },


    searchPanel: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 10, padding: 12, gap: 8, flexDirection: 'column-reverse' },

    inlineTabBar:     { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.border, paddingBottom: 24, paddingTop: 8 },
    tabItem:          { flex: 1, alignItems: 'center', gap: 4 },
    tabIconWrap:      { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    tabIconWrapActive:{ backgroundColor: C.accentDim },
    tabLabel:         { fontSize: 10, fontWeight: '600', color: C.textSub },
    tabLabelActive:   { color: C.accentFg },

    inputCard: { backgroundColor: cardBg(C), borderRadius: 22, overflow: 'visible', ...lift, ...floatEdge },
    inputRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 15, gap: 12 },
    inputDivider: { height: StyleSheet.hairlineWidth, backgroundColor: C.border, marginLeft: 38 },
    dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.accent },
    originText: { flex: 1, fontSize: 16, color: C.textSub },
    destInput: { flex: 1, fontSize: 16, color: C.text },
    swapBtn: { padding: 6 },

    dropdown: { backgroundColor: cardBg(C), borderRadius: 20, overflow: 'hidden', ...lift, ...floatEdge },
    dropItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
    dropDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
    dropText: { flex: 1, fontSize: 15, color: C.text },

    recentHeader: { fontSize: 13, fontWeight: '700', color: C.textSub, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 2 },

    layersRow:        { paddingHorizontal: 16, paddingVertical: 6 },
    layersBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: cardBg(C), ...lift, ...floatEdge },
    layersBtnActive:  { backgroundColor: C.accent, borderColor: C.accent },
    layersBtnTxt: { fontSize: 14, fontWeight: '600', color: C.text },
    layersBtnTxtActive: { color: C.onAccent },
    layersBadge: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.onAccent, alignItems: 'center', justifyContent: 'center' },
    layersBadgeTxt: { fontSize: 12, fontWeight: '800', color: C.accent },

    layersSheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: Math.max(insets.bottom + 16, 36), gap: 4 },
    layersHandle:     { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 8 },
    layersTitle: { fontSize: 20, fontWeight: '800', marginBottom: 12 },
    layersSectionLabel: { fontSize: 13, fontWeight: '700', marginTop: 4, marginBottom: 8 },
    layersDividerH: { height: StyleSheet.hairlineWidth, marginVertical: 12 },
    layersRow2: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
    layersDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.2)' },
    layersItemLabel: { fontSize: 15, fontWeight: '600' },
    layersItemSub: { fontSize: 13, marginTop: 1 },
    layersToggle: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: C.mistGrey, alignItems: 'center', justifyContent: 'center' },
    layersClearBtn: { marginTop: 16, borderRadius: 14, paddingVertical: 13, alignItems: 'center', backgroundColor: innerBg(C) },
    layersClearTxt: { fontSize: 14, fontWeight: '600' },

    destMarker:  { width: 16, height: 16, borderRadius: 8, backgroundColor: C.red, borderWidth: 2.5, borderColor: '#fff' },
    stopMarker:  { width: 26, height: 26, borderRadius: 13, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' },

    // Priority 2: recenter button
    recenterBtn: { position: 'absolute', right: 16, width: 46, height: 46, borderRadius: 23, backgroundColor: cardBg(C), alignItems: 'center', justifyContent: 'center', zIndex: 15, ...lift, ...floatEdge },

    bottomPanel: { backgroundColor: cardBg(C), borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: Math.max(insets.bottom, 18), ...lift, ...floatEdge, shadowOffset: { width: 0, height: -4 } },

    routeHeader:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    routeDestLabel: { flex: 1, fontSize: 16, fontWeight: '700', color: C.text, marginRight: 8 },
    loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, justifyContent: 'center' },
    loadingTxt: { fontSize: 15, color: C.textSub },

    statsRow: { flexDirection: 'row', marginBottom: 16 },
    stat:     { flex: 1, alignItems: 'center' },
    statVal: { fontSize: 20, fontWeight: '800', color: C.text, marginBottom: 3 },
    statLabel: { fontSize: 12, color: C.textSub, textAlign: 'center' },
    statDiv: { width: StyleSheet.hairlineWidth, backgroundColor: C.border },

    stepsWrap: { backgroundColor: innerBg(C), borderRadius: 16, padding: 14, marginBottom: 14 },
    step:      { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
    stepLeft:  { alignItems: 'center', width: 16 },
    stepDot: { width: 14, height: 14, borderRadius: 7 },
    stepLine: { width: 2, flex: 1, backgroundColor: C.border, marginTop: 2 },
    stepBody:  { flex: 1 },
    stepTitle: { fontSize: 14, fontWeight: '700', color: C.text, marginBottom: 2 },
    stepSub: { fontSize: 12.5, color: C.textSub },

    chargeTime: { fontSize: 13, fontWeight: '700', color: C.text },
    chargeAdded: { fontSize: 12, fontWeight: '600', color: C.accentFg },
    stopPrice: { fontSize: 12, color: C.textSub, marginTop: 2 },
    addStopBtn: { borderWidth: 1.5, borderColor: C.text, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, minWidth: 82, alignItems: 'center' },
    addStopBtnActive: { backgroundColor: C.accent, borderColor: C.accent },
    addStopTxt: { fontSize: 12, fontWeight: '700', color: C.text },
    addStopTxtActive: { color: C.onAccent },

    startBtn: { backgroundColor: C.accent, borderRadius: 18, paddingVertical: 16, alignItems: 'center' },
    startBtnTxt: { fontSize: 17, fontWeight: '800', color: C.onAccent },

    maneuverBanner: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20, backgroundColor: 'rgba(10,10,10,0.96)' },
    maneuverInner:     { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
    maneuverIconWrap: { width: 60, height: 60, borderRadius: 18, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
    maneuverInfo:      { flex: 1 },
    maneuverDist: { fontSize: 26, fontWeight: '800', color: '#fff', lineHeight: 30 },
    maneuverStreet: { fontSize: 15, color: '#D6D6D6', marginTop: 2 },
    maneuverNext:      { alignItems: 'center', gap: 2 },
    maneuverNextLabel: { fontSize: 12, color: '#9A9A9A', fontWeight: '600' },

    navHUD: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: cardBg(C), borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, ...lift, ...floatEdge, shadowOffset: { width: 0, height: -4 } },
    navStats:   { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
    navStat:    { flex: 1, alignItems: 'center' },
    navVal: { fontSize: 22, fontWeight: '800', color: C.text, marginBottom: 3 },
    navLabel: { fontSize: 12, color: C.textSub },
    navDivider: { width: StyleSheet.hairlineWidth, height: 36, backgroundColor: C.border },
    navDest: { fontSize: 15, fontWeight: '700', color: C.text, marginBottom: 3 },
    // Priority 1: nav button row wraps End + Mute
    navBtnRow:  { flexDirection: 'row', gap: 10, alignItems: 'center' },
    endNavBtn: { backgroundColor: C.red, borderRadius: 18, paddingVertical: 15, alignItems: 'center' },
    endNavTxt: { fontSize: 17, fontWeight: '800', color: '#fff' },
    muteBtn: { width: 52, height: 52, borderRadius: 18, backgroundColor: innerBg(C), alignItems: 'center', justifyContent: 'center' },

    navRecenterBtn: { position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 999, backgroundColor: C.accent, zIndex: 16, ...lift },
    navRecenterTxt: { fontSize: 14, fontWeight: '700', color: C.onAccent },

    // Priority 3: charger info sheet
    overlay: {
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.45)',
      zIndex: 30,
      justifyContent: 'flex-end',
    },
    chargerSheet: { backgroundColor: cardBg(C), borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: Math.max(insets.bottom + 16, 24) },
    sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: C.border, alignSelf: 'center', marginBottom: 16 },
    sheetHeaderRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
    sheetIconCircle: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
    sheetName: { fontSize: 18, fontWeight: '800', color: C.text, marginBottom: 3 },
    sheetAddr: { fontSize: 13, color: C.textSub, lineHeight: 18 },
    statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: innerBg(C) },
    statusDot: { width: 8, height: 8, borderRadius: 4 },
    statusTxt: { fontSize: 13, fontWeight: '700', color: C.text },
    connectorScroll:   { marginBottom: 14 },
    connectorPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: innerBg(C) },
    connectorPillType: { fontSize: 13, fontWeight: '700', color: C.text },
    connectorPillPower: { fontSize: 12, color: C.textSub },
    sheetInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
    sheetInfoChip:  { flexDirection: 'row', alignItems: 'center', gap: 4 },
    sheetInfoTxt: { fontSize: 14, color: C.textSub },
    sheetBtnRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
    sheetCloseBtn: { flex: 1, paddingVertical: 15, borderRadius: 18, backgroundColor: innerBg(C), alignItems: 'center' },
    sheetCloseTxt: { fontSize: 16, fontWeight: '700', color: C.text },
    sheetNavBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15, borderRadius: 18, backgroundColor: C.accent },
    sheetNavTxt: { fontSize: 16, fontWeight: '800', color: '#000' },

    // Charging inline rows (inside route panel / nav HUD)
    chargingRow:      { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, marginBottom: 10 },
    chargingRowTxt:   { fontSize: 13, fontWeight: '700' },
    chargingRowSub: { fontSize: 12, marginTop: 1, opacity: 0.85 },
    startChargingBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
    startChargingTxt: { fontSize: 12, fontWeight: '800' },
    stopChargingBtn:  { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
    stopChargingTxt:  { fontSize: 12, fontWeight: '800', color: '#fff' },

    // Floating session banner
    sessionBanner: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, paddingBottom: Math.max(insets.bottom, 14), zIndex: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, ...lift, ...floatEdge, shadowOffset: { width: 0, height: -4 } },
    sessionBannerIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    sessionBannerName: { fontSize: 14, fontWeight: '700' },
    sessionBannerSub: { fontSize: 12, marginTop: 1 },

    // Arrival modal
    arrivalOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 32 },
    arrivalCard: { width: '100%', borderRadius: 28, padding: 28, alignItems: 'center', gap: 12 },
    arrivalIconWrap: { width: 68, height: 68, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    arrivalTitle:     { fontSize: 22, fontWeight: '800' },
    arrivalCharger:   { fontSize: 15, fontWeight: '700', textAlign: 'center' },
    arrivalHint: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginTop: 2 },
    arrivalStartBtn: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, borderRadius: 18, marginTop: 8 },
    arrivalStartTxt:  { fontSize: 16, fontWeight: '800' },
    arrivalDismissBtn: { width: '100%', height: 48, borderRadius: 18, backgroundColor: innerBg(C), alignItems: 'center', justifyContent: 'center' },
    arrivalDismissTxt:{ fontSize: 15, fontWeight: '600' },

    // End session modal
    endModal: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: Math.max(insets.bottom + 16, 36), gap: 12 },
    endModalHandle:   { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
    endModalTitle: { fontSize: 18, fontWeight: '800' },
    endModalHint: { fontSize: 13, marginTop: -4 },
    endModalLabel: { fontSize: 13, fontWeight: '600' },
    endModalRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
    endModalFixed: { flex: 1, fontSize: 15, fontWeight: '600' },
    endModalInput: { flex: 1, fontSize: 15 },
    endModalUnit: { fontSize: 13 },
    connChip: { alignItems: 'center', paddingVertical: 11, borderRadius: 14 },
    connChipTxt: { fontSize: 14, fontWeight: '700' },
    endModalSaveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 18, marginTop: 4 },
    endModalSaveTxt:  { fontSize: 15, fontWeight: '800' },

    nearbyWrapper:       { position: 'relative', marginHorizontal: -12 },
    nearbyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
    nearbyHeaderTxt:     { fontSize: 10, fontWeight: '700', color: C.textSub, textTransform: 'uppercase', letterSpacing: 0.8 },
    nearbyHeaderCount: { fontSize: 13, color: C.text, fontWeight: '600', backgroundColor: cardBg(C), paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, overflow: 'hidden', ...floatEdge },
    nearbyScroll:        { flexGrow: 0 },
    nearbyScrollContent: { paddingLeft: 16, paddingRight: 20, paddingVertical: 6, gap: 10 },
    nearbyCard: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cardBg(C), borderRadius: 999, paddingVertical: 8, paddingLeft: 8, paddingRight: 16, ...lift, ...floatEdge },
    nearbyCardIconTile: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
    nearbyCardInfo: { flexShrink: 1, maxWidth: 150 },
    nearbyCardName: { fontSize: 14, fontWeight: '600', color: C.text, lineHeight: 18 },
    nearbyCardDist: { fontSize: 12, color: C.textSub, marginTop: 1 },
  });
}
