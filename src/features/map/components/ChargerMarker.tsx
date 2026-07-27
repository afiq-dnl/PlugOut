import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Marker } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { EVCharger } from '../../../core/types';

interface Props {
  charger: EVCharger;
  onPress: (charger: EVCharger) => void;
  selected?: boolean;
}

function pinColor(charger: EVCharger, selected: boolean) {
  if (selected) return { bg: '#3b82f6', border: '#93c5fd', icon: '#fff' };
  if (charger.status === 'offline') return { bg: '#1e2235', border: '#3a3d52', icon: '#4b4f6a' };
  if (charger.status === 'occupied') return { bg: '#1a1d2e', border: '#f59e0b', icon: '#f59e0b' };
  // available — distinguish DC fast vs AC
  const hasDC = charger.connectors.some((c) => c.powerKw >= 50);
  if (hasDC) return { bg: '#0f1117', border: '#22c55e', icon: '#22c55e' };
  return { bg: '#0f1117', border: '#60a5fa', icon: '#60a5fa' };
}

export function ChargerMarker({ charger, onPress, selected = false }: Props) {
  const lat = parseFloat(String(charger.coordinates.latitude));
  const lng = parseFloat(String(charger.coordinates.longitude));
  if (isNaN(lat) || isNaN(lng)) return null;

  const c = pinColor(charger, selected);

  return (
    <Marker
      coordinate={{ latitude: lat, longitude: lng }}
      tracksViewChanges={false}
      anchor={{ x: 0.5, y: 1 }}
      onPress={() => onPress(charger)}
    >
      <TouchableOpacity onPress={() => onPress(charger)} activeOpacity={0.8}>
        <View style={styles.wrapper}>
          <View style={[styles.pin, { backgroundColor: c.bg, borderColor: c.border }, selected && styles.pinSelected]}>
            <MaterialCommunityIcons name="lightning-bolt" size={selected ? 14 : 12} color={c.icon} />
          </View>
          <View style={[styles.tail, { borderTopColor: c.border }]} />
        </View>
      </TouchableOpacity>
    </Marker>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center' },
  pin: {
    width: 30, height: 30, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5,
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  pinSelected: {
    width: 36, height: 36, borderRadius: 10, borderWidth: 2,
  },
  tail: {
    width: 0, height: 0,
    borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 6,
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
    marginTop: -1,
  },
});
