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
  logoUrl?: string;
  models: EVModelSpec[];
}

export const MALAYSIAN_EVS: EVBrand[] = [
  {
    make: 'BYD', color: '#1565C0',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e2/BYD_Auto_2022_logo.svg/120px-BYD_Auto_2022_logo.svg.png',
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
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/Tesla_T_symbol.svg/120px-Tesla_T_symbol.svg.png',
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
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/44/Hyundai_Motor_Company_logo.svg/120px-Hyundai_Motor_Company_logo.svg.png',
    models: [
      { model: 'IONIQ 5 Standard Range', year: 2022, batteryKwh: 72.6, rangeKm: 451, maxChargeKw: 220, connectors: ['CCS'] },
      { model: 'IONIQ 5 Long Range',     year: 2022, batteryKwh: 77.4, rangeKm: 507, maxChargeKw: 220, connectors: ['CCS'] },
      { model: 'IONIQ 6',                year: 2023, batteryKwh: 77.4, rangeKm: 545, maxChargeKw: 220, connectors: ['CCS'] },
      { model: 'Kona Electric',          year: 2024, batteryKwh: 64.8, rangeKm: 454, maxChargeKw: 100, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Kia', color: '#05141F',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/KIA_logo.svg/120px-KIA_logo.svg.png',
    models: [
      { model: 'EV6 Standard Range', year: 2022, batteryKwh: 77.4, rangeKm: 528, maxChargeKw: 220, connectors: ['CCS'] },
      { model: 'EV6 GT',             year: 2023, batteryKwh: 77.4, rangeKm: 424, maxChargeKw: 350, connectors: ['CCS'] },
      { model: 'EV9',                year: 2024, batteryKwh: 99.8, rangeKm: 563, maxChargeKw: 240, connectors: ['CCS'] },
      { model: 'Niro EV',            year: 2023, batteryKwh: 64.8, rangeKm: 460, maxChargeKw: 100, connectors: ['CCS'] },
    ],
  },
  {
    make: 'BMW', color: '#1C69D4',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/44/BMW.svg/120px-BMW.svg.png',
    models: [
      { model: 'iX xDrive50',  year: 2022, batteryKwh: 111.5, rangeKm: 630, maxChargeKw: 200, connectors: ['CCS'] },
      { model: 'i4 eDrive40',  year: 2022, batteryKwh: 83.9,  rangeKm: 590, maxChargeKw: 200, connectors: ['CCS'] },
      { model: 'iX1 xDrive30e',year: 2023, batteryKwh: 64.7,  rangeKm: 440, maxChargeKw: 130, connectors: ['CCS'] },
      { model: 'i5 eDrive40',  year: 2024, batteryKwh: 84.4,  rangeKm: 582, maxChargeKw: 205, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Mercedes-Benz', color: '#333333',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Mercedes-Benz_Star_2022.svg/120px-Mercedes-Benz_Star_2022.svg.png',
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
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/54/Volvo_logo.svg/120px-Volvo_logo.svg.png',
    models: [
      { model: 'XC40 Recharge', year: 2022, batteryKwh: 82,  rangeKm: 530, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'C40 Recharge',  year: 2022, batteryKwh: 82,  rangeKm: 530, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'EX40',          year: 2024, batteryKwh: 82,  rangeKm: 530, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'EX90',          year: 2024, batteryKwh: 111, rangeKm: 600, maxChargeKw: 250, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Porsche', color: '#AE8753',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/thumb/c/c2/Porsche_Logo_2024.png/120px-Porsche_Logo_2024.png',
    models: [
      { model: 'Taycan',         year: 2021, batteryKwh: 93.4, rangeKm: 484, maxChargeKw: 270, connectors: ['CCS'] },
      { model: 'Taycan 4S',      year: 2021, batteryKwh: 93.4, rangeKm: 464, maxChargeKw: 270, connectors: ['CCS'] },
      { model: 'Taycan GTS',     year: 2022, batteryKwh: 93.4, rangeKm: 449, maxChargeKw: 270, connectors: ['CCS'] },
      { model: 'Macan Electric', year: 2024, batteryKwh: 100,  rangeKm: 613, maxChargeKw: 270, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Audi', color: '#BB0A30',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/92/Audi-Logo_2016.svg/120px-Audi-Logo_2016.svg.png',
    models: [
      { model: 'Q8 e-tron',  year: 2023, batteryKwh: 114,  rangeKm: 600, maxChargeKw: 170, connectors: ['CCS'] },
      { model: 'Q4 e-tron',  year: 2023, batteryKwh: 82,   rangeKm: 520, maxChargeKw: 175, connectors: ['CCS'] },
      { model: 'e-tron GT',  year: 2022, batteryKwh: 93.4, rangeKm: 488, maxChargeKw: 270, connectors: ['CCS'] },
    ],
  },
  {
    make: 'MG', color: '#CC0000',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c8/MG_Motor_2021_logo.svg/120px-MG_Motor_2021_logo.svg.png',
    models: [
      { model: 'MG4 Standard Range',  year: 2023, batteryKwh: 64,   rangeKm: 435, maxChargeKw: 140, connectors: ['CCS'] },
      { model: 'MG4 Extended Range',  year: 2023, batteryKwh: 77,   rangeKm: 520, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'ZS EV Standard',      year: 2022, batteryKwh: 50.3, rangeKm: 340, maxChargeKw: 87,  connectors: ['CCS'] },
      { model: 'ZS EV Long Range',    year: 2023, batteryKwh: 72.6, rangeKm: 460, maxChargeKw: 92,  connectors: ['CCS'] },
    ],
  },
  {
    make: 'Mini', color: '#1C1C1C',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/MINI_logo.svg/120px-MINI_logo.svg.png',
    models: [
      { model: 'Cooper SE',       year: 2022, batteryKwh: 32.6, rangeKm: 270, maxChargeKw: 32,  connectors: ['CCS'] },
      { model: 'Countryman SE',   year: 2024, batteryKwh: 64.7, rangeKm: 440, maxChargeKw: 130, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Smart', color: '#00A0E3',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/79/Smart_2022.svg/120px-Smart_2022.svg.png',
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
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/Zeekr_logo.svg/120px-Zeekr_logo.svg.png',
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
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c0/Deepal_global_logo.svg/120px-Deepal_global_logo.svg.png',
    models: [
      { model: 'S07', year: 2024, batteryKwh: 66, rangeKm: 510, maxChargeKw: 80, connectors: ['CCS'] },
    ],
  },
  {
    make: 'GAC Aion', color: '#00AEEF',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/AION_Auto_UK_simple_logo.svg/120px-AION_Auto_UK_simple_logo.svg.png',
    models: [
      { model: 'Y Plus', year: 2024, batteryKwh: 70.8, rangeKm: 510, maxChargeKw: 80, connectors: ['CCS'] },
      { model: 'S Plus', year: 2024, batteryKwh: 70.8, rangeKm: 510, maxChargeKw: 80, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Chery', color: '#D62B2B',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b6/Chery_logo.svg/120px-Chery_logo.svg.png',
    models: [
      { model: 'Omoda E5', year: 2024, batteryKwh: 61, rangeKm: 430, maxChargeKw: 80, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Proton', color: '#003DA6',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/en/thumb/c/c2/PROTON_Holdings_logo_%282019%E2%80%93present%29.svg/120px-PROTON_Holdings_logo_%282019%E2%80%93present%29.svg.png',
    models: [
      { model: 'eMas 7',       year: 2024, batteryKwh: 66.8, rangeKm: 480, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'eMas 5',       year: 2025, batteryKwh: 49,   rangeKm: 360, maxChargeKw: 80,  connectors: ['CCS'] },
    ],
  },
  {
    make: 'Volkswagen', color: '#151F6D',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Volkswagen_logo_2019.svg/120px-Volkswagen_logo_2019.svg.png',
    models: [
      { model: 'ID.4 Pro',     year: 2022, batteryKwh: 82,   rangeKm: 491, maxChargeKw: 135, connectors: ['CCS'] },
      { model: 'ID.3 Pro',     year: 2023, batteryKwh: 77,   rangeKm: 422, maxChargeKw: 135, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Honda', color: '#CC0000',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/38/Honda.svg/120px-Honda.svg.png',
    models: [
      { model: 'e:Ny1',        year: 2024, batteryKwh: 68.8, rangeKm: 412, maxChargeKw: 100, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Toyota', color: '#EB0A1E',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9d/Toyota_carlogo.svg/120px-Toyota_carlogo.svg.png',
    models: [
      { model: 'bZ4X',         year: 2023, batteryKwh: 71.4, rangeKm: 460, maxChargeKw: 150, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Lexus', color: '#1A1A1A',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Lexus.svg/120px-Lexus.svg.png',
    models: [
      { model: 'RZ 450e',      year: 2023, batteryKwh: 71.4, rangeKm: 440, maxChargeKw: 150, connectors: ['CCS'] },
      { model: 'UX 300e',      year: 2021, batteryKwh: 72.8, rangeKm: 450, maxChargeKw: 50,  connectors: ['CCS'] },
    ],
  },
  {
    make: 'Polestar', color: '#0A0A0A',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/Polestar_Logo.svg/120px-Polestar_Logo.svg.png',
    models: [
      { model: 'Polestar 2',   year: 2021, batteryKwh: 82,   rangeKm: 474, maxChargeKw: 205, connectors: ['CCS'] },
      { model: 'Polestar 3',   year: 2024, batteryKwh: 111,  rangeKm: 610, maxChargeKw: 250, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Nissan', color: '#C3002F',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/Nissan_2020_logo.svg/120px-Nissan_2020_logo.svg.png',
    models: [
      { model: 'Leaf e+',      year: 2019, batteryKwh: 62,   rangeKm: 385, maxChargeKw: 100, connectors: ['CHAdeMO'] },
      { model: 'Ariya',        year: 2023, batteryKwh: 91,   rangeKm: 517, maxChargeKw: 130, connectors: ['CCS'] },
    ],
  },
  {
    make: 'Jaguar', color: '#006B54',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f9/Jaguar-cars-logo-svgrepo-com.svg/120px-Jaguar-cars-logo-svgrepo-com.svg.png',
    models: [
      { model: 'I-PACE',       year: 2021, batteryKwh: 90,   rangeKm: 446, maxChargeKw: 100, connectors: ['CCS'] },
    ],
  },
];
