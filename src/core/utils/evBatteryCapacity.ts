const CAPACITY_MAP: Record<string, number> = {
  // Tesla
  'tesla:model 3 standard range': 57.5,
  'tesla:model 3 long range':     82.0,
  'tesla:model 3 performance':    82.0,
  'tesla:model 3':                57.5,
  'tesla:model y long range':     82.0,
  'tesla:model y performance':    82.0,
  'tesla:model y':                75.0,
  'tesla:model s':               100.0,
  'tesla:model x':               100.0,
  // Nissan
  'nissan:leaf':                  40.0,
  'nissan:leaf plus':             62.0,
  'nissan:ariya':                 87.0,
  // BMW
  'bmw:i3':                       42.2,
  'bmw:i4':                       83.9,
  'bmw:ix3':                      80.0,
  'bmw:ix':                      111.5,
  // Hyundai
  'hyundai:ioniq 5':              77.4,
  'hyundai:ioniq 5 standard':     58.0,
  'hyundai:ioniq 6':              77.4,
  'hyundai:kona electric':        64.0,
  // Kia
  'kia:ev6':                      77.4,
  'kia:ev9':                      99.8,
  'kia:niro ev':                  64.8,
  // BYD
  'byd:atto 3':                   60.5,
  'byd:han':                      85.4,
  'byd:seal':                     82.5,
  'byd:dolphin':                  44.9,
  'byd:e6':                       71.7,
  // Volkswagen
  'volkswagen:id.4':              82.0,
  'volkswagen:id.3':              62.0,
  // Audi
  'audi:e-tron':                  95.0,
  'audi:q4 e-tron':               82.0,
  // Porsche
  'porsche:taycan':               93.4,
  // Mercedes
  'mercedes-benz:eqc':            80.0,
  'mercedes-benz:eqa':            66.5,
  // Volvo
  'volvo:xc40 recharge':          78.0,
  'volvo:c40 recharge':           78.0,
  'volvo:ex40':                   78.0,
  // Peugeot
  'peugeot:e-208':                50.0,
  'peugeot:e-2008':               50.0,
  // Renault
  'renault:zoe':                  52.0,
  // Chevrolet
  'chevrolet:bolt ev':            65.0,
  'chevrolet:bolt euv':           65.0,
  // Ford
  'ford:mustang mach-e':          91.0,
  'ford:f-150 lightning':        131.0,
  // Rivian
  'rivian:r1t':                  135.0,
  'rivian:r1s':                  135.0,
};

const DEFAULT_CAPACITY_KWH = 60;

export function getEvCapacityKwh(make: string, model: string): number {
  const key = `${make.toLowerCase()}:${model.toLowerCase()}`;
  return CAPACITY_MAP[key] ?? DEFAULT_CAPACITY_KWH;
}

export function kwhToPct(kwh: number, make: string, model: string): number {
  const capacity = getEvCapacityKwh(make, model);
  return Math.round((kwh / capacity) * 100);
}
