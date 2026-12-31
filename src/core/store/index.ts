import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EVCharger, EVVehicle, PlannedTrip, ChargingSession, Coordinates, TyreShop } from '../types';
import { GeoResult } from '../services/geocodingService';
import { RouteStep } from '../services/routeService';
import { signOut as supabaseSignOut, deleteAccount as supabaseDeleteAccount } from '../services/authService';
import { supabase } from '../services/supabase';
import { fetchVehicle, fetchFleet, saveVehicle, deleteVehicle, addFleetVehicleInDB, removeFleetVehicleInDB, updateFleetVehicleInDB, saveChargingSession, fetchChargingSessions } from '../services/userService';
import { loadDriverProfile, DriverProfile, DEFAULT_PROFILE } from '../services/drivingTelemetry';
import { logger } from '../logger';
import { SAVED_KEY_PREFIX } from './saved';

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

const BATTERY_PCT_KEY      = '@plugout/battery_pct';
const VEHICLE_BATTERIES_KEY = '@plugout/vehicle_batteries';
const THEME_PREF_KEY        = '@plugout/theme_pref';
const VEHICLE_KEY           = '@plugout/vehicle';
const FLEET_KEY             = '@plugout/fleet';
const SESSIONS_KEY_PREFIX   = '@plugout_sessions_v1';

function sessionsKey(vehicleId?: string) {
  return vehicleId ? `${SESSIONS_KEY_PREFIX}_${vehicleId}` : SESSIONS_KEY_PREFIX;
}

function saveFleetLocally(fleet: EVVehicle[]) {
  AsyncStorage.setItem(FLEET_KEY, JSON.stringify(fleet)).catch(() => {});
}

function cacheSessionsLocally(sessions: ChargingSession[], vehicleId?: string) {
  AsyncStorage.setItem(sessionsKey(vehicleId), JSON.stringify(sessions)).catch(() => {});
}

export interface UserProfile {
  id?: string;   // Supabase user id
  name: string;
  email: string;
  createdAt: string;
}

interface PlugOutState {
  // Auth / profile
  profile: UserProfile | null;
  profileLoaded: boolean;
  onboardingActive: boolean;
  termsAcceptedAt: string | null;
  setProfile: (p: UserProfile | null) => void;
  setTermsAccepted: (at: string) => void;
  loadProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  clearLocalData: () => Promise<void>;

  // Vehicle
  vehicle: EVVehicle | null;
  fleet: EVVehicle[];
  batteryPct: number;
  vehicleBatteries: Record<string, number>;
  setVehicle: (v: EVVehicle) => void;
  addFleetVehicle: (v: EVVehicle, battPct: number) => void;
  removeFleetVehicle: (id: string) => void;
  updateFleetVehicle: (id: string, v: EVVehicle) => void;
  setBatteryPct: (pct: number) => void;
  setVehicleBattery: (key: string, pct: number) => void;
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

  // Pending charger destination (set alongside pendingNavTarget when a charger card is tapped)
  pendingNavCharger: EVCharger | null;
  setPendingNavCharger: (charger: EVCharger | null) => void;

  // Signals NavigationScreen to focus the destination search input
  pendingNavFocus: boolean;
  setPendingNavFocus: (v: boolean) => void;

  // Active charging session (set when user taps "Start Charging" in Navigation tab)
  activeChargerSession: { chargerId: string; chargerName: string; startTime: string } | null;
  startChargerSession: (chargerId: string, chargerName: string) => void;
  endChargerSession: () => void;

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

export const useStore = create<PlugOutState>((set, get) => ({
  // ── Auth ────────────────────────────────────────────────────────────────────
  profile: null,
  profileLoaded: false,
  onboardingActive: false,
  termsAcceptedAt: null,

  setTermsAccepted: (at) => set({ termsAcceptedAt: at }),

  setProfile: (profile) => {
    set({ profile });
    if (profile?.id) {
      fetchVehicle(profile.id)
        .then(async (v) => {
          if (v) { set({ vehicle: v }); return; }
          // Supabase returned nothing — try local backup
          try {
            const raw = await AsyncStorage.getItem(VEHICLE_KEY);
            if (raw) {
              const local = JSON.parse(raw) as EVVehicle;
              set({ vehicle: local });
              saveVehicle(profile.id!, local).catch(() => {});
            }
          } catch {}
        })
        .catch((e) => logger.error('fetchVehicle on login', e));
      fetchFleet(profile.id)
        .then(async (fleet) => {
          if (fleet !== null && fleet.length > 0) { saveFleetLocally(fleet); set({ fleet }); return; }
          // Supabase returned null or empty — try local backup
          try {
            const raw = await AsyncStorage.getItem(FLEET_KEY);
            if (raw) {
              const local = JSON.parse(raw) as EVVehicle[];
              if (local.length) set({ fleet: local });
            }
          } catch {}
        })
        .catch((e) => logger.error('fetchFleet on login', e));
      fetchChargingSessions(profile.id)
        .then(async (sessions) => {
          set({ chargingSessions: sessions });
          cacheSessionsLocally(sessions);
        })
        .catch(async (e) => {
          logger.error('fetchSessions on login', e);
          try {
            const raw = await AsyncStorage.getItem(sessionsKey());
            if (raw) {
              const local = JSON.parse(raw) as ChargingSession[];
              if (local.length) set({ chargingSessions: local });
            }
          } catch {}
        });
    }
  },

  loadProfile: async () => {
    // Tear down any previous subscription before registering a new one.
    // Without this, Metro hot-reload accumulates stale listeners that still
    // fire with old (unfixed) closure code even after the module is updated.
    if (_authUnsub) { _authUnsub(); _authUnsub = null; }
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      // Don't auto-login while the sign-up questionnaire is in progress —
      // the screen will call setProfile explicitly once onboarding finishes.
      if (_onboardingActive) { set({ profileLoaded: true }); return; }

      // TOKEN_REFRESHED fires every ~hour and is not a login event.
      // Re-fetching data here would overwrite the user's in-memory active
      // vehicle selection with whatever is currently in the DB.
      if (event === 'TOKEN_REFRESHED') return;

      try {
        if (session?.user) {
          const user = session.user;
          const { data: profileRow, error: profileErr } = await supabase
            .from('profiles')
            .select('name, terms_accepted_at')
            .eq('id', user.id)
            .single();

          // Use ONLY profiles.name — never fall back to user_metadata.name.
          // user_metadata.name is set by completeSignUp (updateUser) BEFORE the
          // questionnaire runs, so using it as a fallback would auto-login the
          // user mid-onboarding if the profiles row is missing or blocked by RLS.
          const name = profileRow?.name ?? '';
          // Incomplete sign-up: email verified but name/password not yet set
          if (!name) { set({ profileLoaded: true }); return; }

          const profile: UserProfile = {
            id:        user.id,
            name,
            email:     user.email!,
            createdAt: user.created_at ?? new Date().toISOString(),
          };
          set({ profile, profileLoaded: true, termsAcceptedAt: profileRow?.terms_accepted_at ?? null });

          const [vehicle, fleet, sessions] = await Promise.all([
            fetchVehicle(user.id),
            fetchFleet(user.id),
            fetchChargingSessions(user.id),
          ]);
          if (vehicle) {
            set({ vehicle });
          } else {
            // Supabase returned nothing — try local backup
            try {
              const raw = await AsyncStorage.getItem(VEHICLE_KEY);
              if (raw) {
                const local = JSON.parse(raw) as EVVehicle;
                set({ vehicle: local });
                saveVehicle(user.id, local).catch(() => {});
              }
            } catch {}
          }
          if (fleet !== null && fleet.length > 0) {
            saveFleetLocally(fleet);
            set({ fleet });
          } else {
            // Supabase returned null or empty — try local backup
            try {
              const raw = await AsyncStorage.getItem(FLEET_KEY);
              if (raw) {
                const local = JSON.parse(raw) as EVVehicle[];
                if (local.length) set({ fleet: local });
              }
            } catch {}
          }
          if (sessions) set({ chargingSessions: sessions });
        } else {
          // Only clear profile on explicit sign-out, not on initial no-session state
          // if a manual setProfile has already run (e.g. right after signup)
          if (event === 'SIGNED_OUT') {
            set({ profile: null, vehicle: null, fleet: [], chargingSessions: [], profileLoaded: true, termsAcceptedAt: null });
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
    set({ profile: null, vehicle: null, fleet: [], chargingSessions: [], themePref: 'dark', termsAcceptedAt: null, batteryPct: 80, vehicleBatteries: {} });
    AsyncStorage.getAllKeys().then(allKeys => {
      const sessionKeys = allKeys.filter(k => k.startsWith(SESSIONS_KEY_PREFIX));
      const keysToRemove = [VEHICLE_KEY, FLEET_KEY, THEME_PREF_KEY, BATTERY_PCT_KEY, VEHICLE_BATTERIES_KEY, ...sessionKeys];
      AsyncStorage.multiRemove(keysToRemove).catch(() => {});
    }).catch(() => {});
  },

  deleteAccount: async () => {
    await supabaseDeleteAccount();
    set({ profile: null, vehicle: null, fleet: [], chargingSessions: [], profileLoaded: true, themePref: 'dark', termsAcceptedAt: null, batteryPct: 80, vehicleBatteries: {} });
    AsyncStorage.getAllKeys().then(allKeys => {
      const sessionKeys = allKeys.filter(k => k.startsWith(SESSIONS_KEY_PREFIX) || k.startsWith(SAVED_KEY_PREFIX));
      const keysToRemove = [VEHICLE_KEY, FLEET_KEY, THEME_PREF_KEY, BATTERY_PCT_KEY, VEHICLE_BATTERIES_KEY, ...sessionKeys];
      AsyncStorage.multiRemove(keysToRemove).catch(() => {});
    }).catch(() => {});
  },

  clearLocalData: async () => {
    const allKeys = await AsyncStorage.getAllKeys();
    const sessionKeys = allKeys.filter(k => k.startsWith(SESSIONS_KEY_PREFIX));
    const keysToRemove = [
      'ev_recent_destinations',
      BATTERY_PCT_KEY,
      VEHICLE_BATTERIES_KEY,
      THEME_PREF_KEY,
      VEHICLE_KEY,
      FLEET_KEY,
      '@plugout/driver_profile_v1',
      '@plugout_profile',
      ...sessionKeys,
    ];
    await AsyncStorage.multiRemove(keysToRemove);
    set({ batteryPct: 80, vehicleBatteries: {}, themePref: 'dark' });
  },

  // ── Vehicle ─────────────────────────────────────────────────────────────────
  vehicle: null,
  fleet: [],
  batteryPct: 80,
  vehicleBatteries: {},
  updateFleetVehicle: (id, vehicle) => {
    set(state => {
      const updatedFleet = state.fleet.map(v => v.id === id ? { ...vehicle, id } : v);
      const updatedVehicle = state.vehicle?.id === id ? { ...vehicle, id } : state.vehicle;
      saveFleetLocally(updatedFleet);
      if (state.vehicle?.id === id) {
        AsyncStorage.setItem(VEHICLE_KEY, JSON.stringify({ ...vehicle, id })).catch(() => {});
      }
      return { fleet: updatedFleet, vehicle: updatedVehicle };
    });
    updateFleetVehicleInDB(id, vehicle).catch(e => logger.error('updateFleetVehicle', e));
    const { profile } = get();
    if (profile?.id) {
      const updated = get().vehicle;
      if (updated?.id === id) saveVehicle(profile.id, updated).catch(() => {});
    }
  },
  addFleetVehicle: (vehicle, battPct) => {
    set(state => {
      const key = `${vehicle.make}:${vehicle.model}`;
      const updatedBatteries = { ...state.vehicleBatteries, [key]: battPct };
      const updatedFleet = [...state.fleet, vehicle];
      AsyncStorage.setItem(VEHICLE_BATTERIES_KEY, JSON.stringify(updatedBatteries)).catch(() => {});
      saveFleetLocally(updatedFleet);
      // Auto-set as active vehicle if none exists yet
      const updatedVehicle = state.vehicle ?? vehicle;
      if (!state.vehicle) {
        AsyncStorage.setItem(VEHICLE_KEY, JSON.stringify(vehicle)).catch(() => {});
      }
      return { fleet: updatedFleet, vehicleBatteries: updatedBatteries, vehicle: updatedVehicle };
    });
    const { profile } = get();
    if (profile?.id) {
      addFleetVehicleInDB(profile.id, vehicle).catch(e => logger.error('addFleetVehicle', e));
      if (!get().vehicle || get().vehicle?.id === vehicle.id) {
        saveVehicle(profile.id, vehicle).catch(() => {});
      }
    }
  },
  removeFleetVehicle: (id) => {
    const wasActive = get().vehicle?.id === id;
    set(state => {
      const updated = state.fleet.filter(v => v.id !== id);
      saveFleetLocally(updated);
      // Removing a vehicle that isn't the active one must not change the active vehicle
      if (!wasActive) return { fleet: updated };
      const next = updated.length > 0 ? updated[0] : null;
      const key = next ? `${next.make}:${next.model}` : '';
      const pct = state.vehicleBatteries[key] ?? 80;
      if (next) AsyncStorage.setItem(VEHICLE_KEY, JSON.stringify(next)).catch(() => {});
      else AsyncStorage.removeItem(VEHICLE_KEY).catch(() => {});
      // Sessions belong to the previous active vehicle — clear them so they aren't shown
      // (or merged as "pending local") under the newly active vehicle; reloaded below.
      return { fleet: updated, vehicle: next, batteryPct: pct, chargingSessions: [] };
    });
    removeFleetVehicleInDB(id).catch(e => logger.error('removeFleetVehicle', e));
    if (!wasActive) return;
    const { profile, vehicle } = get();
    if (!profile?.id) return;
    if (vehicle) {
      saveVehicle(profile.id, vehicle).catch(() => {});
      // Same as setVehicle: reload sessions scoped to the newly active vehicle
      get().loadChargingSessions();
    } else {
      // Last vehicle removed — clear the stored active vehicle too, otherwise the
      // stale row would bring a "ghost" vehicle back on the next login.
      deleteVehicle(profile.id).catch((e) => logger.error('deleteVehicle', e));
    }
  },
  setVehicle: (vehicle) => {
    // Sync batteryPct to the selected vehicle's stored level when switching
    const { vehicleBatteries, batteryPct, vehicle: before } = get();
    const key = `${vehicle.make}:${vehicle.model}`;
    // A car whose level was never set starts at the default, not at the other car's level.
    const pct = vehicleBatteries[key] ?? (before && before.id !== vehicle.id ? 80 : batteryPct);
    set({ vehicle, batteryPct: pct, chargingSessions: [] });
    // Local backup — survives Supabase failures across relaunches
    AsyncStorage.setItem(VEHICLE_KEY, JSON.stringify(vehicle)).catch(() => {});
    const { profile } = get();
    if (profile?.id) {
      saveVehicle(profile.id, vehicle).catch((e) => logger.error('saveVehicle', e));
      // Reload sessions scoped to the newly selected vehicle
      get().loadChargingSessions();
    }
  },
  setBatteryPct: (batteryPct) => {
    set({ batteryPct });
    AsyncStorage.setItem(BATTERY_PCT_KEY, String(batteryPct)).catch(() => {});
  },
  setVehicleBattery: (key, pct) => {
    set(state => {
      const updated = { ...state.vehicleBatteries, [key]: pct };
      AsyncStorage.setItem(VEHICLE_BATTERIES_KEY, JSON.stringify(updated)).catch(() => {});
      return { vehicleBatteries: updated };
    });
  },
  loadBatteryPct: async () => {
    try {
      const [stored, storedMap] = await Promise.all([
        AsyncStorage.getItem(BATTERY_PCT_KEY),
        AsyncStorage.getItem(VEHICLE_BATTERIES_KEY),
      ]);
      if (stored !== null) {
        const pct = parseFloat(stored);
        if (!isNaN(pct)) set({ batteryPct: Math.min(100, Math.max(0, pct)) });
      }
      if (storedMap !== null) {
        try { set({ vehicleBatteries: JSON.parse(storedMap) }); } catch { /* no-op */ }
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
    const vehicleId = get().vehicle?.id;
    const sessionWithVehicle = { ...session, vehicleId: session.vehicleId ?? vehicleId };
    set((state) => {
      const updated = [sessionWithVehicle, ...state.chargingSessions];
      cacheSessionsLocally(updated, vehicleId);
      return { chargingSessions: updated };
    });
    const { profile } = get();
    if (profile?.id) {
      saveChargingSession(profile.id, sessionWithVehicle).catch((e) => {
        logger.error('saveChargingSession', e);
      });
    }
  },

  loadChargingSessions: async () => {
    const { profile, vehicle } = get();
    if (!profile?.id) return;
    const vehicleId = vehicle?.id;
    try {
      const sessions = await fetchChargingSessions(profile.id, vehicleId);
      // Discard result if the active vehicle changed while we were fetching
      if (get().vehicle?.id !== vehicleId) return;
      // Preserve locally-added sessions that haven't been confirmed by DB yet
      const current = get().chargingSessions;
      const dbIds = new Set(sessions.map(s => s.id));
      const pendingLocal = current.filter(s => !dbIds.has(s.id));
      const merged = pendingLocal.length > 0 ? [...pendingLocal, ...sessions] : sessions;
      set({ chargingSessions: merged });
      cacheSessionsLocally(merged, vehicleId);
    } catch (e) {
      logger.error('loadChargingSessions', e);
      try {
        const raw = await AsyncStorage.getItem(sessionsKey(vehicleId));
        if (raw) {
          const local = JSON.parse(raw) as ChargingSession[];
          if (local.length) set({ chargingSessions: local });
        }
      } catch {}
    }
  },

  // ── Tyre Shops ────────────────────────────────────────────────────────────────
  selectedTyreShop: null,
  setSelectedTyreShop: (selectedTyreShop) => set({ selectedTyreShop }),

  // ── Pending nav target ────────────────────────────────────────────────────────
  pendingNavTarget: null,
  setPendingNavTarget: (pendingNavTarget) => set({ pendingNavTarget }),

  pendingNavCharger: null,
  setPendingNavCharger: (pendingNavCharger) => set({ pendingNavCharger }),

  pendingNavFocus: false,
  setPendingNavFocus: (pendingNavFocus) => set({ pendingNavFocus }),

  activeChargerSession: null,
  startChargerSession: (chargerId, chargerName) =>
    set({ activeChargerSession: { chargerId, chargerName, startTime: new Date().toISOString() } }),
  endChargerSession: () => set({ activeChargerSession: null }),

  // ── Theme ────────────────────────────────────────────────────────────────────
  themePref: 'dark',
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
