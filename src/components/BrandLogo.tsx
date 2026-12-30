import React, { useState, useEffect } from 'react';
import { View, Image, Text, StyleSheet } from 'react-native';
import { FontFamily } from '../theme/typography';

interface Props {
  make: string;
  color: string;
  logoUrl?: string;
  size?: number;
}

export function BrandLogo({ make, color, logoUrl, size = 46 }: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  const radius = size * 0.3;
  const containerStyle = {
    width: size,
    height: size,
    borderRadius: radius,
    borderWidth: 1,
    backgroundColor: color + '22',
    borderColor: color + '55',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    overflow: 'hidden' as const,
  };

  if (logoUrl && !failed) {
    return (
      <View style={[containerStyle, { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' }]}>
        <Image
          source={{ uri: logoUrl }}
          style={{ width: size * 0.72, height: size * 0.72 }}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      </View>
    );
  }

  return (
    <View style={containerStyle}>
      <Text style={[s.initial, { color, fontSize: size * 0.28 }]}>
        {make.slice(0, 3).toUpperCase()}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  initial: { fontFamily: FontFamily.poppinsBold, letterSpacing: 0.5 },
});
