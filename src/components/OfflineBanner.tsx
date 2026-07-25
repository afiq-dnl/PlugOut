import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { C } from '../theme/colors';

export function OfflineBanner() {
  return (
    <View style={s.banner}>
      <Feather name="wifi-off" size={13} color={C.text} />
      <Text style={s.text}>No internet connection</Text>
    </View>
  );
}

const s = StyleSheet.create({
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
