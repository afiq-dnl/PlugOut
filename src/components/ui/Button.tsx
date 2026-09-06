import React from 'react';
import {
  TouchableOpacity, Text, ActivityIndicator, StyleSheet, ViewStyle, TextStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { T } from '../../theme/typography';
import { S, R } from '../../theme/spacing';

type Variant = 'primary' | 'secondary' | 'ghost';
type Size = 'sm' | 'md' | 'lg';
type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface Props {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: ViewStyle;
}

const HEIGHT: Record<Size, number> = { sm: 36, md: 46, lg: 54 };
const PX: Record<Size, number>    = { sm: S.md, md: S.lg, lg: S.xl };
const ICON: Record<Size, number>  = { sm: 14, md: 16, lg: 18 };
const TXT: Record<Size, TextStyle> = {
  sm: { ...T.label,  letterSpacing: 0.3 },
  md: { ...T.titleSm },
  lg: { ...T.titleMd },
};

export function Button({
  label, onPress, variant = 'primary', size = 'md',
  loading = false, disabled = false, icon, style,
}: Props) {
  const C = useThemeColors();

  const isDisabled = disabled || loading;

  const containerStyle: ViewStyle = {
    height: HEIGHT[size],
    paddingHorizontal: PX[size],
    borderRadius: R.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.sm,
    opacity: isDisabled ? 0.45 : 1,
    ...(variant === 'primary' && { backgroundColor: C.accent }),
    ...(variant === 'secondary' && { borderWidth: 1.5, borderColor: C.accentFg }),
    ...(variant === 'ghost' && {}),
    ...style,
  };

  const textColor =
    variant === 'primary'   ? C.onAccent :
    variant === 'secondary' ? C.accentFg   : C.accentFg;

  return (
    <TouchableOpacity
      style={containerStyle}
      onPress={onPress}
      activeOpacity={0.75}
      disabled={isDisabled}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {icon && (
            <MaterialCommunityIcons name={icon} size={ICON[size]} color={textColor} />
          )}
          <Text style={[TXT[size], { color: textColor }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}
