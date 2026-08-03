import { ConnectorType } from '../types';

export interface EVModelSpec {
  model: string;
  year: number;
  batteryKwh: number;
  rangeKm: number;
  maxChargeKw: number;
  connectors: ConnectorType[];
}

export interface EVBrand {
  make: string;
  color: string;
  models: EVModelSpec[];
}

export const MALAYSIAN_EVS: EVBrand[] = [
  {
    make: 'BYD', color: '#1565C0',
    models: [
      { model: 'Atto 3',    year: 2023, batteryKwh: 60.5,  rangeKm: 420, maxChargeKw: 100, connectors: ['CCS'] },
      { model: 'Seal',      year: 2023, batteryKwh: 82.6,  rangeKm: 570, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'Dolphin',   year: 2023, batteryKwh: 44.9,  rangeKm: 340, maxChargeKw: 60,  connectors: ['CCS'] },
      { model: 'M6',        year: 2024, batteryKwh: 71.8,  rangeKm: 530, maxChargeKw: 100, connectors: ['CCS'] },
      { model: 'Han',       year: 2023, batteryKwh: 85.4,  rangeKm: 600, maxChargeKw: 120, connectors: ['CCS'] },
      { model: 'Tang EV',   year: 2023, batteryKwh: 86.4,  rangeKm: 505, maxChargeKw: 110, connectors: ['CCS'] },
      { model: 'Sealion 7', year: 2024, batteryKwh: 82.6,  rangeKm: 570, maxChargeKw: 150, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Tesla', color: '#CC0000',
    models: [
      { model: 'Model 3 Standard Range', year: 2024, batteryKwh: 60,   rangeKm: 491, maxChargeKw: 170, connectors: ['CCS'] },
      { model: 'Model 3 Long Range',     year: 2024, batteryKwh: 82,   rangeKm: 629, maxChargeKw: 250, connectors: ['CCS'] },
      { model: 'Model Y Standard Range', year: 2024, batteryKwh: 60,   rangeKm: 455, maxChargeKw: 170, connectors: ['CCS'] },
      { model: 'Model Y Long Range',     year: 2024, batteryKwh: 82,   rangeKm: 533, maxChargeKw: 250, connectors: ['CCS'] },
      { model: 'Model S',                year: 2023, batteryKwh: 100,  rangeKm: 652, maxChargeKw: 250, connectors: ['CCS'] },
      { model: 'Model X',                year: 2023, batteryKwh: 100,  rangeKm: 580, maxChargeKw: 250, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Hyundai', color: '#002C5F',
    models: [
      { model: 'IONIQ 5 Standard Range', year: 2022, batteryKwh: 72.6, rangeKm: 451, maxChargeKw: 220, connectors: ['CCS'] },
      { model: 'IONIQ 5 Long Range',     year: 2022, batteryKwh: 77.4, rangeKm: 507, maxChargeKw: 220, connectors: ['CCS'] },
      { model: 'IONIQ 6',                year: 2023, batteryKwh: 77.4, rangeKm: 545, maxChargeKw: 220, connectors: ['CCS'] },
      { model: 'Kona Electric',          year: 2024, batteryKwh: 64.8, rangeKm: 454, maxChargeKw: 100, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Kia', color: '#05141F',
    models: [
      { model: 'EV6 Standard Range', year: 2022, batteryKwh: 77.4, rangeKm: 528, maxChargeKw: 220, connectors: ['CCS'] },
      { model: 'EV6 GT',             year: 2023, batteryKwh: 77.4, rangeKm: 424, maxChargeKw: 350, connectors: ['CCS'] },
      { model: 'EV9',                year: 2024, batteryKwh: 99.8, rangeKm: 563, maxChargeKw: 240, connectors: ['CCS'] },
      { model: 'Niro EV',            year: 2023, batteryKwh: 64.8, rangeKm: 460, maxChargeKw: 100, connectors: ['CCS'] },
    ],
  },
  {
    make: 'BMW', color: '#1C69D4',
    models: [
      { model: 'iX xDrive50',  year: 2022, batteryKwh: 111.5, rangeKm: 630, maxChargeKw: 200, connectors: ['CCS'] },
      { model: 'i4 eDrive40',  year: 2022, batteryKwh: 83.9,  rangeKm: 590, maxChargeKw: 200, connectors: ['CCS'] },
      { model: 'iX1 xDrive30e',year: 2023, batteryKwh: 64.7,  rangeKm: 440, maxChargeKw: 130, connectors: ['CCS'] },
      { model: 'i5 eDrive40',  year: 2024, batteryKwh: 84.4,  rangeKm: 582, maxChargeKw: 205, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Mercedes-Benz', color: '#333333',
    models: [
      { model: 'EQA 250',  year: 2022, batteryKwh: 66.5,  rangeKm: 426, maxChargeKw: 100, connectors: ['CCS'] },
      { model: 'EQB 350',  year: 2022, batteryKwh: 66.5,  rangeKm: 419, maxChargeKw: 100, connectors: ['CCS'] },
      { model: 'EQC 400',  year: 2021, batteryKwh: 80,    rangeKm: 437, maxChargeKw: 110, connectors: ['CCS'] },
      { model: 'EQE 350+', year: 2023, batteryKwh: 90.6,  rangeKm: 659, maxChargeKw: 170, connectors: ['CCS'] },
      { model: 'EQS 450+', year: 2022, batteryKwh: 107.8, rangeKm: 784, maxChargeKw: 200, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Volvo', color: '#003057',
    models: [
      { model: 'XC40 Recharge', year: 2022, batteryKwh: 82,  rangeKm: 530, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'C40 Recharge',  year: 2022, batteryKwh: 82,  rangeKm: 530, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'EX40',          year: 2024, batteryKwh: 82,  rangeKm: 530, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'EX90',          year: 2024, batteryKwh: 111, rangeKm: 600, maxChargeKw: 250, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Porsche', color: '#AE8753',
    models: [
      { model: 'Taycan',         year: 2021, batteryKwh: 93.4, rangeKm: 484, maxChargeKw: 270, connectors: ['CCS'] },
      { model: 'Taycan 4S',      year: 2021, batteryKwh: 93.4, rangeKm: 464, maxChargeKw: 270, connectors: ['CCS'] },
      { model: 'Taycan GTS',     year: 2022, batteryKwh: 93.4, rangeKm: 449, maxChargeKw: 270, connectors: ['CCS'] },
      { model: 'Macan Electric', year: 2024, batteryKwh: 100,  rangeKm: 613, maxChargeKw: 270, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Audi', color: '#BB0A30',
    models: [
      { model: 'Q8 e-tron',  year: 2023, batteryKwh: 114,  rangeKm: 600, maxChargeKw: 170, connectors: ['CCS'] },
      { model: 'Q4 e-tron',  year: 2023, batteryKwh: 82,   rangeKm: 520, maxChargeKw: 175, connectors: ['CCS'] },
      { model: 'e-tron GT',  year: 2022, batteryKwh: 93.4, rangeKm: 488, maxChargeKw: 270, connectors: ['CCS'] },
    ],
  },
  {
    make: 'MG', color: '#CC0000',
    models: [
      { model: 'MG4 Standard Range',  year: 2023, batteryKwh: 64,   rangeKm: 435, maxChargeKw: 140, connectors: ['CCS'] },
      { model: 'MG4 Extended Range',  year: 2023, batteryKwh: 77,   rangeKm: 520, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'ZS EV Standard',      year: 2022, batteryKwh: 50.3, rangeKm: 340, maxChargeKw: 87,  connectors: ['CCS'] },
      { model: 'ZS EV Long Range',    year: 2023, batteryKwh: 72.6, rangeKm: 460, maxChargeKw: 92,  connectors: ['CCS'] },
    ],
  },
  {
    make: 'Mini', color: '#1C1C1C',
    models: [
      { model: 'Cooper SE',       year: 2022, batteryKwh: 32.6, rangeKm: 270, maxChargeKw: 32,  connectors: ['CCS'] },
      { model: 'Countryman SE',   year: 2024, batteryKwh: 64.7, rangeKm: 440, maxChargeKw: 130, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Smart', color: '#00A0E3',
    models: [
      { model: '#1 Premium', year: 2023, batteryKwh: 66, rangeKm: 440, maxChargeKw: 150, connectors: ['CCS'] },
      { model: '#3',         year: 2024, batteryKwh: 66, rangeKm: 455, maxChargeKw: 150, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Ora', color: '#00B140',
    models: [
      { model: 'Good Cat Standard',  year: 2022, batteryKwh: 48, rangeKm: 400, maxChargeKw: 80, connectors: ['CCS'] },
      { model: 'Good Cat Extended',  year: 2022, batteryKwh: 63, rangeKm: 500, maxChargeKw: 80, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Zeekr', color: '#5856D6',
    models: [
      { model: 'X', year: 2024, batteryKwh: 66, rangeKm: 460, maxChargeKw: 150, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Neta', color: '#FF6600',
    models: [
      { model: 'V-II', year: 2023, batteryKwh: 40.7, rangeKm: 380, maxChargeKw: 60, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Deepal', color: '#1A56DB',
    models: [
      { model: 'S07', year: 2024, batteryKwh: 66, rangeKm: 510, maxChargeKw: 80, connectors: ['CCS'] },
    ],
  },
  {
    make: 'GAC Aion', color: '#00AEEF',
    models: [
      { model: 'Y Plus', year: 2024, batteryKwh: 70.8, rangeKm: 510, maxChargeKw: 80, connectors: ['CCS'] },
      { model: 'S Plus', year: 2024, batteryKwh: 70.8, rangeKm: 510, maxChargeKw: 80, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Chery', color: '#D62B2B',
    models: [
      { model: 'Omoda E5', year: 2024, batteryKwh: 61, rangeKm: 430, maxChargeKw: 80, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Proton', color: '#003DA6',
    models: [
      { model: 'eMas 7',       year: 2024, batteryKwh: 66.8, rangeKm: 480, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'eMas 5',       year: 2025, batteryKwh: 49,   rangeKm: 360, maxChargeKw: 80,  connectors: ['CCS'] },
    ],
  },
  {
    make: 'Volkswagen', color: '#151F6D',
    models: [
      { model: 'ID.4 Pro',     year: 2022, batteryKwh: 82,   rangeKm: 491, maxChargeKw: 135, connectors: ['CCS'] },
      { model: 'ID.3 Pro',     year: 2023, batteryKwh: 77,   rangeKm: 422, maxChargeKw: 135, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Honda', color: '#CC0000',
    models: [
      { model: 'e:Ny1',        year: 2024, batteryKwh: 68.8, rangeKm: 412, maxChargeKw: 100, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Toyota', color: '#EB0A1E',
    models: [
      { model: 'bZ4X',         year: 2023, batteryKwh: 71.4, rangeKm: 460, maxChargeKw: 150, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Lexus', color: '#1A1A1A',
    models: [
      { model: 'RZ 450e',      year: 2023, batteryKwh: 71.4, rangeKm: 440, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'UX 300e',      year: 2021, batteryKwh: 72.8, rangeKm: 450, maxChargeKw: 50,  connectors: ['CCS'] },
    ],
  },
  {
    make: 'Polestar', color: '#0A0A0A',
    models: [
      { model: 'Polestar 2',   year: 2021, batteryKwh: 82,   rangeKm: 474, maxChargeKw: 205, connectors: ['CCS'] },
      { model: 'Polestar 3',   year: 2024, batteryKwh: 111,  rangeKm: 610, maxChargeKw: 250, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Nissan', color: '#C3002F',
    models: [
      { model: 'Leaf e+',      year: 2019, batteryKwh: 62,   rangeKm: 385, maxChargeKw: 100, connectors: ['CHAdeMO'] },
      { model: 'Ariya',        year: 2023, batteryKwh: 91,   rangeKm: 517, maxChargeKw: 130, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Jaguar', color: '#006B54',
    models: [
      { model: 'I-PACE',       year: 2021, batteryKwh: 90,   rangeKm: 446, maxChargeKw: 100, connectors: ['CCS'] },
    ],
  },
];
