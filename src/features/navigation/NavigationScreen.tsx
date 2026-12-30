import React, { useRef, useState, useEffect } from 'react';
import type { AppTab } from '../../navigation/AppNavigator';
import {
  View, Text, StyleSheet, TouchableOpacity, Keyboard, Alert, ActivityIndicator, Animated,
  BackHandler, FlatList, Linking, PanResponder, ScrollView,
} from 'react-native';
import { haversineKm, uuidv4 } from '../../core/utils';
import { useKeepAwake } from 'expo-keep-awake';
import Mapbox, { Camera, UserTrackingMode } from '@rnmapbox/maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../core/store';
import {
  startTrip, endTrip, updateDriverProfile, recordSpeed, calcSmartETA,
} from '../../core/services/drivingTelemetry';
import { searchPlaces, GeoResult } from '../../core/services/geocodingService';
import { analyzeRoute, SmartRouteAnalysis } from '../../core/services/smartRouteService';
import { getRoute, RouteStep } from '../../core/services/routeService';
import { Coordinates, EVCharger, ConnectorType, EVWorkshop, TyreShop } from '../../core/types';
import { CHARGER_SEARCH_RADIUS_KM, CONNECTOR_LABELS, DEFAULT_REGION } from '../../core/constants';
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
import { fitsCar, fmtKm, fmtMin, minutesTo80, tidyAddress, topPowerKw } from '../../core/utils/chargers';
import {
  Btn, Chip, CircleBtn, Field, Grabber, H1, H3, Icon, List, Note, Page, Row, Sheet, Stats, Sub, TextLink,
  ToggleRow, TopBar, cardBg, sheetBg, type IconName,
} from '../../components/ui/kit';
import { DARK } from '../../theme/themes';
import type { ColorSet } from '../../theme/themes';
import { FontFamily, T } from '../../theme/typography';

const LIME = '#C1FF72';
const INK  = '#0D0E0D';
const CHARGER_CLUSTER_RADIUS = 80;   // px; larger = fewer, bigger clusters
const CLUSTER_DISC_RADIUS = 20;      // px; every cluster marker is the same size, the number carries the count
const SERVICE_CLUSTER_RADIUS = 50;   // px; workshops / tyre shops cluster tighter than chargers
type MapSourcePress = { features: Array<{ properties?: Record<string, unknown> | null; geometry: { type: string; coordinates?: unknown } }> };
const ARRIVAL_PROMPT_RADIUS_KM = 0.15; // ending navigation within this distance counts as arriving

const DAY_STYLE    = 'mapbox://styles/mapbox/light-v11';
const NIGHT_STYLE  = 'mapbox://styles/mapbox/dark-v11';

const LIST_PEEK = 262;   // height of the nearby list when it is folded down
const MAX_LISTED = 40;

interface Filters { chargers: boolean; fits: boolean; minKw: number; workshops: boolean; tyres: boolean }
const DEFAULT_FILTERS: Filters = { chargers: true, fits: true, minKw: 0, workshops: false, tyres: false };
const SPEEDS = [
  { kw: 0, label: 'Any' }, { kw: 22, label: '22 kW+' }, { kw: 50, label: '50 kW+' }, { kw: 150, label: '150 kW+' },
];

type Place =
  | { kind: 'charger';   item: EVCharger;  km: number | null }
  | { kind: 'workshop';  item: EVWorkshop; km: number | null }
  | { kind: 'tyre_shop'; item: TyreShop;   km: number | null };

const STATUS_TEXT: Record<EVCharger['status'], string> = {
  // The sources only say whether a site is in service, never whether a plug is free right now.
  available: 'Listed as working', occupied: 'Listed as in use', offline: 'Listed as out of service', unknown: 'No status listed',
};

function fmtManeuverDist(km: number): string {
  if (km < 0.03) return 'Now';
  return fmtKm(km);
}

function clockIn(min: number): string {
  return new Date(Date.now() + min * 60_000).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' });
}

function getManeuverIcon(step: RouteStep): IconName {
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

export function NavigationScreen({ switchTab, activeTab, onDrivingChange, locationOff }: {
  switchTab: (tab: AppTab) => void; activeTab: AppTab; onDrivingChange: (driving: boolean) => void; locationOff: boolean;
}) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const s = React.useMemo(() => makeStyles(C), [C]);

  const cameraRef   = useRef<Camera>(null);
  const chargerSourceRef  = useRef<Mapbox.ShapeSource>(null);
  const serviceSourceRef  = useRef<Mapbox.ShapeSource>(null);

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

  const profileName = useStore(st => st.profile?.name);
  const mapStyle = C === DARK ? NIGHT_STYLE : DAY_STYLE;

  const [destText,    setDestText]    = useState('');
  const [destResults, setDestResults] = useState<GeoResult[]>([]);
  const [destLoading, setDestLoading] = useState(false);
  const [destination, setDestination] = useState<GeoResult | null>(null);

  const [customOrigin, setCustomOrigin] = useState<GeoResult | null>(null);

  const [filters,             setFilters]             = useState<Filters>(DEFAULT_FILTERS);
  const [filterOpen,          setFilterOpen]          = useState(false);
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
  const [searchOpen,      setSearchOpen]      = useState(false);
  const searchTimeout      = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  // Centre a point in the part of the map that the bottom panel leaves visible.
  function flyTo([lng, lat]: [number, number], zoom: number, coveredPx: number) {
    const degPerPx = (360 / (512 * 2 ** zoom)) * Math.cos(lat * Math.PI / 180);
    cameraRef.current?.setCamera({
      centerCoordinate: [lng, lat - (coveredPx / 2) * degPerPx],
      zoomLevel: zoom,
      animationDuration: 600,
    });
  }

  function centerOnUserOnce(loc: Coordinates) {
    if (initialCenteredRef.current || !mapLoadedRef.current) return;
    initialCenteredRef.current = true;
    const coord: [number, number] = isInMalaysia(loc)
      ? [loc.longitude, loc.latitude]
      : [DEFAULT_REGION.longitude, DEFAULT_REGION.latitude];
    flyTo(coord, 12, LIST_PEEK);
  }

  // Sync refs so stale-closure effects always read the latest values
  useEffect(() => { nearbyChargersRef.current = nearbyChargers; }, [nearbyChargers]);
  useEffect(() => { routeLineRef.current = routeLine; }, [routeLine]);
  useEffect(() => { activeChargerSessionRef.current = activeChargerSession; }, [activeChargerSession]);
  useEffect(() => { routeStepsRef.current = routeSteps; }, [routeSteps]);
  useEffect(() => { currentStepIdxRef.current = currentStepIdx; }, [currentStepIdx]);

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
    clearRoute();
    setSearchOpen(true);
  }, [pendingNavFocus]);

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

  const showWorkshops = filters.workshops;
  const showTyreShops = filters.tyres;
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
      label: 'My location',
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
    setSearchOpen(false);
    Keyboard.dismiss();
    // Priority 4: save to recent history
    saveRecentDest(r).then(() => getRecentDestinations().then(setRecentDests)).catch(() => {});
  }

  function clearRoute() {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchAbortRef.current?.abort();
    setDestination(null);
    setCustomOrigin(null);
    setDestText('');
    setDestResults([]);
    setDestLoading(false);
    setAnalysis(null);
    setRouteLine([]);
    setLoading(false);
    setDestinationCharger(null);
    setRoutePanelH(0);
  }

  function driveTo(label: string, coordinates: Coordinates, charger?: EVCharger) {
    setSelectedCharger(null);
    setSelectedServicePOI(null);
    setDestinationCharger(charger ?? null);
    handleSelect({ label, coordinates });
  }

  const arrivalPct = analysis
    ? (chargeStopIncluded && analysis.suggestion ? analysis.suggestion.arrivalBatteryAfterStop : analysis.arrivalBatteryPct)
    : null;
  const totalMin = analysis
    ? analysis.durationMin + (chargeStopIncluded ? analysis.suggestion?.chargingMin ?? 0 : 0)
    : 0;

  // A charger with no plugs listed stays visible: hiding it would claim we know it doesn't fit.
  const visibleChargers = React.useMemo(() => !filters.chargers ? [] : nearbyChargers.filter(c =>
    (!filters.fits || fitsCar(c, vehicle) !== false) &&
    (filters.minKw === 0 || topPowerKw(c, filters.fits ? vehicle : null) >= filters.minKw),
  ), [nearbyChargers, filters, vehicle]);

  const chargersGeoJSON = React.useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: visibleChargers.map(c => {
      const kw = topPowerKw(c, vehicle);
      return {
        type: 'Feature' as const,
        id: c.id,
        properties: { id: c.id, kw: kw > 0 ? String(Math.round(kw)) : '', off: c.status === 'offline' },
        geometry: { type: 'Point' as const, coordinates: [c.coordinates.longitude, c.coordinates.latitude] },
      };
    }),
  }), [visibleChargers, vehicle]);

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
    if (loading || analysis || routeLine.length > 1) return;
    const charger = nearbyChargers.find(c => c.id === feature.properties?.id);
    if (charger) openCharger(charger);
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
      if (w) openService('workshop', w);
    } else {
      const t = tyreShops.find(x => x.id === id);
      if (t) openService('tyre_shop', t);
    }
  }

  function openCharger(c: EVCharger) {
    setSelectedServicePOI(null);
    setSelectedCharger(c);
    flyTo([c.coordinates.longitude, c.coordinates.latitude], 14.5, 420);
  }

  function openService(kind: 'workshop' | 'tyre_shop', item: EVWorkshop | TyreShop) {
    setSelectedCharger(null);
    setSelectedServicePOI({ kind, item });
    flyTo([item.coordinates.longitude, item.coordinates.latitude], 14.5, 300);
  }

  // Everything on the map that is close enough to matter, nearest first. When nothing is within
  // reach, the nearest few in the country, so the list is never a dead end.
  const { places, placesWithin } = React.useMemo(() => {
    const km = (c: Coordinates) => (userLocation ? haversineKm(userLocation, c) : null);
    const all: Place[] = [
      ...visibleChargers.map(c => ({ kind: 'charger' as const, item: c, km: km(c.coordinates) })),
      ...(showWorkshops ? workshops.map(w => ({ kind: 'workshop' as const, item: w, km: km(w.coordinates) })) : []),
      ...(showTyreShops ? tyreShops.map(x => ({ kind: 'tyre_shop' as const, item: x, km: km(x.coordinates) })) : []),
    ];
    if (userLocation) all.sort((a, b) => a.km! - b.km!);
    const within = userLocation ? all.filter(p => p.km! <= CHARGER_SEARCH_RADIUS_KM).length : 0;
    return { places: all.slice(0, within > 0 ? Math.min(within, MAX_LISTED) : 10), placesWithin: within };
  }, [visibleChargers, workshops, tyreShops, showWorkshops, showTyreShops, userLocation]);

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

  const routeLineColor = trafficFactor < 1.1 ? LIME
    : trafficFactor < 1.3 ? '#F59E0B'
    : '#EF4444';

  // Auto-arrive at 50 m
  useEffect(() => {
    if (!isNavigating || distToDestKm === null) return;
    if (distToDestKm < 0.05) {
      setIsNavigating(false);
      const summary = endTrip();
      if (summary) updateDriverProfile(summary).then(setDriverProfile).catch(() => {});
      setArrivalModalVisible(true);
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
    const pad = (v: number) => String(v).padStart(2, '0');
    const h = Math.floor(sec / 3600);
    return `${h > 0 ? `${h}:` : ''}${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
  }

  function openFinish() {
    const charger = nearbyChargers.find(c => c.id === activeChargerSession?.chargerId);
    const listed = charger?.connectors.map(c => c.type) ?? [];
    const plug = (['CCS', 'Type2', 'CHAdeMO'] as const).find(p => listed.includes(p) && fitsCar({ connectors: [{ type: p } as EVCharger['connectors'][number]] }, vehicle));
    if (plug) setSessionConnector(plug);
    setEndSessionVisible(true);
  }

  function discardSession() {
    Alert.alert('Delete this charge?', "It won't be saved to your history.", [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { endChargerSession(); setEndSessionVisible(false); } },
    ]);
  }

  function handleSaveSession() {
    if (!activeChargerSession) return;
    const kwh = parseFloat(sessionKwhText);
    if (isNaN(kwh) || kwh <= 0) {
      Alert.alert('How much did you add?', 'Enter the energy in kWh. The charger or its app shows it when you finish.');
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
    Alert.alert('Charge saved', 'You can see it in My car.');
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

  // While a route is being planned, previewed or driven, chargers step back so they don't compete with it.
  const routeActive = isNavigating || loading || !!analysis || routeLine.length > 1;
  const clusterFade = routeActive ? 0.3 : 1;
  const picked = !!selectedCharger || !!selectedServicePOI;
  const charging = !!activeChargerSession && !routeActive && !picked;
  const idle = !routeActive && !picked && !charging;
  const attributionBottom = isNavigating ? navHudHeight + 8 : routeActive ? routePanelH + 8 : LIST_PEEK + 8;
  const filterCount = (filters.minKw > 0 ? 1 : 0) + (filters.workshops ? 1 : 0) + (filters.tyres ? 1 : 0)
    + (filters.chargers ? 0 : 1) + (vehicle && !filters.fits ? 1 : 0);
  const setFilter = (f: Partial<Filters>) => setFilters(prev => ({ ...prev, ...f }));
  const carName = vehicle ? `${vehicle.make} ${vehicle.model}` : null;
  // Driving instructions only make sense from where the phone is.
  const startsElsewhere = !!customOrigin && (!userLocation || haversineKm(customOrigin.coordinates, userLocation) > 1);

  useEffect(() => { onDrivingChange(isNavigating); }, [isNavigating]);

  // Android back button: step out of whatever is open on the map.
  useEffect(() => {
    if (activeTab !== 'Navigation') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isNavigating) { handleEndNavigation(); return true; }
      if (picked) { setSelectedCharger(null); setSelectedServicePOI(null); return true; }
      if (routeActive) { clearRoute(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [activeTab, isNavigating, picked, routeActive]);

  const chargerMatches = React.useMemo(() => {
    const q = destText.trim().toLowerCase();
    if (!searchOpen || q.length < 2) return [];
    const hits = nearbyChargers.filter(c => c.name.toLowerCase().includes(q));
    if (userLocation) hits.sort((a, b) => haversineKm(userLocation, a.coordinates) - haversineKm(userLocation, b.coordinates));
    return hits.slice(0, 4);
  }, [destText, searchOpen, nearbyChargers, userLocation]);

  function closeSearch() {
    Keyboard.dismiss();
    clearRoute();
    setSearchOpen(false);
  }

  const step = routeSteps[currentStepIdx];
  const nextStep = routeSteps[currentStepIdx + 1];

  return (
    <View style={s.root}>
      <View style={StyleSheet.absoluteFill}>
      <Mapbox.MapView
        style={{ flex: 1 }}
        styleURL={mapStyle}
        compassEnabled={false}
        scaleBarEnabled={false}
        logoPosition={{ bottom: attributionBottom, left: 12 }}
        attributionPosition={{ bottom: attributionBottom, left: 100 }}
        onPress={() => { setSelectedCharger(null); setSelectedServicePOI(null); }}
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
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: INK, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.35, shadowRadius: 4 }}>
                <Icon name="navigation" size={22} color={LIME} />
              </View>
            </View>
            <Mapbox.Callout title="" />
          </Mapbox.PointAnnotation>
        )}

        {/* Charger pins: ONE clustered GeoJSON source instead of ~1,000 native PointAnnotations.
            Clusters are dark discs with a lime ring and a count; a single charger is a lime pill with its
            speed in kW (grey = listed as out of service), drawn larger while it is selected. Tapping a cluster zooms in; tapping a pin opens the sheet. */}
        <Mapbox.Images
          images={{
            'pill-lime': { image: require('../../../assets/map/pill-lime.png'), scale: 3 },
            'pill-grey': { image: require('../../../assets/map/pill-grey.png'), scale: 3 },
            'dot-lime': { image: require('../../../assets/map/dot-lime.png'), scale: 3 },
            'dot-grey': { image: require('../../../assets/map/dot-grey.png'), scale: 3 },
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
              circleColor: INK,
              circleRadius: CLUSTER_DISC_RADIUS,
              circleStrokeWidth: 2.5,
              circleStrokeColor: LIME,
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
          <Mapbox.SymbolLayer
            id="chargerPins"
            filter={['!', ['has', 'point_count']]}
            style={{
              iconImage: ['concat', ['case', ['==', ['get', 'kw'], ''], 'dot-', 'pill-'], ['case', ['get', 'off'], 'grey', 'lime']],
              iconSize: ['case', ['==', ['get', 'id'], selectedCharger?.id ?? ''], 1.3, 1],
              iconAllowOverlap: true,
              iconIgnorePlacement: true,
              iconOpacity: clusterFade,
              textField: ['get', 'kw'],
              textFont: ['DIN Pro Bold', 'Arial Unicode MS Bold'],
              textSize: ['case', ['==', ['get', 'id'], selectedCharger?.id ?? ''], 19.5, 15],
              textColor: INK,
              textOffset: [0.68, 0],
              textAllowOverlap: true,
              textIgnorePlacement: true,
              textOpacity: clusterFade,
              symbolSortKey: ['case', ['==', ['get', 'id'], selectedCharger?.id ?? ''], 1, 0],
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
              <Icon name="lightning-bolt" size={16} color={INK} />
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

      {/* ── Search and quick filters ─────────────────────────────────────────── */}
      {!routeActive && (
        <View style={[s.top, { top: insets.top + 8 }]} pointerEvents="box-none">
          <View style={[s.searchPill, s.lift]}>
            <TouchableOpacity style={s.searchTap} onPress={() => setSearchOpen(true)} activeOpacity={0.7} accessibilityRole="search" accessibilityLabel="Where to?">
              <Icon name="magnify" size={25} />
              <Text style={[T.bodyLg, { color: C.textSub }]}>Where to?</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => switchTab('Profile')} activeOpacity={0.7} hitSlop={6} accessibilityRole="button" accessibilityLabel="My car" style={s.avatar}>
              <Text style={[T.titleSm, { color: C.onAccent }]}>{(profileName?.trim()[0] ?? 'P').toUpperCase()}</Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.chips}>
            <Chip icon="tune-variant" label={filterCount ? `Filters (${filterCount})` : 'Filters'} style={s.lift} onPress={() => setFilterOpen(true)} />
            {vehicle && <Chip label="Fits my car" on={filters.fits} style={s.lift} onPress={() => setFilter({ fits: !filters.fits, chargers: true })} />}
            <Chip label="Fast, 50 kW+" on={filters.minKw >= 50} style={s.lift} onPress={() => setFilter({ minKw: filters.minKw >= 50 ? 0 : 50, chargers: true })} />
            <Chip label="Workshops" on={filters.workshops} style={s.lift} onPress={() => setFilter({ workshops: !filters.workshops })} />
          </ScrollView>
        </View>
      )}

      {idle && (
        <CircleBtn
          icon="crosshairs-gps" label="Show where I am" size={50} bg={sheetBg(C)} style={[s.locate, s.lift, { bottom: LIST_PEEK + 14 }]}
          onPress={() => {
            if (!userLocation) { if (locationOff) Linking.openSettings(); return; }
            flyTo([userLocation.longitude, userLocation.latitude], 14, LIST_PEEK);
          }}
        />
      )}

      {/* ── Nearby list ──────────────────────────────────────────────────────── */}
      {idle && (
        <NearbySheet
          topGap={insets.top + 118}
          title={places.length > 0 && placesWithin === 0 && userLocation ? 'Nearest to you' : vehicle && filters.fits && filters.chargers ? 'Good for your car' : 'Near you'}
          sub={locationOff ? undefined
            : !userLocation ? 'Finding where you are'
            : placesWithin > 0 ? `${placesWithin} within ${CHARGER_SEARCH_RADIUS_KM} km` : undefined}
          places={places}
          header={locationOff
            ? <Row icon="map-marker-off" title="Location is off" sub="Turn it on to see how far each charger is." chevron onPress={() => Linking.openSettings()} />
            : null}
          empty={nearbyChargers.length === 0
            ? <Sub style={{ paddingVertical: 14 }}>Loading chargers. This needs internet the first time.</Sub>
            : <View><Sub style={{ paddingVertical: 14 }}>Nothing matches your filters.</Sub><Btn kind="quiet" onSheet label="Clear filters" onPress={() => setFilters(DEFAULT_FILTERS)} /></View>}
          renderPlace={p => {
            if (p.kind !== 'charger') return (
              <Row icon={p.kind === 'workshop' ? 'wrench' : 'car-tire-alert'} title={p.item.name} titleLines={1}
                sub={[p.km != null ? fmtKm(p.km) : null, p.kind === 'workshop' ? 'Workshop' : 'Tyre shop'].filter(Boolean).join(', ')}
                onPress={() => openService(p.kind, p.item)} />
            );
            const kw = topPowerKw(p.item, vehicle);
            const min = minutesTo80(p.item, vehicle, batteryPct);
            return (
              <Row title={p.item.name} titleLines={1}
                sub={[p.km != null ? fmtKm(p.km) : null, p.item.status === 'offline' ? 'out of service' : min ? `about ${fmtMin(min)} to 80%` : null].filter(Boolean).join(', ') || undefined}
                right={kw > 0 ? <Text style={[T.titleSm, { color: p.item.status === 'offline' ? C.textMuted : C.accentFg }]}>{Math.round(kw)} kW</Text> : undefined}
                onPress={() => openCharger(p.item)} />
            );
          }}
        />
      )}

      {/* ── Charging now ─────────────────────────────────────────────────────── */}
      {charging && activeChargerSession && (
        <View style={s.panel}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="lightning-bolt" size={26} color={C.accentFg} />
            <H3 lines={1} style={{ flex: 1 }}>{activeChargerSession.chargerName}</H3>
          </View>
          <Text style={s.timer} accessibilityLabel={`Charging for ${fmtMin(elapsedSec / 60)}`}>{fmtElapsed(elapsedSec)}</Text>
          <Sub style={{ marginBottom: 16 }}>
            Plugged in since {new Date(activeChargerSession.startTime).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })}. Check your car or the charger for the battery level.
          </Sub>
          <Btn label="I've finished" onPress={openFinish} />
        </View>
      )}

      {/* ── Charger ──────────────────────────────────────────────────────────── */}
      {selectedCharger && !routeActive && (() => {
        const c = selectedCharger;
        const km = userLocation ? haversineKm(userLocation, c.coordinates) : null;
        const min = minutesTo80(c, vehicle, batteryPct);
        const kw = topPowerKw(c, vehicle);
        const fit = fitsCar(c, vehicle);
        const facts = [
          km != null ? { value: fmtKm(km), label: 'away' } : null,
          min != null ? { value: min === 0 ? 'Now' : fmtMin(min), label: 'to 80%' } : null,
          kw > 0 ? { value: `${Math.round(kw)} kW`, label: 'top speed' } : null,
        ].filter(f => f !== null);
        const address = tidyAddress(c.address);
        return (
          <View style={[s.panel, s.tallPanel]}>
            <View style={s.panelHead}>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" numberOfLines={2} style={[T.displaySm, { color: C.text }]}>{c.name}</Text>
                {address ? <Sub lines={2}>{address}</Sub> : null}
              </View>
              <CircleBtn icon="close" label="Close" onPress={() => setSelectedCharger(null)} />
            </View>
            <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
              {facts.length > 0 && <Stats items={facts} />}
              {fit === false && <Note text={`None of the plugs listed here fit your ${carName}.`} />}
              <List style={{ marginTop: 6 }}>
                {c.connectors.map((con, i) => {
                  const ok = fitsCar({ connectors: [con] }, vehicle);
                  return (
                    <Row key={i} icon="ev-plug-type2" title={CONNECTOR_LABELS[con.type] ?? con.type}
                      sub={[con.powerKw > 0 ? `${con.powerKw} kW` : 'Speed not listed', con.count > 1 ? `${con.count} plugs` : null].filter(Boolean).join(', ')}
                      right={ok ? <Text style={[T.label, { color: C.accentFg }]}>Fits your car</Text> : ok === false ? "Doesn't fit" : undefined} />
                  );
                })}
                {c.connectors.length === 0 && <Row icon="ev-plug-type2" title="Plugs not listed" />}
                {c.pricing ? <Row icon="cash" title={c.pricing} titleLines={3} /> : null}
                {c.operator ? <Row icon="domain" title={c.operator} /> : null}
                <Row icon="information-outline" title={STATUS_TEXT[c.status]} sub="We can't see if someone is using it right now." />
              </List>
            </ScrollView>
            <Btn label="Drive here" style={{ marginTop: 10 }} onPress={() => driveTo(c.name, c.coordinates, c)} />
          </View>
        );
      })()}

      {/* ── Workshop or tyre shop ────────────────────────────────────────────── */}
      {selectedServicePOI && !routeActive && (() => {
        const poi = selectedServicePOI.item;
        const workshop = selectedServicePOI.kind === 'workshop';
        const special = workshop ? (poi as EVWorkshop).isEvCertified : (poi as TyreShop).isEvSpecialist;
        const km = userLocation ? haversineKm(userLocation, poi.coordinates) : null;
        const address = tidyAddress(poi.address ?? '');
        return (
          <View style={s.panel}>
            <View style={s.panelHead}>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" numberOfLines={2} style={[T.displaySm, { color: C.text }]}>{poi.name}</Text>
                <Sub lines={2}>{[workshop ? 'Workshop' : 'Tyre shop', km != null ? `${fmtKm(km)} away` : null].filter(Boolean).join(', ')}</Sub>
              </View>
              <CircleBtn icon="close" label="Close" onPress={() => setSelectedServicePOI(null)} />
            </View>
            <List>
              {special ? <Row icon="check-decagram" title={workshop ? 'Listed as an EV workshop' : 'Listed as an EV tyre specialist'} /> : null}
              {address ? <Row icon="map-marker" title={address} titleLines={3} /> : null}
              {poi.openingHours ? <Row icon="clock-outline" title={poi.openingHours} titleLines={3} /> : null}
              {poi.phone ? <Row icon="phone" title={poi.phone} chevron onPress={() => { Linking.openURL(`tel:${poi.phone!.replace(/[^+\d]/g, '')}`).catch(() => {}); }} /> : null}
            </List>
            <Btn label="Drive here" style={{ marginTop: 12 }} onPress={() => driveTo(poi.name, poi.coordinates)} />
          </View>
        );
      })()}

      {/* ── Route preview ────────────────────────────────────────────────────── */}
      {routeActive && !isNavigating && (
        <>
          <CircleBtn icon="chevron-left" label="Back to the map" size={48} bg={sheetBg(C)} style={[s.routeBack, s.lift, { top: insets.top + 8 }]} onPress={clearRoute} />
          <View style={s.panel} onLayout={(e) => setRoutePanelH(Math.round(e.nativeEvent.layout.height))}>
            <View style={s.panelHead}>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" numberOfLines={2} style={[T.displaySm, { color: C.text }]}>{destination?.label ?? 'Your route'}</Text>
                <Sub lead>{loading ? 'Finding the best way' : analysis ? `${fmtKm(analysis.distanceKm)}, ${fmtMin(totalMin)}` : remainingDistKm != null ? fmtKm(remainingDistKm) : ''}</Sub>
              </View>
              {!loading && <CircleBtn icon="swap-vertical" label="Swap start and end" onPress={handleSwap} />}
            </View>
            {loading ? <ActivityIndicator color={C.accentFg} style={{ marginVertical: 26 }} accessibilityLabel="Loading" /> : (
              <>
                {analysis && (
                  <List style={{ marginBottom: 12 }}>
                    <Row icon="circle-slice-8" title={customOrigin?.label ?? 'My location'} titleLines={1} right={`${Math.round(batteryPct)}%`} />
                    {analysis.suggestion && (
                      <Row icon="lightning-bolt" title={analysis.suggestion.charger.name} titleLines={1}
                        sub={chargeStopIncluded ? `Charge about ${fmtMin(analysis.suggestion.chargingMin)} to ${analysis.suggestion.chargeToPct}%` : 'Suggested stop to charge'}
                        right={<Chip label={stopRouteLoading ? 'Wait' : chargeStopIncluded ? 'Remove' : 'Add'} on={!chargeStopIncluded} onSheet onPress={() => { if (!stopRouteLoading) handleToggleChargeStop(); }} />} />
                    )}
                    <Row icon="map-marker" title={destination?.label ?? ''} titleLines={1} right={arrivalPct != null ? `about ${arrivalPct}%` : undefined} />
                  </List>
                )}
                {analysis && arrivalPct != null && arrivalPct < 10 && (
                  <Note style={{ marginTop: 0, marginBottom: 12 }} text={analysis.suggestion ? 'You may run out on the way. Add the stop above.' : "You may run out on the way, and we couldn't find a charger that fits along it. Charge before you go."} />
                )}
                {activeChargerSession && (
                  <Row icon="lightning-bolt" title="Still marked as charging" sub={activeChargerSession.chargerName} chevron onPress={openFinish} />
                )}
                {startsElsewhere
                  ? <Sub style={{ marginBottom: 6 }}>This route starts somewhere else, so it's only a preview.</Sub>
                  : <Btn label="Start driving" icon="navigation" onPress={handleStartNavigation} />}
              </>
            )}
          </View>
        </>
      )}

      {/* ── Driving ──────────────────────────────────────────────────────────── */}
      {isNavigating && (
        <>
          <View style={[s.maneuver, s.lift, { top: insets.top + 6 }]} accessibilityLiveRegion="polite">
            {isRerouting ? (
              <>
                <ActivityIndicator color={C.accentFg} size="large" style={{ width: 58 }} />
                <Text style={[T.displaySm, { color: C.text, flex: 1 }]}>Finding a new way</Text>
              </>
            ) : step && userLocation ? (
              <>
                <Icon name={getManeuverIcon(step)} size={58} color={C.accentFg} />
                <View style={{ flex: 1 }}>
                  <Text style={s.maneuverDist}>{fmtManeuverDist(haversineKm(userLocation, step.maneuverLocation))}</Text>
                  <Text numberOfLines={2} style={[T.bodyLg, { color: C.text }]}>{step.instruction}</Text>
                </View>
                {nextStep && (
                  <View style={{ alignItems: 'center' }}>
                    <Sub>Then</Sub>
                    <Icon name={getManeuverIcon(nextStep)} size={26} color={C.textSub} />
                  </View>
                )}
              </>
            ) : <Text style={[T.titleLg, { color: C.text, flex: 1 }]}>Follow the lime line</Text>}
          </View>

          {mapPannedAway && (
            <Btn label="Recentre" icon="crosshairs-gps" kind="white" style={[s.recentre, s.lift, { bottom: navHudHeight + 14 }]} onPress={handleRecenterNav} />
          )}

          <View style={[s.panel, { paddingBottom: Math.max(insets.bottom, 14) }]} onLayout={(e) => setNavHudHeight(e.nativeEvent.layout.height)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={s.eta} accessibilityLabel={etaMin !== null ? `Arriving at ${clockIn(etaMin)}` : undefined}>{etaMin !== null ? clockIn(etaMin) : 'On the way'}</Text>
                <Sub lead>{[etaMin !== null ? fmtMin(etaMin) : null, remainingDistKm !== null ? fmtKm(remainingDistKm) : null].filter(Boolean).join(', ')}</Sub>
              </View>
              <CircleBtn icon={isMuted ? 'volume-off' : 'volume-high'} label={isMuted ? 'Turn voice on' : 'Turn voice off'} size={54} onPress={() => setIsMuted(v => !v)} />
              <Btn label="End" kind="danger" style={{ paddingHorizontal: 24 }} onPress={handleEndNavigation} />
            </View>
            {arrivalPct != null && <Sub style={{ marginTop: 8 }}>You'll arrive with about {arrivalPct}%</Sub>}
          </View>
        </>
      )}

      {/* ── Search ───────────────────────────────────────────────────────────── */}
      {searchOpen && (
        <View style={[StyleSheet.absoluteFill, { zIndex: 30 }]}>
          <Page onBack={closeSearch} inTabs>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <CircleBtn icon="chevron-left" label="Back" onPress={closeSearch} />
              <View style={{ flex: 1 }}>
                <Field label="Where to?" value={destText} onChange={handleSearch} autoFocus autoCorrect={false} returnKeyType="search" placeholder="Place, address or charger"
                  right={destLoading ? <ActivityIndicator color={C.accentFg} /> : destText ? <CircleBtn icon="close" label="Clear" size={32} bg="transparent" onPress={() => handleSearch('')} /> : undefined} />
              </View>
            </View>
            {destText.trim() ? (
              <List>
                {chargerMatches.map(c => (
                  <Row key={c.id} icon="lightning-bolt" title={c.name} titleLines={1} sub={userLocation ? `Charger, ${fmtKm(haversineKm(userLocation, c.coordinates))}` : 'Charger'}
                    onPress={() => { Keyboard.dismiss(); clearRoute(); setSearchOpen(false); openCharger(c); }} />
                ))}
                {destResults.map((r, i) => <Row key={`r${i}`} icon="map-marker" title={r.label} onPress={() => driveTo(r.label, r.coordinates)} />)}
                {!destLoading && destResults.length === 0 && chargerMatches.length === 0 && destText.trim().length > 2
                  ? <Sub style={{ paddingVertical: 16 }}>Nothing found yet. Try the street, building or town.</Sub> : null}
              </List>
            ) : recentDests.length > 0 ? (
              <>
                <H3 style={{ marginTop: 10 }}>Recent</H3>
                <List>{recentDests.map((r, i) => <Row key={i} icon="history" title={r.label} titleLines={1} onPress={() => driveTo(r.label, r.coordinates)} />)}</List>
              </>
            ) : <Sub style={{ marginTop: 14 }}>Places you go to will show up here.</Sub>}
          </Page>
        </View>
      )}

      {/* ── Filters ──────────────────────────────────────────────────────────── */}
      <Sheet visible={filterOpen} onClose={() => setFilterOpen(false)} title="Filters"
        right={filterCount > 0 ? <TextLink label="Reset" onPress={() => setFilters(DEFAULT_FILTERS)} /> : undefined}
        footer={<Btn label={filters.chargers ? `Show ${visibleChargers.length} ${visibleChargers.length === 1 ? 'charger' : 'chargers'}` : 'Done'} onPress={() => setFilterOpen(false)} />}>
        <List>
          <ToggleRow icon="ev-station" title="Chargers" value={filters.chargers} onChange={v => setFilter({ chargers: v })} />
          {vehicle ? <ToggleRow icon="car-side" title="Only ones that fit my car" sub={carName!} value={filters.fits} onChange={v => setFilter({ fits: v })} /> : null}
        </List>
        <H3 style={{ marginTop: 16, marginBottom: 10 }}>Charging speed</H3>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {SPEEDS.map(x => <Chip key={x.kw} label={x.label} on={filters.minKw === x.kw} onSheet onPress={() => setFilter({ minKw: x.kw })} />)}
        </View>
        <H3 style={{ marginTop: 6 }}>Also show</H3>
        <List>
          <ToggleRow icon="wrench" title="Workshops" value={filters.workshops} onChange={v => setFilter({ workshops: v })} />
          <ToggleRow icon="car-tire-alert" title="Tyre shops" value={filters.tyres} onChange={v => setFilter({ tyres: v })} />
        </List>
      </Sheet>

      {/* ── Arrived ──────────────────────────────────────────────────────────── */}
      <Sheet visible={arrivalModalVisible} onClose={() => { setArrivalModalVisible(false); clearRoute(); }}>
        <H1>You're here</H1>
        <Sub lead style={{ marginTop: 6, marginBottom: 22 }}>{arrivalCharger?.name ?? destination?.label ?? ''}</Sub>
        {arrivalCharger && !activeChargerSession ? (
          <View style={{ gap: 10 }}>
            <Btn label="I've plugged in" icon="lightning-bolt" onPress={() => { startChargerSession(arrivalCharger.id, arrivalCharger.name); setArrivalModalVisible(false); clearRoute(); }} />
            <Btn label="Not charging" kind="quiet" onSheet onPress={() => { setArrivalModalVisible(false); clearRoute(); }} />
          </View>
        ) : <Btn label="Done" onPress={() => { setArrivalModalVisible(false); clearRoute(); }} />}
      </Sheet>

      {/* ── Finish charging ──────────────────────────────────────────────────── */}
      <Sheet visible={endSessionVisible} onClose={() => setEndSessionVisible(false)} title="How did it go?"
        footer={<Btn label="Save this charge" onPress={handleSaveSession} />}>
        <Sub style={{ marginBottom: 14 }}>{activeChargerSession?.chargerName}, {fmtMin(elapsedSec / 60)}</Sub>
        <View style={{ gap: 10 }}>
          <Field onSheet label="Energy added" value={sessionKwhText} onChange={setSessionKwhText} unit="kWh" keyboardType="decimal-pad" placeholder="25.5" />
          <Field onSheet label="What you paid (optional)" value={sessionCostText} onChange={setSessionCostText} prefix="RM" keyboardType="decimal-pad" placeholder="0.00" />
          <Field onSheet label="Distance since your last charge (optional)" value={sessionDistText} onChange={setSessionDistText} unit="km" keyboardType="decimal-pad" placeholder="150" />
        </View>
        <H3 style={{ marginTop: 18, marginBottom: 10 }}>Plug</H3>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['CCS', 'Type2', 'CHAdeMO'] as const).map(ct => (
            <Chip key={ct} label={ct === 'Type2' ? 'Type 2' : ct} on={sessionConnector === ct} onSheet onPress={() => setSessionConnector(ct)} />
          ))}
        </View>
        <TextLink label="Delete this charge" style={{ marginTop: 14 }} onPress={discardSession} />
      </Sheet>
    </View>
  );
}

/** The list over the map. Folded it shows the first few places; drag or tap the top to open it. */
function NearbySheet({ topGap, title, sub, places, header, empty, renderPlace }: {
  topGap: number; title: string; sub?: string; places: Place[]; header: React.ReactElement | null;
  empty: React.ReactElement; renderPlace: (p: Place) => React.ReactElement;
}) {
  const C = useThemeColors();
  const [boxH, setBoxH] = useState(0);
  const [open, setOpen] = useState(false);
  const listRef = useRef<FlatList<Place>>(null);
  const height = Math.max(LIST_PEEK, boxH - topGap);
  const folded = height - LIST_PEEK;
  const y = useRef(new Animated.Value(0)).current;
  const live = useRef({ folded, open });
  live.current = { folded, open };

  function snap(next: boolean) {
    setOpen(next);
    if (!next) listRef.current?.scrollToOffset({ offset: 0, animated: false });
    Animated.spring(y, { toValue: next ? 0 : live.current.folded, useNativeDriver: true, bounciness: 0, speed: 16 }).start();
  }
  const snapRef = useRef(snap);
  snapRef.current = snap;

  useEffect(() => { y.setValue(live.current.open ? 0 : folded); }, [folded]);

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 5 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => {
      const from = live.current.open ? 0 : live.current.folded;
      y.setValue(Math.max(0, Math.min(live.current.folded, from + g.dy)));
    },
    onPanResponderRelease: (_, g) => snapRef.current(Math.abs(g.dy) < 24 ? live.current.open : g.dy < 0),
    onPanResponderTerminate: () => snapRef.current(live.current.open),
  })).current;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={e => setBoxH(e.nativeEvent.layout.height)}>
      {boxH > 0 && (
        <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, backgroundColor: sheetBg(C), borderTopLeftRadius: 26, borderTopRightRadius: 26, borderTopWidth: 1, borderColor: C.border, transform: [{ translateY: y }] }}>
          <View {...pan.panHandlers}>
            <TouchableOpacity onPress={() => snap(!open)} activeOpacity={1} accessibilityRole="button" accessibilityLabel={open ? 'Show the map' : 'Show the whole list'} style={{ paddingTop: 10, paddingHorizontal: 20, paddingBottom: 4 }}>
              <Grabber />
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                <Text style={[T.titleLg, { color: C.text, flexShrink: 1 }]}>{title}</Text>
                {sub ? <Sub>{sub}</Sub> : null}
              </View>
            </TouchableOpacity>
          </View>
          <FlatList
            ref={listRef}
            data={places}
            keyExtractor={p => `${p.kind}-${p.item.id}`}
            renderItem={({ item, index }) => <View style={index > 0 && { borderTopWidth: 1, borderTopColor: C.border }}>{renderPlace(item)}</View>}
            ListHeaderComponent={header}
            ListEmptyComponent={empty}
            scrollEnabled={open}
            initialNumToRender={6}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
          />
        </Animated.View>
      )}
    </View>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    root:         { flex: 1, backgroundColor: C.bg },
    // Floating things need an edge: a dark card on a dark map has no contrast without one.
    lift:         { borderWidth: 1, borderColor: C.border, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.22, shadowRadius: 9, elevation: 5 },
    top:          { position: 'absolute', left: 0, right: 0 },
    searchPill:   { marginHorizontal: 14, height: 58, borderRadius: 29, backgroundColor: sheetBg(C), flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
    searchTap:    { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18 },
    avatar:       { width: 42, height: 42, borderRadius: 21, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
    chips:        { paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
    locate:       { position: 'absolute', right: 14 },
    panel:        { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: sheetBg(C), borderTopLeftRadius: 26, borderTopRightRadius: 26, borderTopWidth: 1, borderColor: C.border, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
    tallPanel:    { maxHeight: '68%' },
    panelHead:    { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
    timer:        { fontFamily: FontFamily.poppinsSemiBold, fontSize: 60, lineHeight: 76, letterSpacing: -1, color: C.text, fontVariant: ['tabular-nums'], marginTop: 8 },
    routeBack:    { position: 'absolute', left: 14 },
    maneuver:     { position: 'absolute', left: 12, right: 12, minHeight: 110, borderRadius: 24, backgroundColor: sheetBg(C), flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
    maneuverDist: { fontFamily: FontFamily.poppinsSemiBold, fontSize: 40, lineHeight: 48, letterSpacing: -1, color: C.text, fontVariant: ['tabular-nums'] },
    recentre:     { position: 'absolute', alignSelf: 'center', height: 48, borderRadius: 24 },
    eta:          { fontFamily: FontFamily.poppinsSemiBold, fontSize: 36, lineHeight: 44, letterSpacing: -0.8, color: C.text, fontVariant: ['tabular-nums'] },
    destMarker:   { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 7, borderColor: INK },
    stopMarker:   { width: 30, height: 30, borderRadius: 15, backgroundColor: LIME, borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center' },
  });
}
