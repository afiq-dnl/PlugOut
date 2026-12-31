import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { carPhoto } from '../core/data/carArt';
import { useThemeColors } from '../core/hooks/useThemeColors';
import { BrandLogo } from './BrandLogo';
import { cardBg } from './ui/kit';

/** The car on a card. A car we have no photo of shows its brand's logo on a shorter card. */
export function CarPhoto({ make, model, style }: { make: string; model: string; style?: StyleProp<ViewStyle> }) {
  const C = useThemeColors();
  const photo = carPhoto(make, model);
  return (
    <View style={[s.card, { backgroundColor: cardBg(C), height: photo ? 204 : 120 }, style]}>
      {photo
        ? <Image source={photo} style={s.photo} resizeMode="contain" accessible accessibilityLabel={`${make} ${model}`} />
        : <BrandLogo make={make} size={64} />}
    </View>
  );
}

const s = StyleSheet.create({
  card:  { borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', height: '100%' },
});
