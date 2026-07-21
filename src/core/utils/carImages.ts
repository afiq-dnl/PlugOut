// Imagin.studio car imagery API
// demo customer "img" works for dev/MVP; replace with a real customer ID before launch
// signup: https://www.imagin.studio/car-image-api
const IMAGIN_CUSTOMER = 'img';

export function getCarImageUrl(make: string, model: string): string {
  const m   = encodeURIComponent(make.toLowerCase().trim());
  const mod = encodeURIComponent(model.toLowerCase().trim().replace(/\s+/g, '-'));
  return (
    `https://cdn.imagin.studio/getimage` +
    `?customer=${IMAGIN_CUSTOMER}` +
    `&make=${m}` +
    `&modelFamily=${mod}` +
    `&angle=22` +
    `&width=600` +
    `&zoomType=fullscreen`
  );
}

// Brand accent colours used as fallback backgrounds when no image loads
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
