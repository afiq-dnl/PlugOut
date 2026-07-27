import React, { useEffect, useRef, useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Platform } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Coordinates } from '../../../core/types';
import { RouteStep } from '../../../core/services/routeService';
import { useStore } from '../../../core/store';
import { haversineM } from '../../../core/utils';

// ── Constants ─────────────────────────────────────────────────────────────────
// Advance to the next step when the user is within this many metres of the maneuver point
const ADVANCE_THRESHOLD_M = 40;
// Show "approaching" warning colour below this distance
const WARN_THRESHOLD_M = 150;

// ── Format distance for display ───────────────────────────────────────────────
function fmtDist(metres: number): string {
  if (metres >= 1000) return `${(metres / 1000).toFixed(1)} km`;
  if (metres >= 100)  return `${Math.round(metres / 10) * 10} m`;
  return `${Math.round(metres)} m`;
}

function fmtETA(minutes: number): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() + Math.round(minutes));
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ── Maneuver icon mapping ─────────────────────────────────────────────────────
function maneuverIcon(type: string, modifier?: string): string {
  if (type === 'arrive')  return 'map-marker';
  if (type === 'depart')  return 'navigation-variant';

  if (type === 'roundabout' || type === 'rotary') return 'refresh-cw';
  if (type === 'exit roundabout' || type === 'exit rotary') return 'corner-up-right';

  if (type === 'merge') {
    return modifier?.includes('left') ? 'git-merge' : 'git-merge';
  }
  if (type === 'fork') {
    return modifier?.includes('left') ? 'git-branch' : 'git-branch';
  }
  if (type === 'on ramp')  return 'corner-down-right';
  if (type === 'off ramp') return 'corner-up-right';

  // turn / end of road / new name / continue
  switch (modifier) {
    case 'left':         return 'corner-down-left';
    case 'right':        return 'corner-down-right';
    case 'slight left':  return 'corner-up-left';
    case 'slight right': return 'corner-up-right';
    case 'sharp left':   return 'arrow-left';
    case 'sharp right':  return 'arrow-right';
    case 'uturn':        return 'rotate-ccw';
    default:             return 'arrow-up';
  }
}

// ── Maneuver icon colour ──────────────────────────────────────────────────────
function maneuverColor(type: string, modifier?: string): string {
  if (type === 'arrive') return '#22c55e';
  if (modifier === 'uturn') return '#ef4444';
  if (modifier?.includes('left') || modifier?.includes('right')) return '#3b82f6';
  return '#fff';
}

// ── Lane indicator ────────────────────────────────────────────────────────────
function LaneIndicators({ lanes }: { lanes: RouteStep['lanes'] }) {
  if (!lanes || lanes.length === 0) return null;
  return (
    <View style={lane.row}>
      {lanes.map((l, i) => {
        const arrow = l.indications[0] ?? 'straight';
        const icon  = arrow === 'left'           ? 'arrow-left'
                    : arrow === 'right'          ? 'arrow-right'
                    : arrow === 'slight left'    ? 'corner-up-left'
                    : arrow === 'slight right'   ? 'corner-up-right'
                    : arrow === 'sharp left'     ? 'arrow-left'
                    : arrow === 'sharp right'    ? 'arrow-right'
                    : 'arrow-up';
        return (
          <View key={i} style={[lane.cell, l.valid && lane.cellValid]}>
            <MaterialCommunityIcons name={icon as any} size={12} color={l.valid ? '#fff' : '#3a3d52'} />
          </View>
        );
      })}
    </View>
  );
}
const lane = StyleSheet.create({
  row:       { flexDirection: 'row', gap: 4, marginTop: 6 },
  cell:      { width: 28, height: 28, borderRadius: 6, backgroundColor: '#1a1d2e', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#252840' },
  cellValid: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
});

// ── Battery colour ────────────────────────────────────────────────────────────
function batteryColor(pct: number) {
  if (pct <= 10) return '#ef4444';
  if (pct <= 20) return '#f59e0b';
  return '#22c55e';
}

// ── Props ─────────────────────────────────────────────────────────────────────
interface Props {
  destination: string;
  distanceKm: number;
  durationMin: number;
  arrivalBatteryPct: number;
  userLocation: Coordinates | null;
  onStop: () => void;
  chargingStopName?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────
export function NavigationHUD({
  destination, distanceKm, durationMin, arrivalBatteryPct, userLocation, onStop, chargingStopName,
}: Props) {
  const steps            = useStore((s) => s.routeSteps);
  const currentStepIndex = useStore((s) => s.currentStepIndex);
  const setCurrentStepIndex = useStore((s) => s.setCurrentStepIndex);

  const slideTop = useRef(new Animated.Value(-140)).current;
  const slideBot = useRef(new Animated.Value(200)).current;

  // Remaining distance + time tracked from GPS (falls back to timer when no steps)
  const [remainingKm,  setRemainingKm]  = useState(distanceKm);
  const [remainingMin, setRemainingMin] = useState(durationMin);

  // Slide in on mount
  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideTop, { toValue: 0, useNativeDriver: true, tension: 60, friction: 10 }),
      Animated.spring(slideBot, { toValue: 0, useNativeDriver: true, tension: 60, friction: 10 }),
    ]).start();
  }, []);

  // ── GPS-based step advancement ─────────────────────────────────────────────
  useEffect(() => {
    if (!userLocation || steps.length === 0) return;

    // Look at the NEXT step's maneuver location — advance when we're close
    const nextIndex = currentStepIndex + 1;
    if (nextIndex >= steps.length) return;

    const nextManeuver = steps[nextIndex].maneuverLocation;
    const dist = haversineM(userLocation, nextManeuver);

    if (dist < ADVANCE_THRESHOLD_M) {
      setCurrentStepIndex(nextIndex);
    }
  }, [userLocation, steps, currentStepIndex, setCurrentStepIndex]);

  // ── Update remaining distance from GPS proximity to destination ───────────
  useEffect(() => {
    if (!userLocation || steps.length === 0) return;
    // Sum distances of all remaining steps
    const remaining = steps
      .slice(currentStepIndex)
      .reduce((sum, s) => sum + s.distance, 0);
    if (remaining > 0) {
      setRemainingKm(remaining / 1000);
      // Estimate time from remaining distance at average 40 km/h urban speed
      const speedMs = 40_000 / 3600;
      setRemainingMin(remaining / speedMs / 60);
    }
  }, [currentStepIndex, steps, userLocation]);

  // ── Fallback countdown when no GPS steps ──────────────────────────────────
  useEffect(() => {
    if (steps.length > 0) return; // GPS-based, no need for timer
    const t = setInterval(() => {
      setRemainingMin((m) => Math.max(0, m - 1 / 6));
      setRemainingKm((k)  => Math.max(0, k - (distanceKm / (durationMin * 6))));
    }, 10_000);
    return () => clearInterval(t);
  }, [steps.length, distanceKm, durationMin]);

  // ── Current and next step data ─────────────────────────────────────────────
  const hasSteps   = steps.length > 0;
  const curStep    = hasSteps ? steps[currentStepIndex] : null;
  const nextStep   = hasSteps ? steps[currentStepIndex + 1] : null;
  const finalStep  = hasSteps ? steps[steps.length - 1] : null;

  // Distance to the NEXT maneuver (what the driver needs to act on)
  const distToNext = (userLocation && nextStep)
    ? haversineM(userLocation, nextStep.maneuverLocation)
    : (curStep?.distance ?? 0);

  const approaching = distToNext < WARN_THRESHOLD_M && distToNext > 0;
  const distColor   = approaching ? '#f59e0b' : '#e8eaf0';

  const iconName  = curStep ? maneuverIcon(curStep.maneuverType, curStep.maneuverModifier) : 'arrow-up';
  const iconColor = curStep ? maneuverColor(curStep.maneuverType, curStep.maneuverModifier) : '#fff';
  const iconBg    = curStep?.maneuverType === 'arrive' ? '#22c55e'
                  : approaching                        ? '#f97316'
                  : '#3b82f6';

  const instructionText = curStep?.instruction ?? destination;
  const nextText = nextStep
    ? `Then: ${nextStep.instruction}`
    : finalStep?.maneuverType === 'arrive'
    ? 'Arriving at destination'
    : '';

  const bColor = batteryColor(arrivalBatteryPct);

  return (
    <>
      {/* ── Top instruction bar ─────────────────────────────────────────── */}
      <Animated.View style={[styles.topBar, { transform: [{ translateY: slideTop }] }]}>

        {/* Maneuver icon */}
        <View style={[styles.arrowBox, { backgroundColor: iconBg }]}>
          <MaterialCommunityIcons name={iconName as any} size={24} color={iconColor} />
          {curStep?.maneuverType === 'roundabout' && curStep.exitNumber != null && (
            <View style={styles.exitBadge}>
              <Text style={styles.exitBadgeText}>{curStep.exitNumber}</Text>
            </View>
          )}
        </View>

        {/* Instruction text */}
        <View style={styles.instructionCol}>
          {/* Distance to next maneuver */}
          <Text style={[styles.instructionDist, { color: distColor }]}>
            {fmtDist(distToNext)}
          </Text>
          {/* Street / action */}
          <Text style={styles.instructionLabel} numberOfLines={2}>
            {instructionText}
          </Text>
          {/* Next step preview */}
          {nextText ? (
            <Text style={styles.nextLabel} numberOfLines={1}>{nextText}</Text>
          ) : null}
          {/* Lane indicators */}
          {curStep?.lanes && <LaneIndicators lanes={curStep.lanes} />}
        </View>

        {/* Stop button */}
        <TouchableOpacity style={styles.stopBtn} onPress={onStop}>
          <MaterialCommunityIcons name="close" size={14} color="#ef4444" />
          <Text style={styles.stopBtnText}>Stop</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* ── Bottom info bar ─────────────────────────────────────────────── */}
      <Animated.View style={[styles.bottomBar, { transform: [{ translateY: slideBot }] }]}>
        <View style={styles.bottomStat}>
          <Text style={styles.bottomVal}>{fmtDist(remainingKm * 1000)}</Text>
          <Text style={styles.bottomLabel}>Remaining</Text>
        </View>
        <View style={styles.bottomDivider} />
        <View style={styles.bottomStat}>
          <Text style={styles.bottomVal}>{fmtETA(remainingMin)}</Text>
          <Text style={styles.bottomLabel}>Arrival</Text>
        </View>
        <View style={styles.bottomDivider} />
        <View style={styles.bottomStat}>
          <Text style={[styles.bottomVal, { color: bColor }]}>{arrivalBatteryPct}%</Text>
          <Text style={styles.bottomLabel}>Battery on arrival</Text>
        </View>
        {chargingStopName && (
          <>
            <View style={styles.bottomDivider} />
            <View style={styles.bottomStat}>
              <MaterialCommunityIcons name="lightning-bolt" size={16} color="#3b82f6" />
              <Text style={styles.bottomLabel} numberOfLines={1}>{chargingStopName}</Text>
            </View>
          </>
        )}
        {/* Step counter — helps driver understand progress */}
        {hasSteps && (
          <>
            <View style={styles.bottomDivider} />
            <View style={styles.bottomStat}>
              <Text style={styles.bottomVal}>{currentStepIndex + 1}/{steps.length}</Text>
              <Text style={styles.bottomLabel}>Step</Text>
            </View>
          </>
        )}
      </Animated.View>
    </>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  topBar: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50,
    backgroundColor: '#0f1117f8',
    flexDirection: 'row', alignItems: 'flex-start',
    paddingTop: Platform.OS === 'ios' ? 56 : 40,
    paddingBottom: 16, paddingHorizontal: 16,
    gap: 14,
    borderBottomWidth: 1, borderBottomColor: '#1a1d2e',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8,
    elevation: 8,
  },
  arrowBox: {
    width: 56, height: 56, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
    marginTop: 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4,
    elevation: 4,
  },
  exitBadge: {
    position: 'absolute', bottom: -4, right: -4,
    width: 18, height: 18, borderRadius: 9,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#3b82f6',
  },
  exitBadgeText: { fontSize: 9, fontWeight: '800', color: '#1a1d2e' },

  instructionCol: { flex: 1 },
  instructionDist: { fontSize: 26, fontWeight: '800', lineHeight: 30 },
  instructionLabel: {
    fontSize: 15, color: '#e8eaf0', fontWeight: '600', marginTop: 2, lineHeight: 20,
  },
  nextLabel: {
    fontSize: 11, color: '#4b4f6a', marginTop: 4, lineHeight: 15,
  },

  stopBtn: {
    backgroundColor: '#ef444418', borderWidth: 1, borderColor: '#ef444440',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8,
    flexDirection: 'row', alignItems: 'center', gap: 5,
    marginTop: 4,
  },
  stopBtnText: { color: '#ef4444', fontSize: 12, fontWeight: '700' },

  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 50,
    backgroundColor: '#0f1117f8',
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 16, paddingHorizontal: 4,
    paddingBottom: Platform.OS === 'ios' ? 34 : 16,
    borderTopWidth: 1, borderTopColor: '#1a1d2e',
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.4, shadowRadius: 8,
    elevation: 8,
  },
  bottomStat: { flex: 1, alignItems: 'center', gap: 2 },
  bottomVal:  { fontSize: 16, fontWeight: '800', color: '#e8eaf0' },
  bottomLabel:{ fontSize: 9, color: '#8b8fa8', textAlign: 'center' },
  bottomDivider: { width: 1, height: 32, backgroundColor: '#1a1d2e' },
});
