import React from 'react';
import { View, TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { S, R } from '../../theme/spacing';

interface Props {
  children: React.ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  padding?: number;
}

export function Card({ children, onPress, style, padding = S.lg }: Props) {
  const C = useThemeColors();

  const base: ViewStyle = {
    backgroundColor: C.card,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding,
    ...style,
  };

  if (onPress) {
    return (
      <TouchableOpacity style={base} onPress={onPress} activeOpacity={0.8}>
        {children}
      </TouchableOpacity>
    );
  }

  return <View style={base}>{children}</View>;
}
