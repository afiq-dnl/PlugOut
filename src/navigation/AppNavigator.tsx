import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import * as Linking from 'expo-linking';
import { Feather } from '@expo/vector-icons';
import { HomeScreen } from '../features/home/HomeScreen';
import { NavigationScreen } from '../features/navigation/NavigationScreen';
import { ServiceScreen } from '../features/service/ServiceScreen';
import { CommunityScreen } from '../features/community/CommunityScreen';
import { DashboardScreen } from '../features/profile/DashboardScreen';
import { AuthScreen } from '../features/auth/AuthScreen';
import { ResetPasswordScreen } from '../features/auth/ResetPasswordScreen';
import { supabase } from '../core/services/supabase';
import { useStore } from '../core/store';
import { useLocation } from '../core/hooks/useLocation';
import { useNearbyChargers } from '../core/hooks/useNearbyChargers';
import { C } from '../theme/colors';

export type AppTab = 'Home' | 'Navigation' | 'Service' | 'Community' | 'Profile';

const TABS: { key: AppTab; icon: React.ComponentProps<typeof Feather>['name']; label: string }[] = [
  { key: 'Home',       icon: 'home',          label: 'Home'       },
  { key: 'Navigation', icon: 'navigation',    label: 'Navigate'   },
  { key: 'Service',    icon: 'tool',          label: 'Service'    },
  { key: 'Community',  icon: 'users',         label: 'Community'  },
  { key: 'Profile',    icon: 'user',          label: 'Profile'    },
];

export function AppNavigator() {
  const [activeTab,   setActiveTab]   = useState<AppTab>('Home');
  const [showReset,   setShowReset]   = useState(false);

  const profile         = useStore(s => s.profile);
  const profileLoaded   = useStore(s => s.profileLoaded);
  const loadProfile     = useStore(s => s.loadProfile);
  const loadBatteryPct  = useStore(s => s.loadBatteryPct);

  useLocation();
  useNearbyChargers();

  useEffect(() => {
    loadProfile();
    loadBatteryPct();
  }, []);

  useEffect(() => {
    async function handleUrl(url: string) {
      if (!url.includes('reset-password')) return;

      // PKCE flow: evnavigator://reset-password?code=...
      const query = url.split('?')[1]?.split('#')[0] ?? '';
      const queryParams = Object.fromEntries(
        query.split('&').filter(Boolean).map(p => p.split('=').map(decodeURIComponent))
      );
      if (queryParams.code) {
        const { error } = await supabase.auth.exchangeCodeForSession(url);
        if (!error) { setShowReset(true); return; }
      }

      // Implicit flow: evnavigator://reset-password#access_token=...&type=recovery
      const hash = url.split('#')[1] ?? '';
      const hashParams = Object.fromEntries(
        hash.split('&').filter(Boolean).map(p => p.split('=').map(decodeURIComponent))
      );
      if (hashParams.type === 'recovery' && hashParams.access_token) {
        const { error } = await supabase.auth.setSession({
          access_token: hashParams.access_token,
          refresh_token: hashParams.refresh_token ?? '',
        });
        if (!error) setShowReset(true);
      }
    }

    Linking.getInitialURL().then(url => { if (url) handleUrl(url); });
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => sub.remove();
  }, []);

  if (!profileLoaded) {
    return (
      <View style={s.splash}>
        <View style={s.splashIcon}>
          <Feather name="zap" size={36} color={C.green} />
        </View>
        <Text style={s.splashTitle}>EV Navigator</Text>
        <ActivityIndicator color={C.green} style={{ marginTop: 32 }} />
      </View>
    );
  }

  if (showReset) return <ResetPasswordScreen onDone={() => setShowReset(false)} />;

  if (!profile) return <AuthScreen />;

  function renderTab() {
    switch (activeTab) {
      case 'Home':       return <HomeScreen onNavigate={setActiveTab} />;
      case 'Navigation': return <NavigationScreen />;
      case 'Service':    return <ServiceScreen onNavigateToProfile={() => setActiveTab('Profile')} />;
      case 'Community':  return <CommunityScreen />;
      case 'Profile':    return <DashboardScreen />;
    }
  }

  return (
    <View style={s.root}>
      {/* Tab content */}
      <View style={s.content}>{renderTab()}</View>

      {/* Bottom tab bar */}
      <View style={s.tabBar}>
        {TABS.map(tab => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={s.tabItem}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.7}
            >
              <View style={[s.tabIconWrap, active && s.tabIconWrapActive]}>
                <Feather
                  name={tab.icon}
                  size={20}
                  color={active ? C.green : C.textMuted}
                />
              </View>
              <Text style={[s.tabLabel, active && s.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root:    { flex: 1, backgroundColor: C.bg },
  content: { flex: 1 },

  splash:      { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  splashIcon:  { width: 80, height: 80, borderRadius: 24, backgroundColor: C.greenDim, borderWidth: 1, borderColor: C.greenMuted, alignItems: 'center', justifyContent: 'center' },
  splashTitle: { fontSize: 28, fontWeight: '800', color: C.text },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingBottom: 24,
    paddingTop: 8,
  },
  tabItem:    { flex: 1, alignItems: 'center', gap: 4 },
  tabIconWrap:{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabIconWrapActive: { backgroundColor: C.greenDim },
  tabLabel:   { fontSize: 10, fontWeight: '600', color: C.textMuted },
  tabLabelActive: { color: C.green },
});
