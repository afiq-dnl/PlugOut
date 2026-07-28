export type ColorSet = {
  bg:         string;
  surface:    string;
  card:       string;
  card2:      string;
  border:     string;
  green:      string;
  greenDim:   string;
  greenMuted: string;
  text:       string;
  textSub:    string;
  textMuted:  string;
  red:        string;
  yellow:     string;
  blue:       string;
  onAccent:   string;
};

export const LIGHT: ColorSet = {
  bg:         '#F5F5F5',
  surface:    '#EBEBEB',
  card:       '#FFFFFF',
  card2:      '#F8F8F8',
  border:     '#E5E5E5',
  green:      '#FFD600',
  greenDim:   '#FFD60015',
  greenMuted: '#FFD60035',
  text:       '#111827',
  textSub:    '#374151',
  textMuted:  '#9CA3AF',
  red:        '#EF4444',
  yellow:     '#F59E0B',
  blue:       '#3B82F6',
  onAccent:   '#1A1A1A',
};

export const DARK: ColorSet = {
  bg:         '#071E26',
  surface:    '#0A2535',
  card:       '#0E2E3D',
  card2:      '#13374A',
  border:     '#1A404F',
  green:      '#27C27A',
  greenDim:   '#27C27A18',
  greenMuted: '#27C27A35',
  text:       '#FFFFFF',
  textSub:    '#7AB5C5',
  textMuted:  '#3A6070',
  red:        '#EF4444',
  yellow:     '#F59E0B',
  blue:       '#3B82F6',
  onAccent:   '#FFFFFF',
};
