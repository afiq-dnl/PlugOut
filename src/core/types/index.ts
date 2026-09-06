export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface EVCharger {
  id: string;
  name: string;
  coordinates: Coordinates;
  address: string;
  status: 'available' | 'occupied' | 'offline' | 'unknown';
  connectors: Connector[];
  operator?: string;
  network?: string;
  pricing?: string;
  rating?: number;
  totalReviews?: number;
  amenities?: string[];
  lastUpdated: string;
  source?: 'ocm' | 'google';
}

export interface Connector {
  id: string;
  type: ConnectorType;
  powerKw: number;
  status: 'available' | 'occupied' | 'offline';
  count: number;
}

export type ConnectorType =
  | 'CCS'
  | 'CHAdeMO'
  | 'Type2'
  | 'Type1'
  | 'Tesla'
  | 'GBT'
  | 'Other';

export interface EVVehicle {
  id: string;
  make: string;
  model: string;
  year: number;
  color?: string;
  batteryCapacityKwh: number;
  rangeKm: number;
  connectorTypes: ConnectorType[];
  efficiencyKwhPer100km: number;
  maxChargeRateKw: number;
  lastChargedAt?: string;   // ISO timestamp
  lastServicedAt?: string;  // ISO date string
  nextServiceKm?: number;
}

export interface TripStop {
  charger: EVCharger;
  arrivalBatteryPct: number;
  departureBatteryPct: number;
  chargeDurationMin: number;
  estimatedCost?: number;
}

export interface PlannedTrip {
  id: string;
  origin: Coordinates & { label: string };
  destination: Coordinates & { label: string };
  stops: TripStop[];
  totalDistanceKm: number;
  totalDurationMin: number;
  totalChargingMin: number;
  estimatedCost?: number;
}

// ─── Community Forum ──────────────────────────────────────────────────────────

export type ForumCategory =
  | 'range_anxiety'
  | 'hardware'
  | 'local_updates'
  | 'charging_tips'
  | 'general';

export interface ForumThread {
  id: string;
  title: string;
  content: string;
  category: ForumCategory;
  authorId: string;
  authorName: string;
  reputationTags: string[];
  vehicleTag?: string;
  upvotes: number;
  upvotedBy: string[];       // authorIds who upvoted
  replyCount: number;
  isPinned: boolean;
  isSeed: boolean;            // true = pre-seeded community content
  chargerId?: string;         // links thread to an OpenChargeMap charger
  chargerName?: string;
  createdAt: number;          // Unix ms
}

export interface ForumReply {
  id: string;
  threadId: string;
  content: string;
  authorId: string;
  authorName: string;
  reputationTags: string[];
  vehicleTag?: string;
  upvotes: number;
  upvotedBy: string[];
  /** When true this reply is a crowd-sourced charger operational status report */
  isStatusReport: boolean;
  statusValue?: 'operational' | 'degraded' | 'offline';
  verifiedBy: string[];       // authorIds who confirmed this status
  createdAt: number;
}

export interface TyreShop {
  id: string;
  name: string;
  coordinates: Coordinates;
  address: string;
  phone?: string;
  website?: string;
  openingHours?: string;
  /** Explicitly tagged in OSM as ev_specialist=yes or carries EV-rated tyre brands */
  isEvSpecialist: boolean;
  /** service_type tag from OSM */
  serviceTypes: string[];
  distanceKm?: number;
}

export interface EVWorkshop {
  id: string;
  name: string;
  coordinates: Coordinates;
  address: string;
  phone?: string;
  website?: string;
  openingHours?: string;
  isEvCertified: boolean;
  brand?: string;
  distanceKm?: number;
}

export interface ChargerReport {
  id: string;
  chargerId: string;
  type: 'broken' | 'occupied' | 'wrong_price' | 'wrong_location' | 'safety';
  description?: string;
  reportedAt: string;
  confirmed: number;
}

export interface ChargingSession {
  id: string;
  vehicleId?: string;
  chargerId: string;
  chargerName: string;
  startTime: string;
  endTime?: string;
  kwhAdded: number;
  cost?: number;
  connectorType: ConnectorType;
  /** km driven on this charge, entered by user — required for real efficiency calculations */
  distanceKm?: number;
}
