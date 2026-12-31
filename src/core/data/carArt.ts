// Brand logos and one photo per model, all bundled so they show without internet.
// Photos are from Wikimedia Commons: cut out of their background, readable number plates blurred.
// The licences ask for credit, so every photo needs an entry in PHOTO_CREDITS (shown in Settings, Photo credits).
// How to add a car: MOBILE-DESIGN.md, "Car photos and logos".
import type { ImageSourcePropType } from 'react-native';

export const BRAND_LOGOS: Record<string, ImageSourcePropType> = {
  'BYD': require('../../../assets/logos/byd.png'),
  'Tesla': require('../../../assets/logos/tesla.png'),
  'Hyundai': require('../../../assets/logos/hyundai.png'),
  'Kia': require('../../../assets/logos/kia.png'),
  'BMW': require('../../../assets/logos/bmw.png'),
  'Mercedes-Benz': require('../../../assets/logos/mercedes-benz.png'),
  'Volvo': require('../../../assets/logos/volvo.png'),
  'Porsche': require('../../../assets/logos/porsche.png'),
  'Audi': require('../../../assets/logos/audi.png'),
  'MG': require('../../../assets/logos/mg.png'),
  'Mini': require('../../../assets/logos/mini.png'),
  'Smart': require('../../../assets/logos/smart.png'),
  'Ora': require('../../../assets/logos/ora.png'),
  'Zeekr': require('../../../assets/logos/zeekr.png'),
  'Neta': require('../../../assets/logos/neta.png'),
  'Deepal': require('../../../assets/logos/deepal.png'),
  'GAC Aion': require('../../../assets/logos/gac-aion.png'),
  'Chery': require('../../../assets/logos/chery.png'),
  'Proton': require('../../../assets/logos/proton.png'),
  'Volkswagen': require('../../../assets/logos/volkswagen.png'),
  'Honda': require('../../../assets/logos/honda.png'),
  'Toyota': require('../../../assets/logos/toyota.png'),
  'Lexus': require('../../../assets/logos/lexus.png'),
  'Polestar': require('../../../assets/logos/polestar.png'),
  'Nissan': require('../../../assets/logos/nissan.png'),
  'Jaguar': require('../../../assets/logos/jaguar.png'),
};

/** Keyed by make, then model, exactly as written in malaysianEVs.ts. Trims that look the same share a photo. */
const CAR_PHOTOS: Record<string, Record<string, ImageSourcePropType>> = {
  'BYD': {
    'Atto 3': require('../../../assets/cars/byd-atto-3.webp'),
    'Seal': require('../../../assets/cars/byd-seal.webp'),
    'Dolphin': require('../../../assets/cars/byd-dolphin.webp'),
    'M6': require('../../../assets/cars/byd-m6.webp'),
    'Han': require('../../../assets/cars/byd-han.webp'),
    'Tang EV': require('../../../assets/cars/byd-tang.webp'),
    'Sealion 7': require('../../../assets/cars/byd-sealion-7.webp'),
  },
  'Tesla': {
    'Model 3 Standard Range': require('../../../assets/cars/tesla-model-3.webp'),
    'Model 3 Long Range': require('../../../assets/cars/tesla-model-3.webp'),
    'Model Y Standard Range': require('../../../assets/cars/tesla-model-y.webp'),
    'Model Y Long Range': require('../../../assets/cars/tesla-model-y.webp'),
    'Model S': require('../../../assets/cars/tesla-model-s.webp'),
    'Model X': require('../../../assets/cars/tesla-model-x.webp'),
  },
  'Hyundai': {
    'IONIQ 5 Standard Range': require('../../../assets/cars/hyundai-ioniq-5.webp'),
    'IONIQ 5 Long Range': require('../../../assets/cars/hyundai-ioniq-5.webp'),
    'IONIQ 6': require('../../../assets/cars/hyundai-ioniq-6.webp'),
    'Kona Electric': require('../../../assets/cars/hyundai-kona.webp'),
  },
  'Kia': {
    'EV6 Standard Range': require('../../../assets/cars/kia-ev6.webp'),
    'EV6 GT': require('../../../assets/cars/kia-ev6-gt.webp'),
    'EV9': require('../../../assets/cars/kia-ev9.webp'),
    'Niro EV': require('../../../assets/cars/kia-niro.webp'),
  },
  'BMW': {
    'iX xDrive50': require('../../../assets/cars/bmw-ix.webp'),
    'i4 eDrive40': require('../../../assets/cars/bmw-i4.webp'),
    'iX1 xDrive30e': require('../../../assets/cars/bmw-ix1.webp'),
    'i5 eDrive40': require('../../../assets/cars/bmw-i5.webp'),
  },
  'Mercedes-Benz': {
    'EQA 250': require('../../../assets/cars/mercedes-eqa.webp'),
    'EQB 350': require('../../../assets/cars/mercedes-eqb.webp'),
    'EQC 400': require('../../../assets/cars/mercedes-eqc.webp'),
    'EQE 350+': require('../../../assets/cars/mercedes-eqe.webp'),
    'EQS 450+': require('../../../assets/cars/mercedes-eqs.webp'),
  },
  'Volvo': {
    'XC40 Recharge': require('../../../assets/cars/volvo-xc40.webp'),
    'C40 Recharge': require('../../../assets/cars/volvo-c40.webp'),
    'EX40': require('../../../assets/cars/volvo-ex40.webp'),
    'EX90': require('../../../assets/cars/volvo-ex90.webp'),
  },
  'Porsche': {
    'Taycan': require('../../../assets/cars/porsche-taycan.webp'),
    'Taycan 4S': require('../../../assets/cars/porsche-taycan-4s.webp'),
    'Taycan GTS': require('../../../assets/cars/porsche-taycan-gts.webp'),
    'Macan Electric': require('../../../assets/cars/porsche-macan.webp'),
  },
  'Audi': {
    'Q8 e-tron': require('../../../assets/cars/audi-q8-e-tron.webp'),
    'Q4 e-tron': require('../../../assets/cars/audi-q4-e-tron.webp'),
    'e-tron GT': require('../../../assets/cars/audi-e-tron-gt.webp'),
  },
  'MG': {
    'MG4 Standard Range': require('../../../assets/cars/mg-mg4.webp'),
    'MG4 Extended Range': require('../../../assets/cars/mg-mg4.webp'),
    'ZS EV Standard': require('../../../assets/cars/mg-zs-ev.webp'),
    'ZS EV Long Range': require('../../../assets/cars/mg-zs-ev.webp'),
  },
  'Mini': {
    'Cooper SE': require('../../../assets/cars/mini-cooper-se.webp'),
    'Countryman SE': require('../../../assets/cars/mini-countryman.webp'),
  },
  'Smart': {
    '#1 Premium': require('../../../assets/cars/smart-1.webp'),
    '#3': require('../../../assets/cars/smart-3.webp'),
  },
  'Ora': {
    'Good Cat Standard': require('../../../assets/cars/ora-good-cat.webp'),
    'Good Cat Extended': require('../../../assets/cars/ora-good-cat.webp'),
  },
  'Zeekr': {
    'X': require('../../../assets/cars/zeekr-x.webp'),
  },
  'Neta': {
    'V-II': require('../../../assets/cars/neta-v2.webp'),
  },
  'Deepal': {
    'S07': require('../../../assets/cars/deepal-s07.webp'),
  },
  'GAC Aion': {
    'Y Plus': require('../../../assets/cars/aion-y-plus.webp'),
    'S Plus': require('../../../assets/cars/aion-s-plus.webp'),
  },
  'Chery': {
    'Omoda E5': require('../../../assets/cars/chery-omoda-e5.webp'),
  },
  'Proton': {
    'eMas 7': require('../../../assets/cars/proton-emas-7.webp'),
    'eMas 5': require('../../../assets/cars/proton-emas-5.webp'),
  },
  'Volkswagen': {
    'ID.4 Pro': require('../../../assets/cars/vw-id4.webp'),
    'ID.3 Pro': require('../../../assets/cars/vw-id3.webp'),
  },
  'Honda': {
    'e:Ny1': require('../../../assets/cars/honda-eny1.webp'),
  },
  'Toyota': {
    'bZ4X': require('../../../assets/cars/toyota-bz4x.webp'),
  },
  'Lexus': {
    'RZ 450e': require('../../../assets/cars/lexus-rz.webp'),
    'UX 300e': require('../../../assets/cars/lexus-ux300e.webp'),
  },
  'Polestar': {
    'Polestar 2': require('../../../assets/cars/polestar-2.webp'),
    'Polestar 3': require('../../../assets/cars/polestar-3.webp'),
  },
  'Nissan': {
    'Leaf e+': require('../../../assets/cars/nissan-leaf.webp'),
    'Ariya': require('../../../assets/cars/nissan-ariya.webp'),
  },
  'Jaguar': {
    'I-PACE': require('../../../assets/cars/jaguar-i-pace.webp'),
  },
};

/** The photo of this model, or undefined for a car that is no longer in our list. */
export const carPhoto = (make: string, model: string): ImageSourcePropType | undefined => CAR_PHOTOS[make]?.[model];

export interface PhotoCredit { car: string; author: string; licence: string; page: string }

export const PHOTO_CREDITS: PhotoCredit[] = [
  { car: 'BYD Atto 3', author: 'S5A-0043', licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_BYD_Atto_3_SMHxxxxG_2024-04-14.jpg' }, // byd-atto-3
  { car: 'BYD Seal', author: 'S5A-0043', licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_Showcar_BYD_Seal_No-plate_2024-10-24.jpg' }, // byd-seal
  { car: 'BYD Dolphin', author: 'Ethan Llamas', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2024_BYD_Dolphin_EV_in_Cream_White,_front_left,_06-22-2024.jpg' }, // byd-dolphin
  { car: 'BYD M6', author: 'Captainmorlypogi1959', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:BYD_E-Max_7_Superior_Captain_2025_(3).jpg' }, // byd-m6
  { car: 'BYD Han', author: 'Calreyn88', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2023_BYD_Han_3.3s.jpg' }, // byd-han
  { car: 'BYD Tang EV', author: 'Ethan Llamas', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:BYD_Tang_EV_Snowy_White_01.jpg' }, // byd-tang
  { car: 'BYD Sealion 7', author: 'LuvsMG481', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2025_BYD_Sealion_7_Performance_front.jpg' }, // byd-sealion-7
  { car: 'Tesla Model 3', author: 'S5A-0043', licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_Private_Tesla_Model_3_SJZ1989Z_2024-11-02.jpg' }, // tesla-model-3
  { car: 'Tesla Model Y', author: 'Vauxford', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2022_Tesla_Model_Y_Long_Range_AWD_Front.jpg' }, // tesla-model-y
  { car: 'Tesla Model S', author: 'Calreyn88', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2024_Tesla_Model_S_(99028).jpg' }, // tesla-model-s
  { car: 'Tesla Model X', author: 'GoToVan', licence: 'CC BY 2.0', page: 'https://commons.wikimedia.org/wiki/File:Everything_Electric_Canada_2024_-_53982399359.jpg' }, // tesla-model-x
  { car: 'Hyundai IONIQ 5', author: 'Vauxford', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2021_Hyundai_Ioniq_5_Premium_EV_Front.jpg' }, // hyundai-ioniq-5
  { car: 'Hyundai IONIQ 6', author: 'Elise240SX', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2025_Hyundai_IONIQ_6_Preferred_Long_Range_AWD_in_Ultimate_Red,_front_left,_2026-04-12.jpg' }, // hyundai-ioniq-6
  { car: 'Hyundai Kona Electric', author: 'Alexander-93', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Hyundai_Kona_Electric_(SX2)_Auto_Zuerich_2023_1X7A1021.jpg' }, // hyundai-kona
  { car: 'Kia EV6', author: 'Benespit', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:0_Kia_EV6_(cropped).jpg' }, // kia-ev6
  { car: 'Kia EV6 GT', author: 'Erik Drost', licence: 'CC BY 2.0', page: 'https://commons.wikimedia.org/wiki/File:2023_Cleveland_Auto_Show_(52789814691).jpg' }, // kia-ev6-gt
  { car: 'Kia EV9', author: 'Kevauto', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2024_Kia_EV9,_front_11.15.24.jpg' }, // kia-ev9
  { car: 'Kia Niro EV', author: 'Vauxford', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2022_Kia_Niro_Hybrid_Front_(1).jpg' }, // kia-niro
  { car: 'BMW iX xDrive50', author: 'Matti Blume', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Automated_valet_parking,_Munich_(IAA10455).jpg' }, // bmw-ix
  { car: 'BMW i4 eDrive40', author: 'Alexander Migl', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:BMW_i4_1X7A0101.jpg' }, // bmw-i4
  { car: 'BMW iX1 xDrive30e', author: 'MrWalkr', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2022_BMW_iX1.jpg' }, // bmw-ix1
  { car: 'BMW i5 eDrive40', author: 'MrWalkr', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2023_BMW_i5.jpg' }, // bmw-i5
  { car: 'Mercedes-Benz EQA 250', author: 'Alexander Migl', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Mercedes-Benz_H243_IMG_3999.jpg' }, // mercedes-eqa
  { car: 'Mercedes-Benz EQB 350', author: 'Mr.choppers', licence: 'CC BY-SA 3.0', page: 'https://commons.wikimedia.org/wiki/File:2023_Mercedes-Benz_EQB_350_4Matic_in_Mountain_Gray_Magno,_front_left.jpg' }, // mercedes-eqb
  { car: 'Mercedes-Benz EQC 400', author: 'Alexander Migl', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Mercedes-Benz_N293_IMG_5251.jpg' }, // mercedes-eqc
  { car: 'Mercedes-Benz EQE 350+', author: 'M 93', licence: 'CC BY-SA 3.0 de', page: 'https://commons.wikimedia.org/wiki/File:Mercedes-Benz_EQE_300_AMG_Line_(V_295)_%E2%80%93_f_25012026.jpg' }, // mercedes-eqe
  { car: 'Mercedes-Benz EQS 450+', author: 'Tokumeigakarinoaoshima', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Mercedes-Benz_EQS_450%2B_(ZAA-297123)_front.jpg' }, // mercedes-eqs
  { car: 'Volvo XC40 Recharge', author: 'Alexander Migl', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Volvo_XC40_Recharge_Facelift_Leonberg_2022_1X7A0435.jpg' }, // volvo-xc40
  { car: 'Volvo C40 Recharge', author: 'Chanokchon', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2022_Volvo_C40_Recharge_Pure_Electric.jpg' }, // volvo-c40
  { car: 'Volvo EX40', author: 'Alexander Migl', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2027_Volvo_EX40_Auto_Zuerich_2026_IMG_9071.jpg' }, // volvo-ex40
  { car: 'Volvo EX90', author: 'Alexander Migl', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Volvo_EX90_IAA_2025_DSC_1520_(cropped).jpg' }, // volvo-ex90
  { car: 'Porsche Taycan', author: 'Oleg Yunakov', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2020s_Porsche_Taycan.jpg' }, // porsche-taycan
  { car: 'Porsche Taycan 4S', author: 'Harvey Bold', licence: 'CC0', page: 'https://commons.wikimedia.org/wiki/File:2022_Porsche_Taycan_4S_EV_-_93kWh_(571PS)_Electric_-_Blue_-_02-2025,_Front.jpg' }, // porsche-taycan-4s
  { car: 'Porsche Taycan GTS', author: 'Alexander-93', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2024_Porsche_Taycan_GTS_IAA_2025_DSC_1988.jpg' }, // porsche-taycan-gts
  { car: 'Porsche Macan Electric', author: 'Matti Blume', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Auto_2025,_Zurich_(20251029-P1074408).jpg' }, // porsche-macan
  { car: 'Audi Q8 e-tron', author: 'Alexander-93', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Audi_Q8_e-tron_IMG_1903.jpg' }, // audi-q8-e-tron
  { car: 'Audi Q4 e-tron', author: 'Tokumeigakarinoaoshima', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Audi_Q4_40_e-tron_S-Line_(ZAA-FZEBJ)_front.jpg' }, // audi-q4-e-tron
  { car: 'Audi e-tron GT', author: 'Mr.choppers', licence: 'CC BY-SA 3.0', page: 'https://commons.wikimedia.org/wiki/File:2022_Audi_e-tron_GT_in_White,_front_left_(NYIAS_2022).jpg' }, // audi-e-tron-gt
  { car: 'MG4', author: 'MoCars', licence: 'CC0', page: 'https://commons.wikimedia.org/wiki/File:2023_MG_4_Trophy_Long_Range_in_Holborn_Blue_(Front).jpg' }, // mg-mg4
  { car: 'MG ZS EV', author: 'LuvsMG481', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2023_MG_ZS_EV_AZS1_Essence_front.jpg' }, // mg-zs-ev
  { car: 'Mini Cooper SE', author: 'Chanokchon', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2021_MINI_Cooper_SE.jpg' }, // mini-cooper-se
  { car: 'Mini Countryman SE', author: 'M 93', licence: 'CC BY-SA 3.0 de', page: 'https://commons.wikimedia.org/wiki/File:Mini_Countryman_E_Essential_Trim_(III)_%E2%80%93_f_15062025.jpg' }, // mini-countryman
  { car: 'Smart #1 Premium', author: 'S5A-0043', licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_Smart_1_showcar_@_VivoCity_2024-04-27.jpg' }, // smart-1
  { car: 'Smart #3', author: 'M 93', licence: 'CC BY-SA 3.0 de', page: 'https://commons.wikimedia.org/wiki/File:Smart_%E2%99%AF3_Premium_%E2%80%93_f_18052025.jpeg' }, // smart-3
  { car: 'Ora Good Cat', author: 'Chanokchon', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2021_ORA_Good_Cat_400km_Pro.jpg' }, // ora-good-cat
  { car: 'Zeekr X', author: 'Chanokchon', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2024_Zeekr_X_Flagship_AWD.jpg' }, // zeekr-x
  { car: 'Neta V-II', author: 'S5A-0043', licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_Showcar_Neta_Aya_No-plate_2025-01-11.jpg' }, // neta-v2
  { car: 'Deepal S07', author: 'S5A-0043', licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_Showcar_Deepal_S07_No-plate_2025-01-11.jpg' }, // deepal-s07
  { car: 'GAC Aion Y Plus', author: 'MoCars', licence: 'CC0', page: 'https://commons.wikimedia.org/wiki/File:2024_GAC_Aion_Y_Plus_Premium_in_TSM_Bandung_01.jpg' }, // aion-y-plus
  { car: 'GAC Aion S Plus', author: 'Anonymousfox36', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Aion_S_Plus_IMG001.jpg' }, // aion-s-plus
  { car: 'Chery Omoda E5', author: 'LuvsMG481', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2025_Chery_Omoda_E5_front.jpg' }, // chery-omoda-e5
  { car: 'Proton eMas 7', author: 'S5A-0043', licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_Showcar_Proton_e.MAS_7_No-plate_2026-01-09.jpg' }, // proton-emas-7
  { car: 'Proton eMas 5', author: 'S5A-0043', licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_Showcar_Proton_e.MAS_5_No-plate_2026-01-09.jpg' }, // proton-emas-5
  { car: 'Volkswagen ID.4 Pro', author: 'MercurySable99', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2023_Volkswagen_ID.4_Pro_S,_front_left,_08-03-2024_(cropped).jpg' }, // vw-id4
  { car: 'Volkswagen ID.3 Pro', author: 'Alexander-93', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Volkswagen_ID.3_(2023)_IMG_7972.jpg' }, // vw-id3
  { car: 'Honda e:Ny1', author: 'M 93', licence: 'CC BY-SA 3.0 de', page: 'https://commons.wikimedia.org/wiki/File:Honda_e-Ny1_%E2%80%93_f_18042025.jpg' }, // honda-eny1
  { car: 'Toyota bZ4X', author: 'Kevauto', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2023_Toyota_bZ4X_AWD_Limited,_front_3.28.23.jpg' }, // toyota-bz4x
  { car: 'Lexus RZ 450e', author: 'Mr.choppers', licence: 'CC BY-SA 3.0', page: 'https://commons.wikimedia.org/wiki/File:2023_Lexus_RZ_450e_in_Ether,_front_left.jpg' }, // lexus-rz
  { car: 'Lexus UX 300e', author: 'Alexander Migl', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Lexus_UX_300e_(KMA10)_Auto_Zuerich_2021_IMG_0153.jpg' }, // lexus-ux300e
  { car: 'Polestar 2', author: 'Elise240SX', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2022_Polestar_2_in_Thunder,_Front_Right,_08-04-2022.jpg' }, // polestar-2
  { car: 'Polestar 3', author: 'Mr.choppers', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2025_Polestar_3_in_Snow,_front_left_(Greenwich_2026).jpg' }, // polestar-3
  { car: 'Nissan Leaf e+', author: 'Vauxford', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2018_Nissan_Leaf_Tekna_Front.jpg' }, // nissan-leaf
  { car: 'Nissan Ariya', author: 'Mr.choppers', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2022_Nissan_Ariya_Advance_2WD_in_White_Pearl,_front_left.jpg' }, // nissan-ariya
  { car: 'Jaguar I-PACE', author: 'Vauxford', licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2018_Jaguar_I-Pace_EV400_AWD_S_Front.jpg' }, // jaguar-i-pace
];
