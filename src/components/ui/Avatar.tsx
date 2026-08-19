import React from 'react';
import { View, Text, Image } from 'react-native';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { T } from '../../theme/typography';

interface Props {
  name?: string;
  uri?: string;
  size?: number;
  color?: string;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({ name = '', uri, size = 40, color }: Props) {
  const C = useThemeColors();
  const bg = color ?? C.accent;
  const r = size / 2;

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: r }}
      />
    );
  }

  const fontSize = size * 0.38;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: r,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          fontSize,
          fontFamily: T.label.fontFamily,
          fontWeight: '700',
          color: C.onAccent,
        }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}
