import React, { useState } from 'react';
import {
  View, Text, TextInput, TextInputProps, TouchableOpacity, StyleSheet,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { T } from '../../theme/typography';
import { S, R } from '../../theme/spacing';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface Props extends TextInputProps {
  label?: string;
  helper?: string;
  error?: string;
  icon?: IconName;
  rightIcon?: IconName;
  onRightIconPress?: () => void;
  secureEntry?: boolean;
}

export function Input({
  label, helper, error, icon, rightIcon, onRightIconPress,
  secureEntry, style, ...rest
}: Props) {
  const C = useThemeColors();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secureEntry ?? false);

  const borderColor = error ? C.red : focused ? C.accentFg : C.border;

  return (
    <View style={{ gap: S.xs }}>
      {label && (
        <Text style={[T.label, { color: C.textSub }]}>{label}</Text>
      )}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: C.surface,
          borderRadius: R.md,
          borderWidth: 1.5,
          borderColor,
          paddingHorizontal: S.md,
          gap: S.sm,
        }}
      >
        {icon && (
          <MaterialCommunityIcons
            name={icon}
            size={18}
            color={focused ? C.accentFg : C.textMuted}
          />
        )}

        <TextInput
          style={[
            T.bodyMd,
            {
              flex: 1,
              color: C.text,
              paddingVertical: S.md,
            },
            style,
          ]}
          placeholderTextColor={C.textMuted}
          secureTextEntry={hidden}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...rest}
        />

        {secureEntry && (
          <TouchableOpacity onPress={() => setHidden(h => !h)} hitSlop={8}>
            <MaterialCommunityIcons
              name={hidden ? 'eye-off' : 'eye'}
              size={18}
              color={C.textMuted}
            />
          </TouchableOpacity>
        )}

        {rightIcon && !secureEntry && (
          <TouchableOpacity onPress={onRightIconPress} hitSlop={8}>
            <MaterialCommunityIcons name={rightIcon} size={18} color={C.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {(error || helper) && (
        <Text style={[T.caption, { color: error ? C.red : C.textMuted }]}>
          {error ?? helper}
        </Text>
      )}
    </View>
  );
}
