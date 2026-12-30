// Central app configuration. All magic numbers, API URLs, and tunable values live here.
// For multi-region support, override the PRICING/EMISSIONS sections per locale.
export const CONFIG = {
  API: {
    OCM_KEY:                   process.env.EXPO_PUBLIC_OCM_API_KEY ?? '',
    OCM_BASE:                  'https://api.openchargemap.io/v3',
    MAPBOX_TOKEN:              process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? '',
    GOOGLE_DIRECTIONS_KEY:     process.env.EXPO_PUBLIC_GOOGLE_DIRECTIONS_KEY ?? '',
    GOOGLE_DIRECTIONS_BASE:    'https://maps.googleapis.com/maps/api/directions/json',
    OVERPASS:                  'https://overpass-api.de/api/interpreter',
    // Tried in order when the primary is rate-limited (429) or down (502/503/504). All public, no key.
    OVERPASS_MIRRORS: [
      'https://overpass.openstreetmap.fr/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
    ],
  },

  SEARCH: {
    DEFAULT_RADIUS_KM:  400,   // covers all Peninsular Malaysia from KL centre
    CHARGER_MAX_RESULTS: 500,
    TYRE_SHOP_RADIUS_M:  10_000,
    LOCATION_MOVE_GUARD_M: 200, // skip re-fetch if user hasn't moved this far
  },

  MAP: {
    KL_FALLBACK: { latitude: 3.1390, longitude: 101.6869 },
    DEFAULT_DELTA: { latitudeDelta: 0.1, longitudeDelta: 0.1 },
  },

  TRIP: {
    RANGE_SAFETY_MARGIN:   0.9,  // plan stops at 90% of rated range
    TARGET_CHARGE_LEVEL:   0.8,  // charge to 80% at each stop
    DETOUR_MULTIPLIER:     1.3,  // straight-line → road distance estimate
  },

  NAVIGATION: {
    ADVANCE_THRESHOLD_M: 40,   // advance step when within this many metres
    WARN_THRESHOLD_M:    150,  // highlight maneuver icon below this distance
    URBAN_SPEED_KMH:     40,   // fallback speed for ETA estimation
  },

  BATTERY: {
    CRITICAL_PCT:    10,
    LOW_PCT:         20,
    DEGRADATION_PCT_PER_YEAR: 2,
    MIN_HEALTH_PCT:  80,
  },

  PRICING: {
    PETROL_RM_PER_LITRE:  2.05,  // RON95 (source: KPDNHEP)
    PETROL_L_PER_100KM:   8.0,   // average Malaysian ICE vehicle
  },

  EMISSIONS: {
    MY_GRID_CO2_KG_PER_KWH:    0.549, // source: Suruhanjaya Tenaga 2022
    PETROL_CO2_KG_PER_LITRE:   2.31,  // source: IPCC
    TREE_CO2_KG_PER_YEAR:      21,    // source: US Forest Service
    REGEN_FRACTION:            0.15,  // 15% of energy recovered via regen (source: NREL)
  },

  UI: {
    SEARCH_DEBOUNCE_MS:    500,
    SIDEBAR_WIDTH_RATIO:   0.72,
    SIDEBAR_MAX_WIDTH:     280,
  },
} as const;

/** Inputs for computeDrivingStats, shared by Profile and Analytics. */
export const EV_CONSTANTS = {
  petrolRmPerLitre:    CONFIG.PRICING.PETROL_RM_PER_LITRE,
  petrolLPer100Km:     CONFIG.PRICING.PETROL_L_PER_100KM,
  petrolCo2KgPerLitre: CONFIG.EMISSIONS.PETROL_CO2_KG_PER_LITRE,
  gridCo2KgPerKwh:     CONFIG.EMISSIONS.MY_GRID_CO2_KG_PER_KWH,
};
