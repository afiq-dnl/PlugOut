export type ColorSet = {
  bg:         string;
  surface:    string;
  card:       string;
  card2:      string;
  border:     string;
  green:      string;  // primary accent (blue on plugout.app)
  greenDim:   string;
  greenMuted: string;
  text:       string;
  textSub:    string;
  textMuted:  string;
  red:        string;
  yellow:     string;
  blue:       string;  // secondary accent (deeper blue)
  onAccent:   string;
};

// Matches plugout.app light palette exactly
export const LIGHT: ColorSet = {
  bg:         '#F7F9FC',   // --surface
  surface:    '#EAEDF5',   // --bg-alt
  card:       '#FFFFFF',   // --bg
  card2:      '#F7F9FC',   // --surface
  border:     '#DDE2EE',   // --surface-border
  green:      '#1E82E0',   // --accent (primary blue)
  greenDim:   '#1E82E014',
  greenMuted: '#1E82E030',
  text:       '#1C1D22',   // --text
  textSub:    '#3D4568',
  textMuted:  '#777A88',   // --text-dim
  red:        '#EF4444',
  yellow:     '#F59E0B',
  blue:       '#1C38EA',   // --accent-2
  onAccent:   '#FFFFFF',
};

// Dark navy palette — matches the phone mockup on plugout.app
export const DARK: ColorSet = {
  bg:         '#0D1327',   // dark navy (phone mockup bg)
  surface:    '#131C38',
  card:       '#182040',
  card2:      '#1E2950',
  border:     '#1E3060',
  green:      '#1E82E0',   // --accent (primary blue)
  greenDim:   '#1E82E01A',
  greenMuted: '#1E82E030',
  text:       '#EEF2FF',
  textSub:    '#8FA3CC',
  textMuted:  '#3A5080',
  red:        '#EF4444',
  yellow:     '#F59E0B',
  blue:       '#1C38EA',   // --accent-2
  onAccent:   '#FFFFFF',
};
