import type { TextStyle } from 'react-native';

export const FontFamily = {
  poppinsBold:      'Poppins_700Bold',
  poppinsSemiBold:  'Poppins_600SemiBold',
  poppinsMedium:    'Poppins_500Medium',
  poppinsLight:     'Poppins_300Light',
  interRegular:     'Inter_400Regular',
} as const;

type TypeToken = Pick<TextStyle, 'fontFamily' | 'fontSize' | 'lineHeight' | 'letterSpacing'>;

export const T: Record<string, TypeToken> = {
  displayLg: { fontFamily: FontFamily.poppinsBold,     fontSize: 32, lineHeight: 40 },
  displayMd: { fontFamily: FontFamily.poppinsBold,     fontSize: 28, lineHeight: 36 },
  displaySm: { fontFamily: FontFamily.poppinsSemiBold, fontSize: 24, lineHeight: 32 },
  titleLg:   { fontFamily: FontFamily.poppinsSemiBold, fontSize: 20, lineHeight: 28 },
  titleMd:   { fontFamily: FontFamily.poppinsSemiBold, fontSize: 18, lineHeight: 26 },
  titleSm:   { fontFamily: FontFamily.poppinsMedium,   fontSize: 16, lineHeight: 24 },
  bodyLg:    { fontFamily: FontFamily.interRegular,    fontSize: 16, lineHeight: 24 },
  bodyMd:    { fontFamily: FontFamily.interRegular,    fontSize: 14, lineHeight: 22 },
  bodySm:    { fontFamily: FontFamily.interRegular,    fontSize: 13, lineHeight: 20 },
  label:     { fontFamily: FontFamily.poppinsMedium,   fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  caption:   { fontFamily: FontFamily.poppinsLight,    fontSize: 11, lineHeight: 16, letterSpacing: 0.1 },
};
