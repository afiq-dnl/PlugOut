import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeColors } from '../../core/hooks/useThemeColors';
import { TyreShopsScreen } from '../tyre_shops/TyreShopsScreen';
import { WorkshopsScreen } from './WorkshopsScreen';
import { T } from '../../theme/typography';
import { S, R } from '../../theme/spacing';
import type { ColorSet } from '../../theme/themes';

type ServiceTab = 'workshops' | 'tyre_shops';

interface Props {
  onNavigateToProfile?: () => void;
  switchTab?: (tab: 'Navigation') => void;
}

const SERVICE_TABS: { key: ServiceTab; label: string }[] = [
  { key: 'workshops',  label: 'Workshops' },
  { key: 'tyre_shops', label: 'Tyre Shops' },
];

export function ServiceScreen({ switchTab }: Props) {
  const C = useThemeColors();
  const s = React.useMemo(() => makeStyles(C), [C]);

  const [activeTab, setActiveTab] = useState<ServiceTab>('workshops');

  const handleNavigate = () => { switchTab?.('Navigation'); };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.tabBar}>
        {SERVICE_TABS.map(t => (
          <TouchableOpacity
            key={t.key}
            style={[s.tab, activeTab === t.key && s.tabActive]}
            onPress={() => setActiveTab(t.key)}
            activeOpacity={0.8}
          >
            <Text style={[s.tabTxt, activeTab === t.key && s.tabTxtActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {activeTab === 'workshops'
        ? <WorkshopsScreen onNavigate={handleNavigate} />
        : <TyreShopsScreen onNavigateToMap={() => handleNavigate()} />
      }
    </SafeAreaView>
  );
}

function makeStyles(C: ColorSet) {
  return StyleSheet.create({
    safe:        { flex: 1, backgroundColor: C.bg },
    tabBar:      { flexDirection: 'row', paddingHorizontal: S.lg, paddingVertical: S.sm, gap: S.sm, borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.bg },
    tab:         { paddingVertical: S.sm - 1, paddingHorizontal: S.lg, borderRadius: R.full, borderWidth: 1, borderColor: C.border },
    tabActive:   { backgroundColor: C.accent, borderColor: C.accent },
    tabTxt:      { ...T.label, color: C.textSub },
    tabTxtActive:{ color: C.onAccent },
  });
}
