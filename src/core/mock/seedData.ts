import { EVVehicle, ChargingSession } from '../types';

export const MOCK_BATTERY_PCT = 78;

export const MOCK_VEHICLE: EVVehicle = {
  id: 'mock_vehicle_atto3',
  make: 'BYD',
  model: 'Atto 3',
  year: 2023,
  color: 'Ski White',
  batteryCapacityKwh: 60.48,
  rangeKm: 420,
  connectorTypes: ['CCS', 'Type2'],
  efficiencyKwhPer100km: 14.4,
  maxChargeRateKw: 88,
  lastChargedAt:  new Date(Date.now() - 2  * 86_400_000).toISOString(),
  lastServicedAt: new Date(Date.now() - 45 * 86_400_000).toISOString().split('T')[0],
  nextServiceKm: 55_000,
};

// 5 real Malaysian charging locations, spread over the last month
export const MOCK_SESSIONS: ChargingSession[] = [
  {
    id: 'mock_s1',
    chargerId: 'mock_c1',
    chargerName: 'ChargEV @ Sunway Pyramid B2',
    startTime: new Date(Date.now() - 2  * 86_400_000).toISOString(),
    endTime:   new Date(Date.now() - 2  * 86_400_000 + 45 * 60_000).toISOString(),
    kwhAdded: 28.4,
    cost: 25.56,
    connectorType: 'CCS',
    distanceKm: 190,
  },
  {
    id: 'mock_s2',
    chargerId: 'mock_c2',
    chargerName: 'GENTARI @ AEON Shah Alam',
    startTime: new Date(Date.now() - 7  * 86_400_000).toISOString(),
    endTime:   new Date(Date.now() - 7  * 86_400_000 + 35 * 60_000).toISOString(),
    kwhAdded: 22.1,
    cost: 19.89,
    connectorType: 'CCS',
    distanceKm: 145,
  },
  {
    id: 'mock_s3',
    chargerId: 'mock_c3',
    chargerName: 'TNB Recharger @ Putrajaya Presint 3',
    startTime: new Date(Date.now() - 14 * 86_400_000).toISOString(),
    endTime:   new Date(Date.now() - 14 * 86_400_000 + 55 * 60_000).toISOString(),
    kwhAdded: 35.2,
    cost: 31.68,
    connectorType: 'CCS',
    distanceKm: 230,
  },
  {
    id: 'mock_s4',
    chargerId: 'mock_c4',
    chargerName: 'IONIQ Charging @ KLCC',
    startTime: new Date(Date.now() - 21 * 86_400_000).toISOString(),
    endTime:   new Date(Date.now() - 21 * 86_400_000 + 30 * 60_000).toISOString(),
    kwhAdded: 18.6,
    cost: 16.74,
    connectorType: 'CCS',
    distanceKm: 120,
  },
  {
    id: 'mock_s5',
    chargerId: 'mock_c5',
    chargerName: 'ChargEV @ Mid Valley Megamall',
    startTime: new Date(Date.now() - 28 * 86_400_000).toISOString(),
    endTime:   new Date(Date.now() - 28 * 86_400_000 + 40 * 60_000).toISOString(),
    kwhAdded: 25.8,
    cost: 23.22,
    connectorType: 'CCS',
    distanceKm: 165,
  },
];
