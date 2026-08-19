import React from 'react';
import { View, Text } from 'react-native';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { T } from '../../theme/typography';
import { S } from '../../theme/spacing';

type Status = 'available' | 'occupied' | 'offline' | 'unknown';

const LABELS: Record<Status, string> = {
  available: 'Available',
  occupied:  'Occupied',
  offline:   'Offline',
  unknown:   'Unknown',
};

interface Props {
  status: Status;
  showLabel?: boolean;
  size?: number;
}

export function StatusDot({ status, showLabel = true, size = 7 }: Props) {
  const C = useThemeColors();

  const color =
    status === 'available' ? C.accent  :
    status === 'occupied'  ? C.yellow  :
    status === 'offline'   ? C.textMuted :
    C.blue;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        }}
      />
      {showLabel && (
        <Text style={[T.caption, { color }]}>{LABELS[status]}</Text>
      )}
    </View>
  );
}
