import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle } from 'react-native';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { T } from '../../theme/typography';
import { S, R } from '../../theme/spacing';

type Size = 'sm' | 'md';

interface Props {
  label: string;
  active?: boolean;
  onPress?: () => void;
  size?: Size;
  style?: ViewStyle;
}

export function Chip({ label, active = false, onPress, size = 'md', style }: Props) {
  const C = useThemeColors();

  const py = size === 'sm' ? 5 : 7;
  const px = size === 'sm' ? S.md : S.lg;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={[
        {
          paddingVertical: py,
          paddingHorizontal: px,
          borderRadius: R.full,
          borderWidth: 1,
          borderColor: active ? C.accent : C.border,
          backgroundColor: active ? C.accent : 'transparent',
        },
        style,
      ]}
    >
      <Text
        style={[
          size === 'sm' ? T.caption : T.label,
          { color: active ? C.onAccent : C.textSub, letterSpacing: 0.2 },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}
