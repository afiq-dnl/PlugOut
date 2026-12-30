import React from 'react';
import { Text, View } from 'react-native';
import { useThemeColors } from '../core/hooks/useThemeColors';
import { Icon, cardBg } from './ui/kit';
import { T } from '../theme/typography';

export function OfflineBanner() {
  const C = useThemeColors();
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: cardBg(C), paddingVertical: 9 }}>
      <Icon name="wifi-off" size={18} />
      <Text style={[T.label, { color: C.text }]}>No internet. Some things won't load.</Text>
    </View>
  );
}
