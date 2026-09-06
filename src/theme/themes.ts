export type ColorSet = {
  bg:           string;
  surface:      string;
  card:         string;
  card2:        string;
  border:       string;
  accent:       string;  // primary brand accent — #C1FF72 lime green (fills/backgrounds only)
  accentFg:     string;  // accent as foreground — lime in dark, black in light (text, borders, icons)
  accentDim:    string;  // accent at ~10% opacity (active tab bg pill)
  accentMuted:  string;  // accent at ~18% opacity (faint tint bg / icon box bg)
  deepSpark:    string;  // accent at ~5% opacity (page-level tint)
  charcoal:     string;  // near-black surface / elevated bg
  mistGrey:     string;  // mid-grey for icons, dividers
  slateGrey:    string;  // darker mid-grey
  text:         string;
  textSub:      string;
  textMuted:    string;
  red:          string;
  yellow:       string;
  blue:         string;  // informational accent (links, info chips)
  onAccent:     string;  // text/icon colour on top of accent bg
};

export const DARK: ColorSet = {
  bg:          '#0A0A0A',
  surface:     '#111111',
  card:        '#1A1A1A',
  card2:       '#222222',
  border:      '#2C2C2C',
  accent:      '#C1FF72',
  accentFg:    '#C1FF72',
  accentDim:   '#C1FF721A',
  accentMuted: '#C1FF7230',
  deepSpark:   '#C1FF720D',
  charcoal:    '#333333',
  mistGrey:    '#8A8A8A',
  slateGrey:   '#555555',
  text:        '#FFFFFF',
  textSub:     '#B0B0B0',
  textMuted:   '#666666',
  red:         '#EF4444',
  yellow:      '#F59E0B',
  blue:        '#1E82E0',
  onAccent:    '#000000',
};

export const LIGHT: ColorSet = {
  bg:          '#FFFFFF',
  surface:     '#F5F5F5',
  card:        '#FFFFFF',
  card2:       '#F8F8F8',
  border:      '#E5E5E5',
  accent:      '#C1FF72',
  accentFg:    '#111111',
  accentDim:   '#EBEBEB',
  accentMuted: '#F0F0F0',
  deepSpark:   '#C1FF720D',
  charcoal:    '#1A1A1A',
  mistGrey:    '#8A8A8A',
  slateGrey:   '#555555',
  text:        '#0A0A0A',
  textSub:     '#444444',
  textMuted:   '#888888',
  red:         '#EF4444',
  yellow:      '#F59E0B',
  blue:        '#1E82E0',
  onAccent:    '#000000',
};
