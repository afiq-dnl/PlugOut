import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useThemeColors } from '../core/hooks/useThemeColors';
import type { ColorSet } from '../theme/themes';

export function OfflineBanner() {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);
  return (
    <View style={s.banner}>
      <MaterialCommunityIcons name="wifi-off" size={13} color={C.text} />
      <Text style={s.text}>No internet connection</Text>
    </View>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: C.yellow,
      paddingVertical: 7,
    },
    text: {
      fontSize: 12,
      fontWeight: '700',
      color: C.text,
    },
  });
}
