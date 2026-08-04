import { create } from 'zustand';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EVCharger, EVVehicle, PlannedTrip, ChargingSession, Coordinates, TyreShop } from '../types';
import { GeoResult } from '../services/geocodingService';
import { RouteStep } from '../services/routeService';
import { signOut as supabaseSignOut } from '../services/authService';
import { supabase } from '../services/supabase';
import { fetchVehicle, saveVehicle, saveChargingSession, fetchChargingSessions } from '../services/userService';
import { loadDriverProfile, DriverProfile, DEFAULT_PROFILE } from '../services/drivingTelemetry';
import { logger } from '../logger';

// Prevents the auth state change listener from auto-logging in while the
// sign-up onboarding questionnaire is still in progress.
let _onboardingActive = false;
export function setOnboardingActive(v: boolean) {
  _onboardingActive = v;
  // Also update Zustand state so AppNavigator can guard against race-condition
  // navigation even if the auth listener's _onboardingActive check is bypassed
  // (e.g. due to a stale closure from Metro hot-reload).
  useStore.setState({ onboardingActive: v });
}

// Stored so we can unsubscribe the old listener before registering a new one
// on hot-reload — prevents stale handlers from firing alongside fixed ones.
let _authUnsub: (() => void) | null = null;

const BATTERY_PCT_KEY = '@ev_navigator/battery_pct';
const THEME_PREF_KEY  = '@ev_navigator/theme_pref';

export interface UserProfile {
  id?: string;   // Supabase user id
  name: string;
  email: string;
  createdAt: string;
}

interface EVNavigatorState {
  // Auth / profile
  profile: UserProfile | null;
  profileLoaded: boolean;
  onboardingActive: boolean;
  setProfile: (p: UserProfile | null) => void;
  loadProfile: () => Promise<void>;
  signOut: () => Promise<void>;

  // Vehicle
  vehicle: EVVehicle | null;
  batteryPct: number;
  setVehicle: (v: EVVehicle) => void;
  setBatteryPct: (pct: number) => void;
  loadBatteryPct: () => Promise<void>;

  // Location
  userLocation: Coordinates | null;
  setUserLocation: (loc: Coordinates) => void;

  // Chargers
  nearbyChargers: EVCharger[];
  selectedCharger: EVCharger | null;
  setNearbyChargers: (chargers: EVCharger[]) => void;
  setSelectedCharger: (charger: EVCharger | null) => void;

  // Trip
  activeTripPlan: PlannedTrip | null;
  setActiveTripPlan: (trip: PlannedTrip | null) => void;

  // Sessions
  chargingSessions: ChargingSession[];
  addChargingSession: (session: ChargingSession) => void;
  loadChargingSessions: () => Promise<void>;

  // Tyre shops
  selectedTyreShop: TyreShop | null;
  setSelectedTyreShop: (shop: TyreShop | null) => void;

  // Pending in-app navigation target
  pendingNavTarget: GeoResult | null;
  setPendingNavTarget: (target: GeoResult | null) => void;

  // Theme
  themePref: 'light' | 'dark';
  setThemePref: (pref: 'light' | 'dark') => void;
  loadThemePref: () => Promise<void>;

  // Driver profile
  driverProfile: DriverProfile;
  setDriverProfile: (p: DriverProfile) => void;
  loadDriverProfileFromStorage: () => Promise<void>;

  // Navigation
  isNavigating: boolean;
  routeGeometry: Coordinates[];
  routeSteps: RouteStep[];
  currentStepIndex: number;
  setIsNavigating: (v: boolean) => void;
  setRouteGeometry: (coords: Coordinates[]) => void;
  setRouteSteps: (steps: RouteStep[]) => void;
  setCurrentStepIndex: (i: number) => void;
}

export const useStore = create<EVNavigatorState>((set, get) => ({
  // ── Auth ────────────────────────────────────────────────────────────────────
  profile: null,
  profileLoaded: false,
  onboardingActive: false,

  setProfile: (profile) => {
    set({ profile });
    // When a user logs in, load their cloud data
    if (profile?.id) {
      fetchVehicle(profile.id)
        .then((v) => { if (v) set({ vehicle: v }); })
        .catch((e) => logger.error('fetchVehicle on login', e));
      fetchChargingSessions(profile.id)
        .then((sessions) => set({ chargingSessions: sessions }))
        .catch((e) => logger.error('fetchSessions on login', e));
    }
  },

  loadProfile: async () => {
    // Tear down any previous subscription before registering a new one.
    // Without this, Metro hot-reload accumulates stale listeners that still
    // fire with old (unfixed) closure code even after the module is updated.
    if (_authUnsub) { _authUnsub(); _authUnsub = null; }
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log('[AUTH]', event, 'onboarding=', _onboardingActive, 'user=', session?.user?.id?.slice(0, 8));
      Alert.alert('AUTH event', `event=${event}\nonboarding=${_onboardingActive}\nuser=${session?.user?.id?.slice(0,8) ?? 'none'}`);
      // Don't auto-login while the sign-up questionnaire is in progress —
      // the screen will call setProfile explicitly once onboarding finishes.
      if (_onboardingActive) { set({ profileLoaded: true }); return; }
      try {
        if (session?.user) {
          const user = session.user;
          const { data: profileRow, error: profileErr } = await supabase
            .from('profiles')
            .select('name')
            .eq('id', user.id)
            .single();

          // Use ONLY profiles.name — never fall back to user_metadata.name.
          // user_metadata.name is set by completeSignUp (updateUser) BEFORE the
          // questionnaire runs, so using it as a fallback would auto-login the
          // user mid-onboarding if the profiles row is missing or blocked by RLS.
          const name = profileRow?.name ?? '';
          const _diag = { profileRow: profileRow ?? null, name, err: profileErr?.message ?? null, event, uid: user.id.slice(0,8), ts: Date.now() };
          // Write to AsyncStorage so we can read it from the shell even before Metro connects
          import('@react-native-async-storage/async-storage').then(m => m.default.setItem('@ev_nav/auth_diag', JSON.stringify(_diag)));
          console.log('[AUTH] profileRow=', JSON.stringify(profileRow), 'resolved=', JSON.stringify(name), 'err=', profileErr?.message);
          Alert.alert('AUTH name check', `profileRow.name="${profileRow?.name ?? 'NULL'}"\nresolved name="${name}"\nerr=${profileErr?.message ?? 'none'}\n→ ${name ? 'WILL set profile' : 'early return (no profile set)'}`);
          // Incomplete sign-up: email verified but name/password not yet set
          if (!name) { set({ profileLoaded: true }); return; }

          const profile: UserProfile = {
            id:        user.id,
            name,
            email:     user.email!,
            createdAt: new Date().toISOString(),
          };
          console.log('[AUTH] ⚠️  SETTING PROFILE → main app', name);
          set({ profile, profileLoaded: true });

          const [vehicle, sessions] = await Promise.all([
            fetchVehicle(user.id),
            fetchChargingSessions(user.id),
          ]);
          if (vehicle)  set({ vehicle });
          if (sessions) set({ chargingSessions: sessions });
        } else {
          // Only clear profile on explicit sign-out, not on initial no-session state
          // if a manual setProfile has already run (e.g. right after signup)
          if (event === 'SIGNED_OUT') {
            set({ profile: null, vehicle: null, chargingSessions: [], profileLoaded: true });
          } else {
            set({ profileLoaded: true });
          }
        }
      } catch (e) {
        logger.error('onAuthStateChange handler', e);
        // Still mark as loaded so the app doesn't hang on splash screen
        set({ profileLoaded: true });
      }
    });
    _authUnsub = () => subscription.unsubscribe();
  },

  signOut: async () => {
    await supabaseSignOut();
    set({ profile: null, vehicle: null, chargingSessions: [] });
  },

  // ── Vehicle ─────────────────────────────────────────────────────────────────
  vehicle: null,
  batteryPct: 80,
  setVehicle: (vehicle) => {
    set({ vehicle });
    const { profile } = get();
    if (profile?.id) {
      saveVehicle(profile.id, vehicle).catch((e) => logger.error('saveVehicle', e));
    }
  },
  setBatteryPct: (batteryPct) => {
    set({ batteryPct });
    AsyncStorage.setItem(BATTERY_PCT_KEY, String(batteryPct)).catch(() => {});
  },
  loadBatteryPct: async () => {
    try {
      const stored = await AsyncStorage.getItem(BATTERY_PCT_KEY);
      if (stored !== null) {
        const pct = parseFloat(stored);
        if (!isNaN(pct)) set({ batteryPct: Math.min(100, Math.max(0, pct)) });
      }
    } catch { /* no-op */ }
  },

  // ── Location ─────────────────────────────────────────────────────────────────
  userLocation: null,
  setUserLocation: (userLocation) => set({ userLocation }),

  // ── Chargers ─────────────────────────────────────────────────────────────────
  nearbyChargers: [],
  selectedCharger: null,
  setNearbyChargers: (nearbyChargers) => set({ nearbyChargers }),
  setSelectedCharger: (selectedCharger) => set({ selectedCharger }),

  // ── Trip ─────────────────────────────────────────────────────────────────────
  activeTripPlan: null,
  setActiveTripPlan: (activeTripPlan) => set({ activeTripPlan }),

  // ── Sessions ─────────────────────────────────────────────────────────────────
  chargingSessions: [],

  addChargingSession: (session) => {
    set((state) => ({ chargingSessions: [session, ...state.chargingSessions] }));
    const { profile } = get();
    if (profile?.id) {
      saveChargingSession(profile.id, session).catch((e) => logger.error('saveChargingSession', e));
    }
  },

  loadChargingSessions: async () => {
    const { profile } = get();
    if (!profile?.id) return;
    try {
      const sessions = await fetchChargingSessions(profile.id);
      set({ chargingSessions: sessions });
    } catch (e) {
      logger.error('loadChargingSessions', e);
    }
  },

  // ── Tyre Shops ────────────────────────────────────────────────────────────────
  selectedTyreShop: null,
  setSelectedTyreShop: (selectedTyreShop) => set({ selectedTyreShop }),

  // ── Pending nav target ────────────────────────────────────────────────────────
  pendingNavTarget: null,
  setPendingNavTarget: (pendingNavTarget) => set({ pendingNavTarget }),

  // ── Theme ────────────────────────────────────────────────────────────────────
  themePref: 'light',
  setThemePref: (themePref) => {
    set({ themePref });
    AsyncStorage.setItem(THEME_PREF_KEY, themePref).catch(() => {});
  },
  loadThemePref: async () => {
    try {
      const stored = await AsyncStorage.getItem(THEME_PREF_KEY);
      if (stored === 'dark' || stored === 'light') set({ themePref: stored });
    } catch { /* no-op */ }
  },

  // ── Driver profile ────────────────────────────────────────────────────────────
  driverProfile: { ...DEFAULT_PROFILE },
  setDriverProfile: (driverProfile) => set({ driverProfile }),
  loadDriverProfileFromStorage: async () => {
    try {
      const p = await loadDriverProfile();
      set({ driverProfile: p });
    } catch (e) {
      logger.error('loadDriverProfile', e);
    }
  },

  // ── Navigation ────────────────────────────────────────────────────────────────
  isNavigating: false,
  routeGeometry: [],
  routeSteps: [],
  currentStepIndex: 0,
  setIsNavigating: (isNavigating) => set({ isNavigating }),
  setRouteGeometry: (routeGeometry) => set({ routeGeometry }),
  setRouteSteps: (routeSteps) => set({ routeSteps }),
  setCurrentStepIndex: (currentStepIndex) => set({ currentStepIndex }),
}));
