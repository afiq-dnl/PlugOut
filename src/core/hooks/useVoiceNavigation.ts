import { useEffect, useRef } from 'react';
import * as Speech from 'expo-speech';
import type { RouteStep } from '../services/routeService';
import type { Coordinates } from '../types';
import { haversineKm } from '../utils';

interface Opts {
  routeSteps: RouteStep[];
  currentStepIdx: number;
  isNavigating: boolean;
  isRerouting: boolean;
  userLocation: Coordinates | null;
  isMuted: boolean;
  destinationLabel: string;
}

function speak(text: string) {
  Speech.stop();
  Speech.speak(text, { language: 'en' });
}

export function useVoiceNavigation({
  routeSteps,
  currentStepIdx,
  isNavigating,
  isRerouting,
  userLocation,
  isMuted,
  destinationLabel,
}: Opts) {
  const isMutedRef   = useRef(isMuted);
  const stepsRef     = useRef(routeSteps);
  const stepIdxRef   = useRef(currentStepIdx);
  const approachRef  = useRef(-1); // last step idx for which 300m approach was announced

  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { stepsRef.current = routeSteps; }, [routeSteps]);
  useEffect(() => { stepIdxRef.current = currentStepIdx; }, [currentStepIdx]);

  // Navigation start / stop
  useEffect(() => {
    if (!isNavigating) {
      Speech.stop();
      approachRef.current = -1;
      return;
    }
    if (isMutedRef.current) return;
    const step = stepsRef.current[0];
    if (step && step.maneuverType !== 'arrive') {
      speak(`Starting navigation. ${step.instruction}`);
    }
    approachRef.current = -1;
  }, [isNavigating]);

  // Step advance (fires when currentStepIdx changes — skip idx 0, handled above)
  useEffect(() => {
    if (!isNavigating || currentStepIdx === 0) return;
    if (isMutedRef.current) return;
    const step = stepsRef.current[currentStepIdx];
    if (!step) return;
    approachRef.current = -1;
    speak(step.instruction);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStepIdx]);

  // 300 m approach announcement — runs every GPS update
  useEffect(() => {
    if (!isNavigating || !userLocation || isMutedRef.current) return;
    const idx  = stepIdxRef.current;
    const step = stepsRef.current[idx];
    if (!step || step.maneuverType === 'arrive') return;
    const distM = haversineKm(userLocation, step.maneuverLocation) * 1000;
    if (distM < 350 && distM > 60 && approachRef.current !== idx) {
      approachRef.current = idx;
      const rounded = Math.round(distM / 50) * 50;
      speak(`In ${rounded} meters, ${step.instruction}`);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLocation]);

  // Rerouting announcement
  useEffect(() => {
    if (!isNavigating || !isRerouting || isMutedRef.current) return;
    Speech.stop();
    Speech.speak('Rerouting, please wait', { language: 'en' });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRerouting]);
}
