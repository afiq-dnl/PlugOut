import React from 'react';
import { View, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { T } from '../../theme/typography';
import { S } from '../../theme/spacing';
import { Button } from './Button';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface Props {
  icon?: IconName;
  title: string;
  subtitle?: string;
  action?: () => void;
  actionLabel?: string;
}

export function EmptyState({ icon, title, subtitle, action, actionLabel }: Props) {
  const C = useThemeColors();

  return (
    <View
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: S['5xl'],
        paddingHorizontal: S['3xl'],
        gap: S.md,
      }}
    >
      {icon && (
        <MaterialCommunityIcons name={icon} size={48} color={C.textMuted} />
      )}
      <Text style={[T.titleSm, { color: C.text, textAlign: 'center' }]}>{title}</Text>
      {subtitle && (
        <Text style={[T.bodyMd, { color: C.textMuted, textAlign: 'center' }]}>
          {subtitle}
        </Text>
      )}
      {action && actionLabel && (
        <View style={{ marginTop: S.sm }}>
          <Button label={actionLabel} onPress={action} size="sm" />
        </View>
      )}
    </View>
  );
}
