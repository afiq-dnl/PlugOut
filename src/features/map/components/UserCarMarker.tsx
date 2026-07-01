import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Marker } from 'react-native-maps';
import { Coordinates } from '../../../core/types';

interface Props {
  location: Coordinates;
}

export function UserCarMarker({ location }: Props) {
  return (
    <Marker
      coordinate={location}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={false}
      zIndex={999}
    >
      {/* Outer glow ring */}
      <View style={styles.glow}>
        {/* Car body */}
        <View style={styles.car}>
          {/* Windshield */}
          <View style={styles.windshield} />
          {/* Roof */}
          <View style={styles.roof} />
          {/* Hood / bonnet */}
          <View style={styles.hood} />
          {/* Left wheel */}
          <View style={[styles.wheel, styles.wheelLeft]} />
          {/* Right wheel */}
          <View style={[styles.wheel, styles.wheelRight]} />
        </View>
        {/* Direction arrow beneath car */}
        <View style={styles.arrow} />
      </View>
    </Marker>
  );
}

const CAR_W = 22;
const CAR_H = 36;
const BODY_COLOR = '#3b82f6';
const ROOF_COLOR = '#1d4ed8';
const GLASS_COLOR = '#bfdbfe';
const WHEEL_COLOR = '#1e293b';

const styles = StyleSheet.create({
  glow: {
    alignItems: 'center',
    width: CAR_W + 14,
    shadowColor: '#3b82f6',
    shadowOpacity: 0.6,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  car: {
    width: CAR_W,
    height: CAR_H,
    backgroundColor: BODY_COLOR,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  windshield: {
    position: 'absolute',
    top: 6,
    width: CAR_W - 8,
    height: 9,
    backgroundColor: GLASS_COLOR,
    borderRadius: 3,
    opacity: 0.9,
  },
  roof: {
    position: 'absolute',
    top: 16,
    width: CAR_W - 8,
    height: 8,
    backgroundColor: ROOF_COLOR,
    borderRadius: 2,
  },
  hood: {
    position: 'absolute',
    top: 3,
    width: CAR_W - 10,
    height: 4,
    backgroundColor: ROOF_COLOR,
    borderRadius: 2,
    opacity: 0.6,
  },
  wheel: {
    position: 'absolute',
    bottom: 5,
    width: 5,
    height: 10,
    backgroundColor: WHEEL_COLOR,
    borderRadius: 2,
  },
  wheelLeft:  { left: -1 },
  wheelRight: { right: -1 },
  arrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#fff',
    transform: [{ rotate: '180deg' }],
    marginTop: -1,
  },
});
