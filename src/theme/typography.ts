import type { TextStyle } from 'react-native';

export const FontFamily = {
  poppinsBold:      'Poppins_700Bold',
  poppinsSemiBold:  'Poppins_600SemiBold',
  poppinsMedium:    'Poppins_500Medium',
  poppinsLight:     'Poppins_300Light',
  interRegular:     'Inter_400Regular',
  interSemiBold:    'Inter_600SemiBold',
} as const;

type TypeToken = Pick<TextStyle, 'fontFamily' | 'fontSize' | 'lineHeight' | 'letterSpacing'>;

export const T: Record<string, TypeToken> = {
  displayLg: { fontFamily: FontFamily.poppinsSemiBold, fontSize: 32, lineHeight: 39, letterSpacing: -0.6 },
  displayMd: { fontFamily: FontFamily.poppinsSemiBold, fontSize: 27, lineHeight: 34, letterSpacing: -0.4 },
  displaySm: { fontFamily: FontFamily.poppinsSemiBold, fontSize: 24, lineHeight: 31, letterSpacing: -0.3 },
  titleLg:   { fontFamily: FontFamily.poppinsSemiBold, fontSize: 21, lineHeight: 28 },
  titleMd:   { fontFamily: FontFamily.poppinsSemiBold, fontSize: 19, lineHeight: 26 },
  titleSm:   { fontFamily: FontFamily.poppinsSemiBold, fontSize: 17, lineHeight: 24 },
  bodyLg:    { fontFamily: FontFamily.interRegular,    fontSize: 17, lineHeight: 25 },
  bodyMd:    { fontFamily: FontFamily.interRegular,    fontSize: 15, lineHeight: 22 },
  bodySm:    { fontFamily: FontFamily.interRegular,    fontSize: 14, lineHeight: 20 },
  label:     { fontFamily: FontFamily.interSemiBold,   fontSize: 14, lineHeight: 19 },
  labelLg:   { fontFamily: FontFamily.interSemiBold,   fontSize: 17, lineHeight: 23 },
  caption:   { fontFamily: FontFamily.interRegular,    fontSize: 13, lineHeight: 18 },
};
