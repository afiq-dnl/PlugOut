import { useEffect, useRef } from 'react';
import * as Speech from 'expo-speech';
import { Audio, InterruptionModeIOS, InterruptionModeAndroid } from 'expo-av';
import type { RouteStep } from '../services/routeService';
import type { Coordinates } from '../types';
import { haversineKm } from '../utils';

async function duckAudio() {
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      interruptionModeIOS: InterruptionModeIOS.DuckOthers,
      shouldDuckAndroid: true,
      interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
    });
  } catch { /* ignore — non-fatal */ }
}

async function restoreAudio() {
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: false,
      staysActiveInBackground: false,
      interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
      shouldDuckAndroid: false,
      interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
    });
  } catch { /* ignore — non-fatal */ }
}

interface Opts {
  routeSteps: RouteStep[];
  currentStepIdx: number;
  isNavigating: boolean;
  isRerouting: boolean;
  userLocation: Coordinates | null;
  isMuted: boolean;
  destinationLabel: string;
}

// Priority order: Premium neural → Enhanced → system default
const VOICE_PRIORITY = [
  'com.apple.voice.premium.en-US.Nicky',
  'com.apple.voice.premium.en-US.Evan',
  'com.apple.voice.enhanced.en-US.Samantha',
  'com.apple.voice.enhanced.en-US.Nicky',
];

let selectedVoice: string | undefined;

async function resolveVoice(): Promise<void> {
  try {
    const available = await Speech.getAvailableVoicesAsync();
    const ids = new Set(available.map((v) => v.identifier));
    selectedVoice = VOICE_PRIORITY.find((id) => ids.has(id));
  } catch {
    selectedVoice = undefined;
  }
}

// Resolve once on first import
resolveVoice();

function speak(text: string) {
  duckAudio().then(() => {
    Speech.stop();
    Speech.speak(text, {
      language: 'en-US',
      voice: selectedVoice,
      pitch: 0.95,
      rate: 0.88,
      onDone:    () => restoreAudio(),
      onStopped: () => restoreAudio(),
      onError:   () => restoreAudio(),
    });
  });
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
  const isMutedRef  = useRef(isMuted);
  const stepsRef    = useRef(routeSteps);
  const stepIdxRef  = useRef(currentStepIdx);
  const approachRef = useRef(-1);

  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { stepsRef.current = routeSteps; }, [routeSteps]);
  useEffect(() => { stepIdxRef.current = currentStepIdx; }, [currentStepIdx]);

  // Re-resolve voice whenever navigation starts in case user downloaded a
  // better voice since the app launched
  useEffect(() => {
    if (!isNavigating) {
      Speech.stop();
      approachRef.current = -1;
      return;
    }
    resolveVoice().then(() => {
      if (isMutedRef.current) return;
      const step = stepsRef.current[0];
      if (step && step.maneuverType !== 'arrive') {
        speak(`Starting navigation. ${step.instruction}`);
      }
      approachRef.current = -1;
    });
  }, [isNavigating]);

  // Step advance
  useEffect(() => {
    if (!isNavigating || currentStepIdx === 0) return;
    if (isMutedRef.current) return;
    const step = stepsRef.current[currentStepIdx];
    if (!step) return;
    approachRef.current = -1;
    speak(step.instruction);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStepIdx]);

  // 300 m approach announcement
  useEffect(() => {
    if (!isNavigating || !userLocation || isMutedRef.current) return;
    const idx  = stepIdxRef.current;
    const step = stepsRef.current[idx];
    if (!step || step.maneuverType === 'arrive') return;
    const distM = haversineKm(userLocation, step.maneuverLocation) * 1000;
    if (distM < 350 && distM > 60 && approachRef.current !== idx) {
      approachRef.current = idx;
      const rounded = Math.round(distM / 50) * 50;
      speak(`In ${rounded} metres, ${step.instruction}`);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLocation]);

  // Rerouting
  useEffect(() => {
    if (!isNavigating || !isRerouting || isMutedRef.current) return;
    speak('Rerouting, please wait');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRerouting]);
}
