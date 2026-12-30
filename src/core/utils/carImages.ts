const CAR_IMAGES: Record<string, string> = {
  // Clean press/auto-show shots — no license plates
  'tesla':         'https://upload.wikimedia.org/wikipedia/commons/3/3c/Tesla_Model_3_Highland_Dual_Motor_Pearl_White_Multi-Coat_%282%29.jpg',
  'byd':           'https://upload.wikimedia.org/wikipedia/commons/3/32/BYD_Seal_at_the_Auto_Show_%28front%29.jpg',
  'hyundai':       'https://upload.wikimedia.org/wikipedia/commons/8/85/Hyundai_Ioniq_5_AWD_Techniq-Paket_%E2%80%93_f_31122024.jpg',
  'kia':           'https://upload.wikimedia.org/wikipedia/commons/d/d9/2021_Kia_EV6_GT-Line_S.jpg',
  'bmw':           'https://upload.wikimedia.org/wikipedia/commons/b/b2/BMW_iX_IAA_2021_1X7A0204.jpg',
  'mercedes-benz': 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Mercedes-Benz_V297_Classic-Days_2022_DSC_0016.jpg',
  'volvo':         'https://upload.wikimedia.org/wikipedia/commons/e/eb/Volvo_EX30_IMG_8923.jpg',
  'porsche':       'https://upload.wikimedia.org/wikipedia/commons/d/dc/2020_Porsche_Taycan_4S_79kWh_Front.jpg',
  'audi':          'https://upload.wikimedia.org/wikipedia/commons/d/d5/Audi_e-tron_GT_IMG_5689.jpg',
  'mg':            'https://upload.wikimedia.org/wikipedia/commons/1/12/MG4_Electric_%E2%80%93_f_21042025.jpg',
  'mini':          'https://upload.wikimedia.org/wikipedia/commons/4/45/Mini_Hatch_%28F56%29_Electric_Pacesetter_IAA_2021_1X7A0049.jpg',
  'smart':         'https://upload.wikimedia.org/wikipedia/commons/4/4b/Smart_%E2%99%AF1_Pro_%E2%80%93_f_11102025.jpg',
  'zeekr':         'https://upload.wikimedia.org/wikipedia/commons/3/34/2023_Zeekr_X_%28front%29.jpg',
  'deepal':        'https://upload.wikimedia.org/wikipedia/commons/c/c8/Deepal_S7_BEV_at_Auto_Guangzhou_2023_20231126.jpg',
  'gac aion':      'https://upload.wikimedia.org/wikipedia/commons/6/6c/2021_GAC_Aion_Y_%28front%29.jpg',
  'chery':         'https://upload.wikimedia.org/wikipedia/commons/6/68/2025_Chery_Omoda_E5_front.jpg',
  'proton':        'https://upload.wikimedia.org/wikipedia/commons/e/e6/KLIMS_2024_Proton_eMas_7_EV_1.jpg',
  'volkswagen':    'https://upload.wikimedia.org/wikipedia/commons/8/8b/2021_SAIC-Volkswagen_ID.4_Crozz_%28front%29.jpg',
  'honda':         'https://upload.wikimedia.org/wikipedia/commons/4/4d/Honda_e-Ny1_IAA_2023_1X7A0562.jpg',
  'toyota':        'https://upload.wikimedia.org/wikipedia/commons/e/ea/Toyota_bZ4X_Automesse_Ludwigsburg_2022_1X7A5895.jpg',
  'lexus':         'https://upload.wikimedia.org/wikipedia/commons/8/81/Lexus_RZ_300e_%28XEBM10%29_IMG_6622.jpg',
  'polestar':      'https://upload.wikimedia.org/wikipedia/commons/c/ca/Polestar_2_%E2%80%93_f_02042021.jpg',
  'nissan':        'https://upload.wikimedia.org/wikipedia/commons/6/64/2023_Nissan_Ariya_Advance_Front.jpg',
  'jaguar':        'https://upload.wikimedia.org/wikipedia/commons/3/37/2018_Jaguar_I-Pace_EV400_AWD_Front.jpg',
};

// There is one photo per brand. This says which model it shows, so no one sees someone else's car.
const PICTURED: Record<string, RegExp> = {
  'tesla': /^model 3/i, 'byd': /^seal$/i, 'hyundai': /^ioniq 5/i, 'kia': /^ev6/i, 'bmw': /^ix xdrive/i,
  'mercedes-benz': /^eqs/i, 'volvo': /^ex30/i, 'porsche': /^taycan/i, 'audi': /^e-tron gt/i, 'mg': /^mg4/i,
  'mini': /^cooper se/i, 'smart': /^#1/, 'zeekr': /^x$/i, 'deepal': /^s0?7/i, 'gac aion': /^y/i, 'chery': /^omoda e5/i,
  'proton': /^emas 7/i, 'volkswagen': /^id\.4/i, 'honda': /ny1/i, 'toyota': /^bz4x/i, 'lexus': /^rz/i,
  'polestar': /^polestar 2/i, 'nissan': /^ariya/i, 'jaguar': /^i-pace/i,
};

/** A photo of this model, or '' when we don't have one. Uses Wikimedia's 960 px copy, not the original. */
export function getCarImageUrl(make: string, model: string): string {
  const key = make.toLowerCase().trim();
  const url = CAR_IMAGES[key];
  if (!url || !PICTURED[key]?.test(model.trim())) return '';
  return `${url.replace('/commons/', '/commons/thumb/')}/960px-${url.slice(url.lastIndexOf('/') + 1)}`;
}

export const BRAND_COLORS: Record<string, string> = {
  byd:            '#1565C0',
  tesla:          '#CC0000',
  bmw:            '#1C69D4',
  'mercedes-benz':'#333333',
  mercedes:       '#333333',
  volvo:          '#003057',
  hyundai:        '#002C5F',
  kia:            '#05141F',
  porsche:        '#AE8753',
  audi:           '#BB0A30',
  volkswagen:     '#001E50',
  vw:             '#001E50',
  honda:          '#E40521',
  toyota:         '#EB0A1E',
  proton:         '#003893',
  perodua:        '#CC0000',
  chery:          '#D62B2B',
  mg:             '#CC0000',
  polestar:       '#0A0A0A',
  nissan:         '#C3002F',
};

export function getBrandColor(make: string): string {
  return BRAND_COLORS[make.toLowerCase().trim()] ?? '#1A404F';
}
