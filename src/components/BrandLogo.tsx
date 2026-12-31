import React from 'react';
import { Image, Text, View } from 'react-native';
import { BRAND_LOGOS } from '../core/data/carArt';
import { FontFamily } from '../theme/typography';

/** A car brand's logo on a white tile (several logos are black or dark blue). Falls back to the first letters. */
export function BrandLogo({ make, size = 46 }: { make: string; size?: number }) {
  const logo = BRAND_LOGOS[make];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
      {logo
        ? <Image source={logo} style={{ width: size * 0.74, height: size * 0.62 }} resizeMode="contain" accessible={false} />
        : <Text style={{ fontFamily: FontFamily.poppinsBold, color: '#0D0E0D', fontSize: size * 0.28 }}>{make.slice(0, 3).toUpperCase()}</Text>}
    </View>
  );
}
