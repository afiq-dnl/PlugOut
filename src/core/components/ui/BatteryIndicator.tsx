import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { batteryColor } from '../../utils';

interface Props {
  pct: number;
  size?: 'sm' | 'md' | 'lg';
}

export function BatteryIndicator({ pct, size = 'md' }: Props) {
  const color = batteryColor(pct);
  const barWidth = size === 'sm' ? 36 : size === 'lg' ? 64 : 48;
  const barHeight = size === 'sm' ? 16 : size === 'lg' ? 28 : 22;
  const fontSize = size === 'sm' ? 9 : size === 'lg' ? 14 : 11;

  return (
    <View style={styles.row}>
      <View style={[styles.battery, { width: barWidth, height: barHeight, borderColor: color }]}>
        <View
          style={[
            styles.fill,
            { width: `${pct}%` as any, backgroundColor: color },
          ]}
        />
        <Text style={[styles.label, { fontSize, color: pct < 30 ? '#fff' : '#111' }]}>
          {pct}%
        </Text>
        <View style={[styles.cap, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  battery: {
    borderWidth: 2,
    borderRadius: 4,
    overflow: 'visible',
    justifyContent: 'center',
    position: 'relative',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 2,
  },
  label: {
    fontWeight: '700',
    textAlign: 'center',
    zIndex: 1,
  },
  cap: {
    position: 'absolute',
    right: -5,
    top: '25%',
    width: 4,
    height: '50%',
    borderRadius: 2,
  },
});
